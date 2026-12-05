import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const patchUnitSchema = z.object({
  status: z.enum(["available", "blocked", "sold"]).optional(),
  priceInr: z.number().int().positive().optional(),
  assignAgentId: z.string().uuid().optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ unitId: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["builder", "owner", "admin"]);
  if ("error" in auth) return auth.error;

  const { unitId } = await context.params;
  const parsed = patchUnitSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid unit update" }, { status: 400 });
  }

  const unit = await queryOne<{
    id: string;
    property_id: string;
    status: string;
    price_inr: string;
    builder_user_id: string | null;
    owner_user_id: string | null;
  }>(
    `SELECT inv.id, inv.property_id, inv.status, inv.price_inr,
            b.user_id AS builder_user_id, o.user_id AS owner_user_id
     FROM property_inventory inv
     JOIN properties p ON p.id = inv.property_id
     LEFT JOIN builders b ON b.id = p.builder_id
     LEFT JOIN property_owners o ON o.id = p.owner_id
     WHERE inv.id = $1 AND inv.deleted_at IS NULL`,
    [unitId]
  );

  if (!unit) {
    return NextResponse.json({ error: "Inventory unit not found" }, { status: 404 });
  }

  const authorized =
    auth.user.role === "admin" ||
    unit.builder_user_id === auth.user.id ||
    unit.owner_user_id === auth.user.id;

  if (!authorized) {
    return NextResponse.json(
      { error: "Forbidden: you do not own this project inventory." },
      { status: 403 }
    );
  }

  if ((unit.status === "locked" || unit.status === "reserved") && parsed.data.status === "available") {
    return NextResponse.json(
      { error: "Cannot force-release an actively locked/reserved unit while booking is active." },
      { status: 409 }
    );
  }

  const updated = await queryOne(
    `UPDATE property_inventory
     SET status = COALESCE($1, status),
         price_inr = COALESCE($2, price_inr),
         version = version + 1,
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [parsed.data.status ?? null, parsed.data.priceInr ?? null, unitId]
  );

  if (parsed.data.assignAgentId !== undefined) {
    await queryOne(`UPDATE properties SET agent_id = $1, updated_at = NOW() WHERE id = $2`, [
      parsed.data.assignAgentId,
      unit.property_id,
    ]);
  }

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: "inventory.updated",
    resourceType: "property_inventory",
    resourceId: unitId,
    beforeState: { status: unit.status, priceInr: unit.price_inr },
    afterState: parsed.data,
  });

  return NextResponse.json({ unit: updated });
}
