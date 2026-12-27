import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtpChallenge } from "@/lib/otp";
import { handleApiError } from "@/lib/api-utils";

const verifyOtpSchema = z.object({
  otp_token: z.string().min(10),
  code: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_OTP", message: "Please enter the 6-digit numeric OTP." },
        { status: 400 }
      );
    }

    const result = verifyOtpChallenge(parsed.data.otp_token, parsed.data.code);
    if (!result.ok) {
      return NextResponse.json(
        { error: "OTP_VERIFICATION_FAILED", message: result.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      verified: true,
      contact_type: result.type,
      contact: result.contact,
      verification_token: result.verification_token,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
