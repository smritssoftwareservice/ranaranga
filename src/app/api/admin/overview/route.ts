import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getAllIntegrationStatuses } from "@/lib/integrations/status";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const metrics = await queryOne<Record<string, string | number>>(
    `SELECT
       (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL) AS total_users,
       (SELECT COUNT(*)::int FROM agents WHERE deleted_at IS NULL AND is_active = TRUE) AS active_agents,
       (SELECT COUNT(*)::int FROM builders WHERE deleted_at IS NULL AND verification_status = 'verified') AS verified_builders,
       (SELECT COUNT(*)::int FROM properties WHERE deleted_at IS NULL) AS total_listings,
       (SELECT COUNT(*)::int FROM property_inventory WHERE deleted_at IS NULL AND status = 'available') AS available_inventory,
       (SELECT COUNT(*)::int FROM bookings WHERE deleted_at IS NULL AND status IN ('payment_initiated','payment_successful','reservation_pending_seller_confirmation','reserved','visit_scheduled','visited')) AS active_reservations,
       (SELECT COUNT(*)::int FROM bookings WHERE deleted_at IS NULL AND status IN ('accepted','completed')) AS completed_bookings,
       (SELECT COALESCE(SUM(amount_inr), 0)::bigint FROM payments WHERE status = 'captured') AS gross_transaction_value_inr,
       (SELECT COALESCE(SUM(platform_share_inr), 0)::bigint FROM commissions) AS platform_revenue_inr,
       (SELECT COALESCE(SUM(eligible_refund_inr), 0)::bigint FROM refunds WHERE status IN ('initiated','approved','processing','processed')) AS total_refunds_inr,
       (SELECT COUNT(*)::int FROM bookings WHERE deleted_at IS NULL) AS total_bookings_count`
  );

  const totalBookings = Number(metrics?.total_bookings_count ?? 0);
  const completedBookings = Number(metrics?.completed_bookings ?? 0);
  const activeReservations = Number(metrics?.active_reservations ?? 0);
  const conversionRatePct =
    totalBookings > 0 ? Math.round(((completedBookings + activeReservations) / totalBookings) * 1000) / 10 : 0;

  const [
    pendingAgents,
    pendingBuilders,
    pendingProperties,
    reportedListings,
    cities,
    localities,
    policies,
    campaigns,
    complaints,
    recentBookings,
    recentRefunds,
    auditLogs,
    subscriptions,
  ] = await Promise.all([
    query(`SELECT a.*, u.full_name, u.email, u.phone FROM agents a JOIN users u ON u.id = a.user_id WHERE a.deleted_at IS NULL ORDER BY a.created_at DESC`),
    query(`SELECT b.*, u.full_name, u.email FROM builders b JOIN users u ON u.id = b.user_id WHERE b.deleted_at IS NULL ORDER BY b.created_at DESC`),
    query(`SELECT p.id, p.title, p.slug, p.category, p.price_inr, p.rera_id, p.rera_verified, p.verification_status, p.is_featured, p.is_reported, p.report_reason, c.name AS city_name, l.name AS locality_name FROM properties p JOIN cities c ON c.id = p.city_id JOIN locations l ON l.id = p.location_id WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC`),
    query(`SELECT id, title, slug, report_reason, verification_status, availability_status FROM properties WHERE is_reported = TRUE AND deleted_at IS NULL`),
    query(`SELECT * FROM cities ORDER BY launch_order ASC, name ASC`),
    query(`SELECT l.*, c.name AS city_name FROM locations l JOIN cities c ON c.id = l.city_id ORDER BY c.name ASC, l.name ASC`),
    query(`SELECT * FROM booking_policies ORDER BY created_at DESC`),
    query(`SELECT * FROM promotional_campaigns ORDER BY created_at DESC`),
    query(`SELECT cm.*, u.full_name AS reporter_name FROM complaints cm JOIN users u ON u.id = cm.user_id ORDER BY cm.created_at DESC LIMIT 30`),
    query(`SELECT b.*, p.title AS property_title, cu.full_name AS customer_name FROM bookings b JOIN properties p ON p.id = b.property_id JOIN users cu ON cu.id = b.customer_id WHERE b.deleted_at IS NULL ORDER BY b.created_at DESC LIMIT 25`),
    query(`SELECT r.*, b.booking_reference FROM refunds r JOIN bookings b ON b.id = r.booking_id ORDER BY r.created_at DESC LIMIT 25`),
    query(`SELECT al.*, u.full_name AS actor_name FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id ORDER BY al.created_at DESC LIMIT 40`),
    query(`SELECT s.*, u.full_name, u.email FROM subscriptions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC`),
  ]);

  return NextResponse.json({
    metrics: { ...metrics, conversion_rate_pct: conversionRatePct },
    integrations: getAllIntegrationStatuses(),
    agents: pendingAgents.rows,
    builders: pendingBuilders.rows,
    properties: pendingProperties.rows,
    reportedListings: reportedListings.rows,
    cities: cities.rows,
    localities: localities.rows,
    policies: policies.rows,
    campaigns: campaigns.rows,
    complaints: complaints.rows,
    bookings: recentBookings.rows,
    refunds: recentRefunds.rows,
    auditLogs: auditLogs.rows,
    subscriptions: subscriptions.rows,
  });
}
