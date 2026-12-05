import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const kycSchema = z.object({
  reraAgentId: z.string().trim().min(4).max(80),
  licenseNumber: z.string().trim().min(3).max(60),
  documentType: z.enum(["rera_certificate", "pan_card", "aadhaar_masked"]),
  documentNumberMasked: z.string().trim().min(4).max(40),
  fileUrl: z.string().trim().url().or(z.string().startsWith("/")),
  bio: z.string().trim().max(600).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["agent", "admin"]);
  if ("error" in auth) return auth.error;

  const parsed = kycSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid KYC payload" }, { status: 400 });
  }

  const agent = await queryOne<{ id: string }>(`SELECT id FROM agents WHERE user_id = $1`, [auth.user.id]);
  if (!agent) {
    return NextResponse.json({ error: "Agent profile not found" }, { status: 404 });
  }

  await query(
    `UPDATE agents
     SET rera_agent_id = $1,
         license_number = $2,
         bio = COALESCE($3, bio),
         kyc_status = 'under_review',
         updated_at = NOW()
     WHERE id = $4`,
    [parsed.data.reraAgentId, parsed.data.licenseNumber, parsed.data.bio ?? null, agent.id]
  );

  const doc = await queryOne(
    `INSERT INTO verification_documents (entity_type, entity_id, submitted_by, document_type, document_number_masked, file_url, status)
     VALUES ('agent', $1, $2, $3, $4, $5, 'pending')
     RETURNING *`,
    [
      agent.id,
      auth.user.id,
      parsed.data.documentType,
      parsed.data.documentNumberMasked,
      parsed.data.fileUrl,
    ]
  );

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    action: "agent.kyc_submitted",
    resourceType: "agent",
    resourceId: agent.id,
  });

  return NextResponse.json({ ok: true, document: doc, kycStatus: "under_review" }, { status: 201 });
}
