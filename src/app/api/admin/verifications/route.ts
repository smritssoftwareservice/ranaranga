import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const verifySchema = z.object({
  entityType: z.enum(["agent", "builder", "property"]),
  entityId: z.string().uuid(),
  decision: z.enum(["verified", "rejected"]),
  reraVerified: z.boolean().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const parsed = verifySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification request" }, { status: 400 });
  }

  const { entityType, entityId, decision, reraVerified, notes } = parsed.data;

  if (entityType === "agent") {
    await query(
      `UPDATE agents SET kyc_status = $1, verification_notes = COALESCE($2, verification_notes), updated_at = NOW() WHERE id = $3`,
      [decision, notes ?? null, entityId]
    );
  } else if (entityType === "builder") {
    await query(
      `UPDATE builders SET verification_status = $1, verification_notes = COALESCE($2, verification_notes), updated_at = NOW() WHERE id = $3`,
      [decision, notes ?? null, entityId]
    );
  } else if (entityType === "property") {
    await query(
      `UPDATE properties
       SET verification_status = $1,
           rera_verified = COALESCE($2, rera_verified),
           updated_at = NOW()
       WHERE id = $3`,
      [decision, reraVerified ?? null, entityId]
    );
  }

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: "admin",
    action: `admin.verification_${decision}`,
    resourceType: entityType,
    resourceId: entityId,
    afterState: { decision, reraVerified, notes },
  });

  return NextResponse.json({ ok: true });
}
