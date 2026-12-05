import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

const reviewSchema = z.object({
  propertyId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(5).max(1000),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = reviewSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review" }, { status: 400 });
  }

  const visited = await queryOne<{ id: string }>(
    `SELECT id FROM appointments WHERE customer_id = $1 AND property_id = $2 AND status = 'completed' LIMIT 1`,
    [auth.user.id, parsed.data.propertyId]
  );

  const review = await queryOne(
    `INSERT INTO reviews (property_id, user_id, rating, title, comment, is_verified_visit)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [
      parsed.data.propertyId,
      auth.user.id,
      parsed.data.rating,
      parsed.data.title ?? null,
      parsed.data.comment,
      Boolean(visited),
    ]
  );

  await query(
    `UPDATE properties
     SET rating = (SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0) FROM reviews WHERE property_id = $1 AND deleted_at IS NULL),
         review_count = (SELECT COUNT(*)::int FROM reviews WHERE property_id = $1 AND deleted_at IS NULL)
     WHERE id = $1`,
    [parsed.data.propertyId]
  );

  return NextResponse.json({ review }, { status: 201 });
}
