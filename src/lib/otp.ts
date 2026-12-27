import crypto from "crypto";

function getOtpSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.OPENROUTER_API_KEY ||
    "twiggy-genie-otp-fallback-secret"
  );
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return `+${digits}`;
}

export function phoneToAuthEmail(rawPhone: string): string {
  const digits = normalizePhone(rawPhone).replace(/\D/g, "");
  return `phone_${digits}@phone.twiggy-genie.local`;
}

export function normalizeContact(
  type: "email" | "phone",
  raw: string
): string {
  return type === "phone"
    ? normalizePhone(raw)
    : raw.trim().toLowerCase();
}

export function maskContact(type: "email" | "phone", normalized: string): string {
  if (type === "phone") {
    return `${normalized.slice(0, 5)}••••${normalized.slice(-2)}`;
  }
  const [user, domain] = normalized.split("@");
  if (!domain) return normalized;
  return `${user.slice(0, 2)}•••@${domain}`;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(payloadB64)
    .digest("hex");
}

export function createOtpChallenge(
  type: "email" | "phone",
  rawContact: string
): { code: string; otp_token: string; normalized: string; masked: string } {
  const normalized = normalizeContact(type, rawContact);
  const code = String(crypto.randomInt(100000, 1000000));
  const payload = {
    kind: "otp_challenge",
    type,
    contact: normalized,
    code_hash: crypto.createHash("sha256").update(code).digest("hex"),
    exp: Date.now() + 5 * 60 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signPayload(b64);
  return {
    code,
    otp_token: `${b64}.${sig}`,
    normalized,
    masked: maskContact(type, normalized),
  };
}

export function verifyOtpChallenge(
  otpToken: string,
  code: string
): { ok: true; type: "email" | "phone"; contact: string; verification_token: string } | { ok: false; message: string } {
  const [b64, sig] = (otpToken || "").split(".");
  if (!b64 || !sig || signPayload(b64) !== sig) {
    return { ok: false, message: "Invalid OTP session. Please request a new code." };
  }

  let payload: {
    kind: string;
    type: "email" | "phone";
    contact: string;
    code_hash: string;
    exp: number;
  };
  try {
    payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
  } catch {
    return { ok: false, message: "Corrupted OTP token." };
  }

  if (payload.kind !== "otp_challenge" || Date.now() > payload.exp) {
    return { ok: false, message: "OTP has expired. Please request a new code." };
  }

  const expectedHash = crypto
    .createHash("sha256")
    .update(code.trim())
    .digest("hex");
  if (expectedHash !== payload.code_hash) {
    return { ok: false, message: "Incorrect 6-digit OTP. Please try again." };
  }

  // Issue signed verification proof valid for 15 minutes
  const proof = {
    kind: "otp_verified",
    type: payload.type,
    contact: payload.contact,
    exp: Date.now() + 15 * 60 * 1000,
  };
  const proofB64 = Buffer.from(JSON.stringify(proof)).toString("base64url");
  const proofSig = signPayload(proofB64);

  return {
    ok: true,
    type: payload.type,
    contact: payload.contact,
    verification_token: `${proofB64}.${proofSig}`,
  };
}

export function verifyProofToken(
  token: string,
  expectedType: "email" | "phone",
  expectedContact: string
): boolean {
  const [b64, sig] = (token || "").split(".");
  if (!b64 || !sig || signPayload(b64) !== sig) return false;
  try {
    const payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
    return (
      payload.kind === "otp_verified" &&
      payload.type === expectedType &&
      payload.contact === normalizeContact(expectedType, expectedContact) &&
      Date.now() <= payload.exp
    );
  } catch {
    return false;
  }
}
