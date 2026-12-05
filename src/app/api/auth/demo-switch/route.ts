import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { queryOne } from "@/lib/db";
import { createSessionToken, sessionCookieOptions } from "@/lib/auth";
import { isSandboxModeEnabled } from "@/lib/integrations/razorpay";
import type { UserRole } from "@/types/domain";

const demoSwitchSchema = z.object({
  role: z.enum(["customer", "agent", "builder", "owner", "admin"]),
});

export async function POST(req: Request) {
  if (!isSandboxModeEnabled()) {
    return NextResponse.json(
      { error: "Demo account switcher is disabled outside sandbox mode." },
      { status: 403 }
    );
  }
  await initQuickEstateDb();
  const body = await req.json();
  const parsed = demoSwitchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid demo role" }, { status: 400 });
  }

  const user = await queryOne<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    role: UserRole;
    organization_id: string | null;
    is_demo: boolean;
  }>(
    `SELECT id, full_name, email, phone, role, organization_id, is_demo
     FROM users WHERE role = $1 AND is_demo = TRUE AND is_active = TRUE
     ORDER BY created_at ASC LIMIT 1`,
    [parsed.data.role]
  );

  if (!user) {
    return NextResponse.json({ error: "Demo account not found for role." }, { status: 404 });
  }

  const token = createSessionToken(user.id, user.role);
  const res = NextResponse.json({ user, token, demoAccount: true });
  res.cookies.set({ ...sessionCookieOptions(), value: token });
  return res;
}
