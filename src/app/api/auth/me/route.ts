import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query, queryOne } from "@/lib/db";
import { getSessionUser, requireAuth, SESSION_COOKIE_NAME, verifyCsrfOrigin } from "@/lib/auth";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  const profile = await queryOne(
    `SELECT preferred_city, min_budget, max_budget, kyc_status, notification_preferences
     FROM customer_profiles WHERE user_id = $1`,
    [user.id]
  );
  return NextResponse.json({ user, profile });
}

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  preferredCity: z.string().trim().max(80).optional(),
  minBudget: z.number().int().nonnegative().optional(),
  maxBudget: z.number().int().nonnegative().optional(),
  notificationPreferences: z
    .object({
      email: z.boolean(),
      push: z.boolean(),
      whatsapp: z.boolean(),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile update" }, { status: 400 });
  }

  if (parsed.data.fullName) {
    await query(`UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2`, [
      parsed.data.fullName,
      auth.user.id,
    ]);
  }

  await query(
    `INSERT INTO customer_profiles (user_id, preferred_city, min_budget, max_budget, notification_preferences)
     VALUES ($1, $2, $3, $4, COALESCE($5::jsonb, '{"email":true,"push":true,"whatsapp":false}'::jsonb))
     ON CONFLICT (user_id) DO UPDATE SET
       preferred_city = COALESCE(EXCLUDED.preferred_city, customer_profiles.preferred_city),
       min_budget = COALESCE(EXCLUDED.min_budget, customer_profiles.min_budget),
       max_budget = COALESCE(EXCLUDED.max_budget, customer_profiles.max_budget),
       notification_preferences = COALESCE($5::jsonb, customer_profiles.notification_preferences),
       updated_at = NOW()`,
    [
      auth.user.id,
      parsed.data.preferredCity ?? null,
      parsed.data.minBudget ?? null,
      parsed.data.maxBudget ?? null,
      parsed.data.notificationPreferences ? JSON.stringify(parsed.data.notificationPreferences) : null,
    ]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ name: SESSION_COOKIE_NAME, value: "", path: "/", maxAge: 0 });
  return res;
}
