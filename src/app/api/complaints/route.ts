import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const where = auth.user.role === "admin" ? "TRUE" : "c.user_id = $1";
  const params = auth.user.role === "admin" ? [] : [auth.user.id];

  const rows = await query(
    `SELECT c.*, u.full_name AS reporter_name, p.title AS property_title
     FROM complaints c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN properties p ON p.id = c.property_id
     WHERE ${where}
     ORDER BY c.created_at DESC`,
    params
  );

  return NextResponse.json({ complaints: rows.rows });
}

const createSchema = z.object({
  propertyId: z.string().uuid().optional().nullable(),
  bookingId: z.string().uuid().optional().nullable(),
  category: z.enum([
    "listing_accuracy",
    "booking_refund",
    "agent_conduct",
    "payment_issue",
    "privacy_dpdp",
    "other",
  ]),
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(1500),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  flagReportedListing: z.boolean().optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid complaint" }, { status: 400 });
  }

  const ticketNumber = `TKT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const created = await queryOne(
    `INSERT INTO complaints (ticket_number, user_id, property_id, booking_id, category, subject, description, priority)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      ticketNumber,
      auth.user.id,
      parsed.data.propertyId ?? null,
      parsed.data.bookingId ?? null,
      parsed.data.category,
      parsed.data.subject,
      parsed.data.description,
      parsed.data.priority,
    ]
  );

  if (parsed.data.flagReportedListing && parsed.data.propertyId) {
    await query(
      `UPDATE properties SET is_reported = TRUE, report_reason = $1, updated_at = NOW() WHERE id = $2`,
      [parsed.data.subject, parsed.data.propertyId]
    );
  }

  return NextResponse.json({ complaint: created }, { status: 201 });
}

const patchSchema = z.object({
  complaintId: z.string().uuid(),
  status: z.enum(["open", "investigating", "resolved", "closed"]),
  resolutionNotes: z.string().trim().max(800).optional(),
});

export async function PATCH(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update" }, { status: 400 });
  }

  const updated = await queryOne(
    `UPDATE complaints
     SET status = $1,
         resolution_notes = COALESCE($2, resolution_notes),
         assigned_admin_id = $3,
         updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [parsed.data.status, parsed.data.resolutionNotes ?? null, auth.user.id, parsed.data.complaintId]
  );

  return NextResponse.json({ complaint: updated });
}
