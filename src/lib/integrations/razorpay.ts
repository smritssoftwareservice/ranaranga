import crypto from "node:crypto";

export interface RazorpayOrderRequest {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResult {
  gateway: "razorpay" | "sandbox_test";
  orderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string | null;
  liveGatewayActive: boolean;
  notice: string;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
}

export function isSandboxModeEnabled(): boolean {
  return process.env.ENABLE_SANDBOX_MODE === "true" || process.env.NODE_ENV !== "production";
}

export async function createPaymentOrder(input: RazorpayOrderRequest): Promise<RazorpayOrderResult> {
  const amountPaise = Math.round(input.amountInr * 100);

  if (isRazorpayConfigured()) {
    const keyId = process.env.RAZORPAY_KEY_ID!.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: input.receipt,
        notes: input.notes ?? {},
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Razorpay order creation failed (${response.status}): ${errBody}`);
    }

    const order = (await response.json()) as { id: string; amount: number; currency: "INR" };
    return {
      gateway: "razorpay",
      orderId: order.id,
      amountPaise: order.amount,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || keyId,
      liveGatewayActive: true,
      notice: "Live Razorpay order created.",
    };
  }

  if (!isSandboxModeEnabled()) {
    throw new Error("Razorpay credentials are not configured and sandbox mode is disabled.");
  }

  const sandboxOrderId = `order_sandbox_${crypto.randomBytes(8).toString("hex")}`;
  return {
    gateway: "sandbox_test",
    orderId: sandboxOrderId,
    amountPaise,
    currency: "INR",
    keyId: null,
    liveGatewayActive: false,
    notice:
      "Razorpay API keys are not yet configured. Using Beta Sandbox Test Order (no real funds are charged).",
  };
}

export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !signatureHeader) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createSandboxWebhookSignature(rawBody: string): string {
  const secret = process.env.AUTH_SECRET?.trim() || "quickestate-local-dev-secret-change-me";
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySandboxWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!isSandboxModeEnabled() || !signatureHeader) return false;
  const expected = createSandboxWebhookSignature(rawBody);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function initiateRazorpayRefund(params: {
  paymentId: string;
  amountInr: number;
  notes?: Record<string, string>;
}): Promise<{ gatewayRefundId: string; status: "processed" | "processing"; live: boolean }> {
  if (isRazorpayConfigured() && !params.paymentId.startsWith("pay_sandbox_")) {
    const keyId = process.env.RAZORPAY_KEY_ID!.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(params.amountInr * 100),
          notes: params.notes ?? {},
        }),
      }
    );

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Razorpay refund failed (${response.status}): ${errBody}`);
    }

    const refund = (await response.json()) as { id: string; status: string };
    return {
      gatewayRefundId: refund.id,
      status: refund.status === "processed" ? "processed" : "processing",
      live: true,
    };
  }

  return {
    gatewayRefundId: `rfnd_sandbox_${crypto.randomBytes(6).toString("hex")}`,
    status: "processing",
    live: false,
  };
}
