import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const user = auth.user;
  let whereClause = "b.customer_id = $1";
  const params: unknown[] = [user.id];

  if (user.role === "admin") {
    whereClause = "TRUE";
    params.length = 0;
  } else if (user.role === "agent") {
    whereClause = "(a.user_id = $1 OR b.customer_id = $1)";
  } else if (user.role === "builder") {
    whereClause = "(bu.user_id = $1 OR b.customer_id = $1)";
  } else if (user.role === "owner") {
    whereClause = "(po.user_id = $1 OR b.customer_id = $1)";
  }

  const res = await query(
    `SELECT
       b.*,
       p.slug AS property_slug, p.title AS property_title, p.category AS property_category,
       c.name AS city_name, l.name AS locality_name,
       inv.unit_code, inv.tower_or_block,
       cu.full_name AS customer_name, cu.phone AS customer_phone, cu.email AS customer_email,
       au.full_name AS agent_name, au.phone AS agent_phone,
       pay.receipt_number, pay.gateway, pay.status AS payment_status, pay.method AS payment_method,
       rf.status AS refund_status, rf.eligible_refund_inr, rf.expected_settlement_days,
       (SELECT url FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS property_image
     FROM bookings b
     JOIN properties p ON p.id = b.property_id
     JOIN cities c ON c.id = p.city_id
     JOIN locations l ON l.id = p.location_id
     JOIN users cu ON cu.id = b.customer_id
     LEFT JOIN property_inventory inv ON inv.id = b.inventory_id
     LEFT JOIN agents a ON a.id = b.agent_id
     LEFT JOIN users au ON au.id = a.user_id
     LEFT JOIN builders bu ON bu.id = b.builder_id
     LEFT JOIN property_owners po ON po.id = b.owner_id
     LEFT JOIN LATERAL (
       SELECT receipt_number, gateway, status, method FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
     ) pay ON TRUE
     LEFT JOIN LATERAL (
       SELECT status, eligible_refund_inr, expected_settlement_days FROM refunds WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
     ) rf ON TRUE
     WHERE b.deleted_at IS NULL AND ${whereClause}
     ORDER BY b.created_at DESC`,
    params
  );

  return NextResponse.json({ bookings: res.rows });
}
