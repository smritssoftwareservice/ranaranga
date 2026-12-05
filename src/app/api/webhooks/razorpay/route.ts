import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import {
  verifyRazorpayWebhookSignature,
  verifySandboxWebhookSignature,
} from "@/lib/integrations/razorpay";
import { recordVerifiedPaymentAndHoldReservation } from "@/lib/booking-engine";

export async function POST(req: Request) {
  await initQuickEstateDb();
  const rawBody = await req.text();
  const razorpaySig = req.headers.get("x-razorpay-signature");
  const sandboxSig = req.headers.get("x-quickestate-sandbox-signature");

  const isLiveValid = verifyRazorpayWebhookSignature(rawBody, razorpaySig);
  const isSandboxValid = !isLiveValid && verifySandboxWebhookSignature(rawBody, sandboxSig);

  if (!isLiveValid && !isSandboxValid) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            method?: string;
            status?: string;
          };
        };
      };
    };

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const entity = event.payload?.payment?.entity;
      if (!entity?.order_id || !entity?.id) {
        return NextResponse.json({ error: "Missing payment entity fields" }, { status: 400 });
      }

      const result = await recordVerifiedPaymentAndHoldReservation({
        gatewayOrderId: entity.order_id,
        gatewayPaymentId: entity.id,
        gatewaySignature: razorpaySig || sandboxSig,
        method: entity.method || "upi",
        webhookVerified: true,
        webhookPayload: event,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    return NextResponse.json({ ok: true, ignoredEvent: event.event || "unknown" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 400 }
    );
  }
}
