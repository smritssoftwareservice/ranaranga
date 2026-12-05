import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";

const patchLeadSchema = z.object({
  status: z.enum([
    "new_lead",
    "contacted",
    "interested",
    "site_visit_scheduled",
    "negotiation",
    "converted",
    "lost",
  ]),
  notes: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["agent", "builder", "admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const parsed = patchLeadSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid lead update" }, { status: 400 });
  }

  const updated = await queryOne(
    `UPDATE leads
     SET status = $1,
         notes = COALESCE($2, notes),
         last_contacted_at = NOW(),
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [parsed.data.status, parsed.data.notes ?? null, id]
  );

  if (!updated) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ lead: updated });
}
