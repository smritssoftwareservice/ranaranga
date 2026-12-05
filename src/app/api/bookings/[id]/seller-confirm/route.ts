import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { confirmSellerReservation } from "@/lib/booking-engine";

const schema = z.object({
  approved: z.boolean(),
  reason: z.string().trim().max(400).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["agent", "builder", "owner", "admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation payload" }, { status: 400 });
  }

  const ownership = await queryOne<{
    agent_user_id: string | null;
    builder_user_id: string | null;
    owner_user_id: string | null;
  }>(
    `SELECT a.user_id AS agent_user_id, bu.user_id AS builder_user_id, po.user_id AS owner_user_id
     FROM bookings b
     LEFT JOIN agents a ON a.id = b.agent_id
     LEFT JOIN builders bu ON bu.id = b.builder_id
     LEFT JOIN property_owners po ON po.id = b.owner_id
     WHERE b.id = $1`,
    [id]
  );

  if (!ownership) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const authorized =
    auth.user.role === "admin" ||
    ownership.agent_user_id === auth.user.id ||
    ownership.builder_user_id === auth.user.id ||
    ownership.owner_user_id === auth.user.id;

  if (!authorized) {
    return NextResponse.json({ error: "Not authorized to confirm this booking" }, { status: 403 });
  }

  try {
    const result = await confirmSellerReservation({
      bookingId: id,
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      approved: parsed.data.approved,
      reason: parsed.data.reason,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Seller confirmation failed" },
      { status: 400 }
    );
  }
}
