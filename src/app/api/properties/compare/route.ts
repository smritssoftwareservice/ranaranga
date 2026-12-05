import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  try {
    await initQuickEstateDb();
    const url = new URL(req.url);
    const ids = (url.searchParams.get("ids") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    if (ids.length === 0) {
      return NextResponse.json({ properties: [] });
    }

    const res = await query(
      `SELECT
         p.id, p.slug, p.title, p.category, p.construction_status, p.possession_date,
         p.price_inr, p.price_per_sqft_inr, p.bedrooms, p.bathrooms, p.area_sqft,
         p.carpet_area_sqft, p.furnishing, p.parking_slots, p.rera_id, p.rera_verified,
         p.verification_status, p.availability_status, p.is_demo,
         c.name AS city_name, l.name AS locality_name, b.company_name AS builder_name,
         (SELECT url FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
         (SELECT COALESCE(json_agg(pa.name), '[]'::json) FROM property_amenities pa WHERE pa.property_id = p.id) AS amenities
       FROM properties p
       JOIN cities c ON c.id = p.city_id
       JOIN locations l ON l.id = p.location_id
       LEFT JOIN builders b ON b.id = p.builder_id
       WHERE p.id = ANY($1::uuid[]) AND p.deleted_at IS NULL`,
      [ids]
    );

    return NextResponse.json({ properties: res.rows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Comparison query failed" },
      { status: 500 }
    );
  }
}
