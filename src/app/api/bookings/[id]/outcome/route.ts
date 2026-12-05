import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { processCustomerOutcome } from "@/lib/booking-engine";

const outcomeSchema = z.object({
  outcome: z.enum(["approve", "reject", "cancel"]),
  reason: z.string().trim().max(600).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const parsed = outcomeSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid outcome request" }, { status: 400 });
  }

  try {
    const result = await processCustomerOutcome({
      bookingId: id,
      customerId: auth.user.id,
      outcome: parsed.data.outcome,
      reason: parsed.data.reason,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process booking outcome" },
      { status: 400 }
    );
  }
}
