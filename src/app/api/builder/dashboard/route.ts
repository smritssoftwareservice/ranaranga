import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["builder", "owner", "admin"]);
  if ("error" in auth) return auth.error;

  const builder = await queryOne<{ id: string; company_name: string; verification_status: string; rera_registration_no: string | null }>(
    `SELECT * FROM builders WHERE user_id = $1 AND deleted_at IS NULL`,
    [auth.user.id]
  );
  const owner = await queryOne<{ id: string; owner_type: string; ownership_proof_status: string }>(
    `SELECT * FROM property_owners WHERE user_id = $1 AND deleted_at IS NULL`,
    [auth.user.id]
  );

  let propFilter = "TRUE";
  const params: unknown[] = [];
  if (auth.user.role === "builder" && builder) {
    propFilter = "p.builder_id = $1";
    params.push(builder.id);
  } else if (auth.user.role === "owner" && owner) {
    propFilter = "p.owner_id = $1";
    params.push(owner.id);
  } else if (auth.user.role !== "admin") {
    propFilter = "FALSE";
  }

  const [properties, inventory, bookings, leads, commissions, agentsList] = await Promise.all([
    query(
      `SELECT p.*, c.name AS city_name, l.name AS locality_name,
              au.full_name AS assigned_agent_name
       FROM properties p
       JOIN cities c ON c.id = p.city_id
       JOIN locations l ON l.id = p.location_id
       LEFT JOIN agents a ON a.id = p.agent_id
       LEFT JOIN users au ON au.id = a.user_id
       WHERE p.deleted_at IS NULL AND ${propFilter}
       ORDER BY p.created_at DESC`,
      params
    ),
    query(
      `SELECT inv.*, p.title AS property_title, p.slug AS property_slug
       FROM property_inventory inv
       JOIN properties p ON p.id = inv.property_id
       WHERE inv.deleted_at IS NULL AND p.deleted_at IS NULL AND ${propFilter}
       ORDER BY p.title ASC, inv.unit_code ASC`,
      params
    ),
    query(
      `SELECT b.*, p.title AS property_title, inv.unit_code, cu.full_name AS customer_name, cu.phone AS customer_phone
       FROM bookings b
       JOIN properties p ON p.id = b.property_id
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN property_inventory inv ON inv.id = b.inventory_id
       WHERE b.deleted_at IS NULL AND ${propFilter}
       ORDER BY b.created_at DESC`,
      params
    ),
    query(
      `SELECT l.*, p.title AS property_title
       FROM leads l JOIN properties p ON p.id = l.property_id
       WHERE l.deleted_at IS NULL AND ${propFilter}
       ORDER BY l.created_at DESC`,
      params
    ),
    query(
      `SELECT cm.*, b.booking_reference, p.title AS property_title, au.full_name AS agent_name
       FROM commissions cm
       JOIN bookings b ON b.id = cm.booking_id
       JOIN properties p ON p.id = b.property_id
       LEFT JOIN agents a ON a.id = cm.agent_id
       LEFT JOIN users au ON au.id = a.user_id
       WHERE ${propFilter}
       ORDER BY cm.created_at DESC`,
      params
    ),
    query(
      `SELECT a.id, u.full_name, a.kyc_status, a.rera_agent_id
       FROM agents a JOIN users u ON u.id = a.user_id
       WHERE a.deleted_at IS NULL ORDER BY u.full_name ASC`
    ),
  ]);

  return NextResponse.json({
    builder,
    owner,
    properties: properties.rows,
    inventory: inventory.rows,
    bookings: bookings.rows,
    leads: leads.rows,
    commissions: commissions.rows,
    agents: agentsList.rows,
  });
}
