import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query, queryOne } from "@/lib/db";
import {
  createSessionToken,
  sessionCookieOptions,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import type { UserRole } from "@/types/domain";

const loginSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many login attempts. Try again in a minute." }, { status: 429 });
  }

  try {
    await initQuickEstateDb();
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Email/phone and password are required." }, { status: 400 });
    }

    const rawId = parsed.data.identifier;
    const isEmail = rawId.includes("@");
    const lookup = isEmail
      ? rawId.toLowerCase()
      : rawId.startsWith("+91")
      ? rawId
      : `+91${rawId.replace(/\D/g, "")}`;

    const user = await queryOne<{
      id: string;
      full_name: string;
      email: string | null;
      phone: string | null;
      password_hash: string | null;
      role: UserRole;
      organization_id: string | null;
      is_active: boolean;
      is_demo: boolean;
    }>(
      `SELECT id, full_name, email, phone, password_hash, role, organization_id, is_active, is_demo
       FROM users
       WHERE (email = $1 OR phone = $1) AND deleted_at IS NULL`,
      [lookup]
    );

    if (!user || !user.is_active || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [user.id]);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "user.login",
      resourceType: "user",
      resourceId: user.id,
      ipAddress: ip,
    });

    const token = createSessionToken(user.id, user.role);
    const { password_hash: _pw, ...safeUser } = user;
    const res = NextResponse.json({ user: safeUser, token });
    res.cookies.set({ ...sessionCookieOptions(), value: token });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
