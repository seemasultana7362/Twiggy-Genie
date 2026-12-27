import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createOtpChallenge } from "@/lib/otp";
import { handleApiError } from "@/lib/api-utils";

const sendOtpSchema = z.object({
  contact_type: z.enum(["email", "phone"]),
  contact: z.string().min(4),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", message: "Enter a valid email or phone number." },
        { status: 400 }
      );
    }

    const { contact_type, contact } = parsed.data;
    if (contact_type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim())) {
      return NextResponse.json(
        { error: "INVALID_EMAIL", message: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (contact_type === "phone") {
      const digits = contact.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 13) {
        return NextResponse.json(
          { error: "INVALID_PHONE", message: "Please enter a valid 10-digit mobile number." },
          { status: 400 }
        );
      }
    }

    const challenge = createOtpChallenge(contact_type, contact);

    return NextResponse.json({
      ok: true,
      otp_token: challenge.otp_token,
      masked_contact: challenge.masked,
      demo_otp: challenge.code,
      message: `6-digit OTP sent to ${challenge.masked}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
