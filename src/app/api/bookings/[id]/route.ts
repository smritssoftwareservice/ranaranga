import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const booking = await queryOne<Record<string, unknown>>(
    `SELECT
       b.*,
       p.slug AS property_slug, p.title AS property_title, p.category AS property_category,
       p.exact_address, p.show_exact_address, p.rera_id, p.rera_verified,
       c.name AS city_name, l.name AS locality_name,
       inv.unit_code, inv.tower_or_block, inv.floor_number AS unit_floor, inv.area_sqft AS unit_area_sqft,
       cu.full_name AS customer_name, cu.email AS customer_email, cu.phone AS customer_phone,
       au.full_name AS agent_name, au.phone AS agent_phone, au.email AS agent_email, a.user_id AS agent_user_id,
       bu.company_name AS builder_name, bu.user_id AS builder_user_id,
       po.user_id AS owner_user_id,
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
     WHERE b.id = $1 AND b.deleted_at IS NULL`,
    [id]
  );

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const u = auth.user;
  const isParticipant =
    u.role === "admin" ||
    booking.customer_id === u.id ||
    booking.agent_user_id === u.id ||
    booking.builder_user_id === u.id ||
    booking.owner_user_id === u.id;

  if (!isParticipant) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  const [history, payments, refunds, appointments] = await Promise.all([
    query(`SELECT * FROM booking_status_history WHERE booking_id = $1 ORDER BY created_at ASC`, [id]),
    query(`SELECT * FROM payments WHERE booking_id = $1 ORDER BY created_at DESC`, [id]),
    query(`SELECT * FROM refunds WHERE booking_id = $1 ORDER BY created_at DESC`, [id]),
    query(`SELECT * FROM appointments WHERE booking_id = $1 AND deleted_at IS NULL ORDER BY appointment_date ASC`, [id]),
  ]);

  return NextResponse.json({
    booking,
    history: history.rows,
    payments: payments.rows,
    refunds: refunds.rows,
    appointments: appointments.rows,
  });
}
