import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["agent", "admin"]);
  if ("error" in auth) return auth.error;

  const agent = await queryOne<{
    id: string;
    user_id: string;
    rera_agent_id: string | null;
    license_number: string | null;
    bio: string | null;
    experience_years: number;
    operating_cities: string[];
    specializations: string[];
    kyc_status: string;
    commission_rate_pct: string;
    rating: string;
    total_deals: number;
    availability_schedule: unknown;
  }>(
    `SELECT * FROM agents WHERE user_id = $1 AND deleted_at IS NULL`,
    [auth.user.id]
  );

  if (!agent && auth.user.role !== "admin") {
    return NextResponse.json({ error: "Agent profile not found" }, { status: 404 });
  }

  const agentFilter = agent ? "p.agent_id = $1" : "TRUE";
  const leadFilter = agent ? "l.agent_id = $1" : "TRUE";
  const apptFilter = agent ? "ap.agent_id = $1" : "TRUE";
  const bookingFilter = agent ? "b.agent_id = $1" : "TRUE";
  const commFilter = agent ? "c.agent_id = $1" : "TRUE";
  const params = agent ? [agent.id] : [];

  const [properties, leads, appointments, bookings, commissions, kycDocs] = await Promise.all([
    query(
      `SELECT p.id, p.slug, p.title, p.category, p.price_inr, p.verification_status, p.availability_status,
              c.name AS city_name, loc.name AS locality_name,
              (SELECT COUNT(*)::int FROM property_inventory inv WHERE inv.property_id = p.id AND inv.status = 'available' AND inv.deleted_at IS NULL) AS available_units
       FROM properties p
       JOIN cities c ON c.id = p.city_id
       JOIN locations loc ON loc.id = p.location_id
       WHERE p.deleted_at IS NULL AND ${agentFilter}
       ORDER BY p.created_at DESC`,
      params
    ),
    query(
      `SELECT l.*, p.title AS property_title
       FROM leads l JOIN properties p ON p.id = l.property_id
       WHERE l.deleted_at IS NULL AND ${leadFilter}
       ORDER BY l.created_at DESC`,
      params
    ),
    query(
      `SELECT ap.*, p.title AS property_title, u.full_name AS customer_name, u.phone AS customer_phone
       FROM appointments ap
       JOIN properties p ON p.id = ap.property_id
       JOIN users u ON u.id = ap.customer_id
       WHERE ap.deleted_at IS NULL AND ${apptFilter}
       ORDER BY ap.appointment_date ASC`,
      params
    ),
    query(
      `SELECT b.*, p.title AS property_title, cu.full_name AS customer_name, cu.phone AS customer_phone,
              inv.unit_code
       FROM bookings b
       JOIN properties p ON p.id = b.property_id
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN property_inventory inv ON inv.id = b.inventory_id
       WHERE b.deleted_at IS NULL AND ${bookingFilter}
       ORDER BY b.created_at DESC`,
      params
    ),
    query(
      `SELECT c.*, b.booking_reference, p.title AS property_title
       FROM commissions c
       JOIN bookings b ON b.id = c.booking_id
       JOIN properties p ON p.id = b.property_id
       WHERE ${commFilter}
       ORDER BY c.created_at DESC`,
      params
    ),
    agent
      ? query(
          `SELECT * FROM verification_documents WHERE entity_type = 'agent' AND entity_id = $1 ORDER BY created_at DESC`,
          [agent.id]
        )
      : Promise.resolve({ rows: [], rowCount: 0 }),
  ]);

  return NextResponse.json({
    agent,
    properties: properties.rows,
    leads: leads.rows,
    appointments: appointments.rows,
    bookings: bookings.rows,
    commissions: commissions.rows,
    kycDocs: kycDocs.rows,
  });
}
