import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const patchPropSchema = z.object({
  title: z.string().trim().min(5).max(160).optional(),
  priceInr: z.number().int().positive().optional(),
  availabilityStatus: z.enum(["available", "limited", "reserved", "sold_out", "inactive"]).optional(),
});

export async function PATCH(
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
  const parsed = patchPropSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const prop = await queryOne<{
    id: string;
    agent_user_id: string | null;
    builder_user_id: string | null;
    owner_user_id: string | null;
  }>(
    `SELECT p.id, a.user_id AS agent_user_id, b.user_id AS builder_user_id, o.user_id AS owner_user_id
     FROM properties p
     LEFT JOIN agents a ON a.id = p.agent_id
     LEFT JOIN builders b ON b.id = p.builder_id
     LEFT JOIN property_owners o ON o.id = p.owner_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [id]
  );

  if (!prop) {
    return NextResponse.json({ error: "Property not found" }, { status: 404 });
  }

  const authorized =
    auth.user.role === "admin" ||
    prop.agent_user_id === auth.user.id ||
    prop.builder_user_id === auth.user.id ||
    prop.owner_user_id === auth.user.id;

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized to edit this property" }, { status: 403 });
  }

  const updated = await queryOne(
    `UPDATE properties
     SET title = COALESCE($1, title),
         price_inr = COALESCE($2, price_inr),
         availability_status = COALESCE($3, availability_status),
         updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [
      parsed.data.title ?? null,
      parsed.data.priceInr ?? null,
      parsed.data.availabilityStatus ?? null,
      id,
    ]
  );

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: "property.updated",
    resourceType: "property",
    resourceId: id,
    afterState: parsed.data,
  });

  return NextResponse.json({ property: updated });
}
