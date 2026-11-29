import { NextResponse } from "next/server";

/**
 * Forensic audit finding (2026-11, Phase 4 Finding SEC-2): returning `error.message` straight
 * from a Postgres/Supabase driver error gave an attacker probing API inputs free schema
 * reconnaissance — table/column/constraint names, sometimes query fragments — none of it
 * intended for the client. Use this for every unexpected-error 500 response instead: logs the
 * real message server-side (where an operator can still see it) and returns a generic message
 * to the caller. Deliberately not used for the 400-level validation-error responses derived from
 * `zod`'s own `parsed.error.message` — those describe the caller's own malformed input, not
 * internal schema, and are a different, lower-risk category this finding doesn't cover.
 */
export function serverErrorResponse(error: unknown, status = 500): NextResponse {
  console.error(error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status });
}
