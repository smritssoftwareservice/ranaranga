import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import {
  isRazorpayConfigured,
  isSandboxModeEnabled,
  verifyRazorpayCheckoutSignature,
} from "@/lib/integrations/razorpay";
import { recordVerifiedPaymentAndHoldReservation } from "@/lib/booking-engine";

const verifySchema = z.object({
  gateway: z.enum(["razorpay", "sandbox_test"]),
  gatewayOrderId: z.string().min(4),
  gatewayPaymentId: z.string().min(4).optional(),
  gatewaySignature: z.string().optional(),
  method: z.enum(["upi", "card", "netbanking", "wallet", "sandbox"]).default("upi"),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = verifySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment verification payload" }, { status: 400 });
  }

  const paymentRow = await queryOne<{ id: string; user_id: string; gateway: string }>(
    `SELECT id, user_id, gateway FROM payments WHERE gateway_order_id = $1`,
    [parsed.data.gatewayOrderId]
  );

  if (!paymentRow || (paymentRow.user_id !== auth.user.id && auth.user.role !== "admin")) {
    return NextResponse.json({ error: "Payment order not found" }, { status: 404 });
  }

  if (parsed.data.gateway === "razorpay") {
    if (!isRazorpayConfigured()) {
      return NextResponse.json({ error: "Razorpay gateway is not active" }, { status: 400 });
    }
    if (!parsed.data.gatewayPaymentId || !parsed.data.gatewaySignature) {
      return NextResponse.json({ error: "Missing Razorpay payment ID or signature" }, { status: 400 });
    }
    const valid = verifyRazorpayCheckoutSignature({
      orderId: parsed.data.gatewayOrderId,
      paymentId: parsed.data.gatewayPaymentId,
      signature: parsed.data.gatewaySignature,
    });
    if (!valid) {
      return NextResponse.json({ error: "Razorpay signature verification failed" }, { status: 401 });
    }

    const res = await recordVerifiedPaymentAndHoldReservation({
      gatewayOrderId: parsed.data.gatewayOrderId,
      gatewayPaymentId: parsed.data.gatewayPaymentId,
      gatewaySignature: parsed.data.gatewaySignature,
      method: parsed.data.method,
      webhookVerified: true,
    });
    return NextResponse.json({ ok: true, ...res });
  }

  // Sandbox test verification (only when Razorpay keys are unconfigured & sandbox enabled)
  if (!isSandboxModeEnabled() || isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Sandbox payment verification is disabled when live Razorpay is active or sandbox mode is off." },
      { status: 403 }
    );
  }

  const sandboxPaymentId = `pay_sandbox_${crypto.randomBytes(8).toString("hex")}`;
  const res = await recordVerifiedPaymentAndHoldReservation({
    gatewayOrderId: parsed.data.gatewayOrderId,
    gatewayPaymentId: sandboxPaymentId,
    gatewaySignature: "sandbox_verified",
    method: parsed.data.method,
    webhookVerified: true,
    webhookPayload: { mode: "beta_sandbox_test", verifiedAt: new Date().toISOString() },
  });

  return NextResponse.json({
    ok: true,
    sandboxMode: true,
    notice: "Verified in Beta Sandbox Test Mode (no real funds charged).",
    ...res,
  });
}
