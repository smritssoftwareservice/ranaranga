import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const cityOrLocalitySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("city"),
    name: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    latitude: z.number(),
    longitude: z.number(),
    heroImageUrl: z.string().trim().url().optional(),
  }),
  z.object({
    kind: z.literal("locality"),
    cityId: z.string().uuid(),
    name: z.string().trim().min(2).max(80),
    pincode: z.string().trim().max(12).optional(),
    latitude: z.number(),
    longitude: z.number(),
    isTrending: z.boolean().default(true),
    avgPricePerSqft: z.number().int().positive().optional(),
    connectivitySummary: z.string().trim().max(240).optional(),
  }),
]);

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const parsed = cityOrLocalitySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid location" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.kind === "city") {
    const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const city = await queryOne(
      `INSERT INTO cities (name, slug, state, latitude, longitude, hero_image_url, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE) RETURNING *`,
      [d.name, slug, d.state, d.latitude, d.longitude, d.heroImageUrl ?? null]
    );
    await writeAuditLog({
      actorUserId: auth.user.id,
      actorRole: "admin",
      action: "admin.city_added",
      resourceType: "city",
      resourceId: String(city!.id),
    });
    return NextResponse.json({ city }, { status: 201 });
  } else {
    const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const locality = await queryOne(
      `INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        d.cityId,
        d.name,
        slug,
        d.pincode ?? null,
        d.latitude,
        d.longitude,
        d.isTrending,
        d.avgPricePerSqft ?? null,
        d.connectivitySummary ?? null,
      ]
    );
    return NextResponse.json({ locality }, { status: 201 });
  }
}
