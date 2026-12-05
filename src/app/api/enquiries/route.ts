import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { writeAuditLog } from "@/lib/audit";

const enquirySchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().min(8).max(20),
  source: z.enum(["web_enquiry", "whatsapp", "mobile_app"]).default("web_enquiry"),
  notes: z.string().trim().max(800).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const user = await getSessionUser(req);
  const parsed = enquirySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid enquiry" }, { status: 400 });
  }

  const prop = await queryOne<{
    id: string;
    title: string;
    price_inr: string;
    agent_id: string | null;
    builder_id: string | null;
    agent_user_id: string | null;
  }>(
    `SELECT p.id, p.title, p.price_inr, p.agent_id, p.builder_id, a.user_id AS agent_user_id
     FROM properties p
     LEFT JOIN agents a ON a.id = p.agent_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [parsed.data.propertyId]
  );

  if (!prop) {
    return NextResponse.json({ error: "Property not found" }, { status: 404 });
  }

  const lead = await queryOne<{ id: string }>(
    `INSERT INTO leads (
       property_id, customer_id, agent_id, builder_id,
       lead_name, lead_email, lead_phone, source, status, budget_inr, notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'new_lead', $9, $10)
     RETURNING id`,
    [
      prop.id,
      user?.id ?? null,
      prop.agent_id,
      prop.builder_id,
      parsed.data.name,
      parsed.data.email || null,
      parsed.data.phone,
      parsed.data.source,
      prop.price_inr,
      parsed.data.notes || null,
    ]
  );

  if (prop.agent_user_id) {
    await dispatchNotification({
      userId: prop.agent_user_id,
      eventType: "new_customer_enquiry",
      title: `New Enquiry: ${prop.title}`,
      body: `${parsed.data.name} (${parsed.data.phone}) requested details via ${parsed.data.source}.`,
      actionUrl: "/agent",
      channels: ["in_app", "email"],
    });
  }

  await writeAuditLog({
    actorUserId: user?.id ?? null,
    actorRole: user?.role ?? "guest",
    action: "lead.created",
    resourceType: "lead",
    resourceId: lead!.id,
  });

  return NextResponse.json({ ok: true, leadId: lead!.id }, { status: 201 });
}
