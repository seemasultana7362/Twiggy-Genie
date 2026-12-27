import { NextResponse } from "next/server";
import { GuardrailError } from "./guardrails";

export function handleApiError(err: unknown) {
  if (err instanceof GuardrailError) {
    return NextResponse.json(err.toJSON(), { status: err.httpStatus });
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "INTERNAL_ERROR", message },
    { status: 500 }
  );
}

export function unauthorizedResponse() {
  return NextResponse.json(
    {
      error: "UNAUTHORIZED",
      message:
        "Authentication required. Sign in or provide a valid Authorization: Bearer <token> header.",
    },
    { status: 401 }
  );
}
