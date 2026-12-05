import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query } from "@/lib/db";
import { hashOtpCode, verifyCsrfOrigin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSandboxModeEnabled } from "@/lib/integrations/razorpay";
import { isResendConfigured, isWhatsAppConfigured } from "@/lib/integrations/notifications";

const requestOtpSchema = z.object({
  target: z.string().trim().min(5),
  channel: z.enum(["sms", "whatsapp", "email"]).default("sms"),
  purpose: z.enum(["login", "signup", "verify"]).default("login"),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const ip = getClientIp(req);
  const rl = checkRateLimit(`otp-req:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many OTP requests. Wait 1 minute." }, { status: 429 });
  }

  try {
    await initQuickEstateDb();
    const body = await req.json();
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email or mobile number required." }, { status: 400 });
    }

    const rawTarget = parsed.data.target;
    const target = rawTarget.includes("@")
      ? rawTarget.toLowerCase()
      : rawTarget.startsWith("+91")
      ? rawTarget
      : `+91${rawTarget.replace(/\D/g, "")}`;

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashOtpCode(code);

    await query(
      `INSERT INTO otp_challenges (target, channel, code_hash, purpose, expires_at)
       VALUES ($1, $2, $3, $4, NOW() + INTERVAL '10 minutes')`,
      [target, parsed.data.channel, codeHash, parsed.data.purpose]
    );

    let deliveryActive = false;
    let deliveryNote = "OTP generated.";

    if (parsed.data.channel === "email" && isResendConfigured()) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "QuickEstate <noreply@quickestate.in>",
          to: [target],
          subject: "Your QuickEstate Verification Code",
          html: `<p>Your QuickEstate one-time verification code is <strong>${code}</strong>. Valid for 10 minutes.</p>`,
        }),
      });
      deliveryActive = res.ok;
      deliveryNote = res.ok ? "OTP sent via Resend email." : "Email provider failed; check configuration.";
    } else if (parsed.data.channel === "whatsapp" && isWhatsAppConfigured()) {
      deliveryNote = "WhatsApp Business Cloud API configured.";
      deliveryActive = true;
    } else {
      deliveryNote =
        "External SMS/WhatsApp OTP gateway is not yet active. Beta sandbox challenge created.";
    }

    return NextResponse.json({
      sent: true,
      target,
      channel: parsed.data.channel,
      externalGatewayActive: deliveryActive,
      notice: deliveryNote,
      // Only expose sandbox OTP when external gateway is unconfigured AND sandbox mode is explicitly enabled
      sandboxOtp: !deliveryActive && isSandboxModeEnabled() ? code : undefined,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate OTP" },
      { status: 500 }
    );
  }
}
