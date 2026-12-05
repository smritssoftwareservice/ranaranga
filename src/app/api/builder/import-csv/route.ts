import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne, withTransaction } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const csvBodySchema = z.object({
  csv: z.string().min(20).max(200_000),
});

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["builder", "owner", "admin"]);
  if ("error" in auth) return auth.error;

  const parsed = csvBodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "CSV text is required." }, { status: 400 });
  }

  const lines = parsed.data.csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return NextResponse.json({ error: "CSV must include header row and at least 1 property row." }, { status: 400 });
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const required = ["title", "city", "locality", "category", "construction_status", "price_inr", "area_sqft"];
  for (const col of required) {
    if (!headers.includes(col)) {
      return NextResponse.json({ error: `Missing required CSV column: ${col}` }, { status: 400 });
    }
  }

  const builder = await queryOne<{ id: string }>(`SELECT id FROM builders WHERE user_id = $1`, [auth.user.id]);
  const owner = await queryOne<{ id: string }>(`SELECT id FROM property_owners WHERE user_id = $1`, [auth.user.id]);

  const imported: Array<{ id: string; title: string }> = [];
  const errors: Array<{ row: number; error: string }> = [];

  await withTransaction(async (tx) => {
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] ?? "";
      });

      const price = Number(row.price_inr);
      const area = Number(row.area_sqft);
      if (!row.title || !Number.isFinite(price) || price <= 0 || !Number.isFinite(area) || area <= 0) {
        errors.push({ row: i + 1, error: "Invalid title, price_inr, or area_sqft" });
        continue;
      }

      const loc = await tx.queryOne<{
        city_id: string;
        location_id: string;
        latitude: number;
        longitude: number;
      }>(
        `SELECT c.id AS city_id, l.id AS location_id, l.latitude, l.longitude
         FROM locations l
         JOIN cities c ON c.id = l.city_id
         WHERE LOWER(c.name) = LOWER($1) AND LOWER(l.name) = LOWER($2)
         LIMIT 1`,
        [row.city, row.locality]
      );

      if (!loc) {
        errors.push({ row: i + 1, error: `Unknown city/locality pair: ${row.city} / ${row.locality}` });
        continue;
      }

      const slug = `${row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}-${i}`;
      const prop = await tx.queryOne<{ id: string; title: string }>(
        `INSERT INTO properties (
           slug, title, description, category, construction_status,
           city_id, location_id, builder_id, owner_id,
           price_inr, price_per_sqft_inr, bedrooms, bathrooms, area_sqft,
           rera_id, rera_verified, verification_status, availability_status,
           approx_latitude, approx_longitude
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9,
           $10, $11, $12, $13, $14,
           $15, FALSE, 'pending', 'available',
           $16, $17
         ) RETURNING id, title`,
        [
          slug,
          row.title,
          row.description || `${row.title} in ${row.locality}, ${row.city}.`,
          row.category,
          row.construction_status,
          loc.city_id,
          loc.location_id,
          builder?.id ?? null,
          owner?.id ?? null,
          price,
          Math.round(price / area),
          Number(row.bedrooms || 2),
          Number(row.bathrooms || 2),
          area,
          row.rera_id || null,
          loc.latitude,
          loc.longitude,
        ]
      );

      const imageUrl =
        row.image_url ||
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80";
      await tx.query(
        `INSERT INTO property_images (property_id, url, caption, is_primary) VALUES ($1, $2, $3, TRUE)`,
        [prop!.id, imageUrl, row.title]
      );

      await tx.query(
        `INSERT INTO property_inventory (property_id, unit_code, unit_type, area_sqft, price_inr, status)
         VALUES ($1, $2, $3, $4, $5, 'available')`,
        [prop!.id, row.unit_code || `U-${i}01`, `${row.bedrooms || 2} BHK`, area, price]
      );

      imported.push(prop!);
    }

    await writeAuditLog(
      {
        actorUserId: auth.user.id,
        actorRole: auth.user.role,
        action: "builder.bulk_csv_import",
        resourceType: "property",
        afterState: { importedCount: imported.length, errorCount: errors.length },
      },
      tx
    );
  });

  return NextResponse.json({
    ok: true,
    importedCount: imported.length,
    imported,
    errors,
  });
}
