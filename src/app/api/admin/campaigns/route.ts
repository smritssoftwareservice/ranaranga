import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";

const campaignSchema = z.object({
  title: z.string().trim().min(4).max(160),
  cityId: z.string().uuid().optional().nullable(),
  description: z.string().trim().max(500).optional(),
  discountNote: z.string().trim().max(200).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const parsed = campaignSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid campaign" }, { status: 400 });
  }

  const slug = `${parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
  const campaign = await queryOne(
    `INSERT INTO promotional_campaigns (title, slug, city_id, description, discount_note, is_active, created_by)
     VALUES ($1,$2,$3,$4,$5,TRUE,$6) RETURNING *`,
    [
      parsed.data.title,
      slug,
      parsed.data.cityId ?? null,
      parsed.data.description ?? null,
      parsed.data.discountNote ?? null,
      auth.user.id,
    ]
  );

  return NextResponse.json({ campaign }, { status: 201 });
}
