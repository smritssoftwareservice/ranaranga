import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const format = url.searchParams.get("format") || "json";

  const rows = await query<{
    booking_reference: string;
    property_title: string;
    city_name: string;
    customer_name: string;
    booking_status: string;
    property_price_inr: string;
    total_payable_inr: string;
    payment_status: string | null;
    receipt_number: string | null;
    eligible_refund_inr: string | null;
    created_at: string;
  }>(
    `SELECT
       b.booking_reference,
       p.title AS property_title,
       c.name AS city_name,
       cu.full_name AS customer_name,
       b.status AS booking_status,
       b.property_price_inr,
       b.total_payable_inr,
       pay.status AS payment_status,
       pay.receipt_number,
       rf.eligible_refund_inr,
       b.created_at
     FROM bookings b
     JOIN properties p ON p.id = b.property_id
     JOIN cities c ON c.id = p.city_id
     JOIN users cu ON cu.id = b.customer_id
     LEFT JOIN payments pay ON pay.booking_id = b.id
     LEFT JOIN refunds rf ON rf.booking_id = b.id
     WHERE b.deleted_at IS NULL
     ORDER BY b.created_at DESC`
  );

  if (format === "csv") {
    const header =
      "booking_reference,property_title,city,customer,booking_status,property_price_inr,paid_inr,payment_status,receipt_number,refund_inr,created_at";
    const body = rows.rows
      .map((r) =>
        [
          r.booking_reference,
          `"${String(r.property_title).replace(/"/g, '""')}"`,
          r.city_name,
          `"${String(r.customer_name).replace(/"/g, '""')}"`,
          r.booking_status,
          r.property_price_inr,
          r.total_payable_inr,
          r.payment_status ?? "",
          r.receipt_number ?? "",
          r.eligible_refund_inr ?? "0",
          r.created_at,
        ].join(",")
      )
      .join("\n");

    return new Response(`${header}\n${body}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="quickestate-financial-report.csv"',
      },
    });
  }

  return NextResponse.json({ rows: rows.rows });
}
