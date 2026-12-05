import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne, withTransaction } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const createPropSchema = z.object({
  title: z.string().trim().min(5).max(160),
  subtitle: z.string().trim().max(240).optional(),
  description: z.string().trim().min(20).max(3000),
  category: z.enum(["apartment", "flat", "luxury_villa", "independent_house", "plot", "commercial"]),
  constructionStatus: z.enum(["ready_to_move", "under_construction"]),
  possessionDate: z.string().optional().nullable(),
  cityId: z.string().uuid(),
  locationId: z.string().uuid(),
  priceInr: z.number().int().positive(),
  bedrooms: z.number().int().min(0).max(20).default(2),
  bathrooms: z.number().int().min(0).max(20).default(2),
  areaSqft: z.number().int().positive(),
  furnishing: z.enum(["unfurnished", "semi_furnished", "fully_furnished"]).default("unfurnished"),
  parkingSlots: z.number().int().min(0).max(20).default(1),
  reraId: z.string().trim().max(80).optional().nullable(),
  imageUrl: z.string().trim().url(),
  videoUrl: z.string().trim().url().optional().or(z.literal("")),
  unitCode: z.string().trim().min(1).max(30).default("UNIT-101"),
  amenities: z.array(z.string().trim().min(2)).optional().default([]),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["agent", "builder", "owner", "admin"]);
  if ("error" in auth) return auth.error;

  const parsed = createPropSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid property data" }, { status: 400 });
  }

  const d = parsed.data;
  const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;

  const created = await withTransaction(async (tx) => {
    const loc = await tx.queryOne<{ latitude: number; longitude: number }>(
      `SELECT latitude, longitude FROM locations WHERE id = $1`,
      [d.locationId]
    );
    if (!loc) throw new Error("Selected locality not found");

    const agent = await tx.queryOne<{ id: string }>(`SELECT id FROM agents WHERE user_id = $1`, [auth.user.id]);
    const builder = await tx.queryOne<{ id: string }>(`SELECT id FROM builders WHERE user_id = $1`, [auth.user.id]);
    const owner = await tx.queryOne<{ id: string }>(`SELECT id FROM property_owners WHERE user_id = $1`, [auth.user.id]);

    // Never mark newly created property as verified automatically; requires admin verification
    const prop = await tx.queryOne<{ id: string; slug: string }>(
      `INSERT INTO properties (
         slug, title, subtitle, description, category, construction_status, possession_date,
         city_id, location_id, builder_id, agent_id, owner_id,
         price_inr, price_per_sqft_inr, bedrooms, bathrooms, area_sqft,
         furnishing, parking_slots, rera_id, rera_verified, verification_status,
         availability_status, approx_latitude, approx_longitude
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,
         $8,$9,$10,$11,$12,
         $13,$14,$15,$16,$17,
         $18,$19,$20,FALSE,'pending',
         'available',$21,$22
       ) RETURNING id, slug`,
      [
        slug,
        d.title,
        d.subtitle ?? null,
        d.description,
        d.category,
        d.constructionStatus,
        d.possessionDate || null,
        d.cityId,
        d.locationId,
        builder?.id ?? null,
        agent?.id ?? null,
        owner?.id ?? null,
        d.priceInr,
        Math.round(d.priceInr / d.areaSqft),
        d.bedrooms,
        d.bathrooms,
        d.areaSqft,
        d.furnishing,
        d.parkingSlots,
        d.reraId || null,
        loc.latitude,
        loc.longitude,
      ]
    );

    await tx.query(
      `INSERT INTO property_images (property_id, url, caption, sort_order, is_primary)
       VALUES ($1, $2, $3, 0, TRUE)`,
      [prop!.id, d.imageUrl, d.title]
    );

    if (d.videoUrl) {
      await tx.query(
        `INSERT INTO property_videos (property_id, url, thumbnail_url, title, video_type)
         VALUES ($1, $2, $3, 'Walkthrough Video', 'walkthrough')`,
        [prop!.id, d.videoUrl, d.imageUrl]
      );
    }

    for (const am of d.amenities) {
      await tx.query(
        `INSERT INTO property_amenities (property_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [prop!.id, am]
      );
    }

    await tx.query(
      `INSERT INTO property_inventory (property_id, unit_code, unit_type, area_sqft, price_inr, status)
       VALUES ($1, $2, $3, $4, $5, 'available')`,
      [prop!.id, d.unitCode, `${d.bedrooms} BHK`, d.areaSqft, d.priceInr]
    );

    await writeAuditLog(
      {
        actorUserId: auth.user.id,
        actorRole: auth.user.role,
        action: "property.created",
        resourceType: "property",
        resourceId: prop!.id,
      },
      tx
    );

    return prop!;
  });

  return NextResponse.json({ property: created }, { status: 201 });
}
