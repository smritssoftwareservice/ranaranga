import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query } from "@/lib/db";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const res = await query(
    `SELECT p.id, p.slug, p.title, p.category, p.price_inr, p.bedrooms, p.bathrooms, p.area_sqft,
            p.construction_status, p.verification_status, p.rera_verified, p.is_demo,
            c.name AS city_name, l.name AS locality_name,
            (SELECT url FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image
     FROM saved_properties sp
     JOIN properties p ON p.id = sp.property_id
     JOIN cities c ON c.id = p.city_id
     JOIN locations l ON l.id = p.location_id
     WHERE sp.user_id = $1 AND p.deleted_at IS NULL
     ORDER BY sp.created_at DESC`,
    [auth.user.id]
  );

  return NextResponse.json({ saved: res.rows });
}

const toggleSchema = z.object({ propertyId: z.string().uuid() });

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = toggleSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid propertyId" }, { status: 400 });
  }

  await query(
    `INSERT INTO saved_properties (user_id, property_id)
     VALUES ($1, $2) ON CONFLICT (user_id, property_id) DO NOTHING`,
    [auth.user.id, parsed.data.propertyId]
  );

  return NextResponse.json({ saved: true });
}

export async function DELETE(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const propertyId = url.searchParams.get("propertyId");
  if (!propertyId) {
    return NextResponse.json({ error: "propertyId required" }, { status: 400 });
  }

  await query(`DELETE FROM saved_properties WHERE user_id = $1 AND property_id = $2`, [
    auth.user.id,
    propertyId,
  ]);

  return NextResponse.json({ saved: false });
}
