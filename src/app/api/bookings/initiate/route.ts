import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { initiateBookingWithLock } from "@/lib/booking-engine";

const initiateSchema = z.object({
  propertyId: z.string().uuid(),
  inventoryId: z.string().uuid().optional().nullable(),
  agreementAccepted: z.literal(true),
  dpdpConsentAccepted: z.literal(true),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const ip = getClientIp(req);
  const rl = checkRateLimit(`book-init:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const parsed = initiateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid booking parameters" },
      { status: 400 }
    );
  }

  try {
    const result = await initiateBookingWithLock({
      customerId: auth.user.id,
      propertyId: parsed.data.propertyId,
      inventoryId: parsed.data.inventoryId,
      agreementAccepted: parsed.data.agreementAccepted,
      dpdpConsentAccepted: parsed.data.dpdpConsentAccepted,
      notes: parsed.data.notes,
      ipAddress: ip,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not initiate booking";
    const status = message.includes("currently") || message.includes("No available") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
