import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query, queryOne, withTransaction } from "@/lib/db";
import {
  createSessionToken,
  hashOtpCode,
  sessionCookieOptions,
  verifyCsrfOrigin,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import type { UserRole } from "@/types/domain";

const verifyOtpSchema = z.object({
  target: z.string().trim().min(5),
  code: z.string().trim().length(6),
  fullName: z.string().trim().min(2).max(120).optional(),
  dpdpConsentAccepted: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    await initQuickEstateDb();
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "6-digit OTP code and target are required." }, { status: 400 });
    }

    const rawTarget = parsed.data.target;
    const isEmail = rawTarget.includes("@");
    const target = isEmail
      ? rawTarget.toLowerCase()
      : rawTarget.startsWith("+91")
      ? rawTarget
      : `+91${rawTarget.replace(/\D/g, "")}`;

    const challenge = await queryOne<{
      id: string;
      code_hash: string;
      attempts: number;
      expires_at: string;
      consumed_at: string | null;
    }>(
      `SELECT id, code_hash, attempts, expires_at, consumed_at
       FROM otp_challenges
       WHERE target = $1 AND consumed_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [target]
    );

    if (!challenge) {
      return NextResponse.json({ error: "OTP expired or not found. Please request a new code." }, { status: 400 });
    }

    if (challenge.attempts >= 5) {
      return NextResponse.json({ error: "Maximum OTP verification attempts exceeded." }, { status: 429 });
    }

    const suppliedHash = hashOtpCode(parsed.data.code);
    if (suppliedHash !== challenge.code_hash) {
      await query(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1`, [challenge.id]);
      return NextResponse.json({ error: "Invalid OTP code." }, { status: 401 });
    }

    const user = await withTransaction(async (tx) => {
      await tx.query(`UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1`, [challenge.id]);

      let existing = await tx.queryOne<{
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        role: UserRole;
        organization_id: string | null;
        is_demo: boolean;
      }>(
        `SELECT id, full_name, email, phone, role, organization_id, is_demo
         FROM users WHERE (email = $1 OR phone = $1) AND deleted_at IS NULL`,
        [target]
      );

      if (!existing) {
        if (!parsed.data.dpdpConsentAccepted) {
          throw new Error("DPDP privacy consent is required to create an account.");
        }
        const displayName = parsed.data.fullName || (isEmail ? target.split("@")[0] : `Member ${target.slice(-4)}`);
        existing = await tx.queryOne(
          `INSERT INTO users (
             full_name, email, phone, role, email_verified, phone_verified,
             dpdp_consent_accepted, dpdp_consent_at
           ) VALUES ($1, $2, $3, 'customer', $4, $5, TRUE, NOW())
           RETURNING id, full_name, email, phone, role, organization_id, is_demo`,
          [displayName, isEmail ? target : null, isEmail ? null : target, isEmail, !isEmail]
        );
        await tx.query(`INSERT INTO customer_profiles (user_id) VALUES ($1)`, [existing!.id]);
      } else {
        await tx.query(
          `UPDATE users SET
             email_verified = CASE WHEN $2 THEN TRUE ELSE email_verified END,
             phone_verified = CASE WHEN NOT $2 THEN TRUE ELSE phone_verified END,
             last_login_at = NOW()
           WHERE id = $1`,
          [existing.id, isEmail]
        );
      }

      await writeAuditLog(
        {
          actorUserId: existing!.id,
          actorRole: existing!.role,
          action: "user.otp_verified_login",
          resourceType: "user",
          resourceId: existing!.id,
        },
        tx
      );
      return existing!;
    });

    const token = createSessionToken(user.id, user.role);
    const res = NextResponse.json({ user, token });
    res.cookies.set({ ...sessionCookieOptions(), value: token });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "OTP verification failed" },
      { status: 500 }
    );
  }
}
