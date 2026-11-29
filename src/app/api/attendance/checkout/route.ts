import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/service";
import { getAttendanceEmployeeId } from "@/lib/attendance-session-server";
import { checkGeofence } from "@/lib/geofence";
import { DEFAULT_ATTENDANCE_SETTINGS, MAX_SHIFT_HOURS, type AttendanceSettings } from "@/lib/attendance-settings";
import { notifyAttendance } from "@/lib/logging";
import { migrateAttendancePhoto } from "@/lib/supabase/attendance-media-storage";

const bodySchema = z.object({
  lat: z.number(),
  lng: z.number(),
  accuracy: z.number().optional(),
  // Optional — desktop browsers without a webcam (or with permission denied/no device) have no
  // way to produce a live selfie; the client lets someone continue without one in that case
  // rather than getting permanently stuck. GPS geofencing still gates the check-out either way.
  photo: z.string().optional(),
  workNotes: z.string().optional(),
});

export async function POST(request: Request) {
  const employeeId = await getAttendanceEmployeeId();
  if (!employeeId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const supabase = createServiceClient();
  if (!supabase) return NextResponse.json({ error: "Attendance is not configured" }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid check-out data" }, { status: 400 });
  const { lat, lng, accuracy, photo, workNotes } = parsed.data;

  const { data: employee } = await supabase.from("employees").select("id, name, role, location_id, active").eq("id", employeeId).maybeSingle();
  if (!employee || !employee.active) return NextResponse.json({ error: "Employee not found or inactive" }, { status: 404 });
  if (!employee.location_id) return NextResponse.json({ error: "No shop location is assigned to you — ask your manager to set this up." }, { status: 400 });

  // Tailors already have their day's output tracked via order stage moves (see
  // day-book.ts buildTailorStageProgress) — everyone else must add a short note on what they
  // did today before they can check out (see checkin/page.tsx's check-out dialog).
  const isTailor = (employee.role || "").toLowerCase().includes("tailor");
  if (!isTailor && !workNotes?.trim()) {
    return NextResponse.json({ error: "Add your work done today before checking out." }, { status: 400 });
  }

  const { data: location } = await supabase.from("shop_locations").select("name, latitude, longitude, geofence_radius_m").eq("id", employee.location_id).maybeSingle();
  if (!location) return NextResponse.json({ error: "Your assigned shop location no longer exists — ask your manager." }, { status: 400 });

  const geo = checkGeofence(lat, lng, location.latitude, location.longitude, location.geofence_radius_m);
  if (!geo.withinGeofence) {
    return NextResponse.json(
      { error: `You appear to be ${geo.distanceM}m from ${location.name} (allowed: ${location.geofence_radius_m}m). Move closer and try again.` },
      { status: 403 }
    );
  }

  // An overnight shift (checked in before midnight IST) lives on YESTERDAY's row — filtering
  // strictly by `date = today` found nothing for anyone checking out after midnight, so they
  // got "you haven't checked in today" instead of being checked out, permanently orphaning
  // that shift (check_in_at set, check_out_at/hours_worked never recorded). Find the most
  // recent OPEN shift (any date, checked in, not yet checked out) instead.
  const { data: existing } = await supabase
    .from("employee_attendance")
    .select("id, date, check_in_at, check_out_at")
    .eq("employee_id", employeeId)
    .not("check_in_at", "is", null)
    .is("check_out_at", null)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!existing?.check_in_at) return NextResponse.json({ error: "You haven't checked in" }, { status: 409 });

  const nowIso = new Date().toISOString();
  const rawHours = (new Date(nowIso).getTime() - new Date(existing.check_in_at).getTime()) / 3_600_000;

  // A span longer than MAX_SHIFT_HOURS is not an overnight shift, it is a forgotten check-out.
  // The clamp above would have closed it at exactly MAX_SHIFT_HOURS — a 16-hour day — and
  // handed the employee (16 − standardShiftHours) hours of overtime on a day that was already
  // over, paid at the flat OT rate on the next payroll run. Close it the way the check-in path
  // closes a stale shift (at its own end of day, flagged in notes) and tell the employee
  // there was nothing live to check out of, rather than letting today's tap land on it.
  if (rawHours > MAX_SHIFT_HOURS) {
    const shiftEndIso = new Date(`${existing.date}T23:59:59+05:30`).toISOString();
    const staleHours = Math.round(Math.min(Math.max((new Date(shiftEndIso).getTime() - new Date(existing.check_in_at).getTime()) / 3_600_000, 0), MAX_SHIFT_HOURS) * 100) / 100;
    await supabase
      .from("employee_attendance")
      .update({ check_out_at: shiftEndIso, hours_worked: staleHours, notes: "Auto-closed: no check-out was recorded for this shift." })
      .eq("id", existing.id);
    return NextResponse.json(
      { error: `Your open shift from ${existing.date} was never checked out, so it has been closed at the end of that day. You're not currently checked in.` },
      { status: 409 }
    );
  }

  const hoursWorked = Math.round(Math.min(Math.max(rawHours, 0), MAX_SHIFT_HOURS) * 100) / 100;

  const { data: settingRow } = await supabase.from("app_settings").select("value").eq("key", "attendanceSettings").maybeSingle();
  const settings: AttendanceSettings = { ...DEFAULT_ATTENDANCE_SETTINGS, ...((settingRow?.value as Partial<AttendanceSettings>) || {}) };
  const overtimeHours = Math.round(Math.max(0, hoursWorked - settings.standardShiftHours) * 100) / 100;

  // Order-media-style Storage migration for attendance selfies (see
  // supabase/migrations/create_employee_media_storage_bucket.sql): uploads the raw base64
  // photo to Storage and stores its object path instead. Skipped entirely when no photo was
  // submitted (desktop, no camera available).
  let photoPath: string | null = null;
  if (photo) {
    try {
      photoPath = await migrateAttendancePhoto(supabase, employeeId, photo);
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save check-out photo" }, { status: 500 });
    }
  }

  const { error } = await supabase
    .from("employee_attendance")
    .update({
      check_out_at: nowIso,
      check_out_lat: lat,
      check_out_lng: lng,
      check_out_accuracy_m: accuracy ?? null,
      check_out_photo: photoPath,
      check_out_within_geofence: geo.withinGeofence,
      check_out_distance_m: geo.distanceM,
      hours_worked: hoursWorked,
      overtime_hours: overtimeHours,
      work_notes: workNotes?.trim() || "",
    })
    .eq("id", existing.id);
  if (error) return serverErrorResponse(error);

  await notifyAttendance(supabase, { employeeId, employeeName: employee.name, action: "check-out", hoursWorked });

  return NextResponse.json({ ok: true, checkedOutAt: nowIso, hoursWorked, overtimeHours });
}
