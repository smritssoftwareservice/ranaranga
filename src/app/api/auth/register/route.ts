import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { queryOne, withTransaction } from "@/lib/db";
import {
  createSessionToken,
  hashPassword,
  sessionCookieOptions,
  verifyCsrfOrigin,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
  password: z.string().min(8).max(128),
  role: z.enum(["customer", "agent", "builder", "owner"]).default("customer"),
  companyName: z.string().trim().max(150).optional(),
  dpdpConsentAccepted: z.literal(true, {
    message: "Privacy consent under applicable Indian data protection law is required.",
  }),
  marketingOptIn: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many registration attempts. Please retry shortly." }, { status: 429 });
  }

  try {
    await initQuickEstateDb();
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { fullName, email, phone, password, role, companyName, marketingOptIn } = parsed.data;
    const normalizedEmail = email ? email.toLowerCase() : null;
    const normalizedPhone = phone
      ? phone.startsWith("+91")
        ? phone
        : `+91${phone}`
      : null;

    if (!normalizedEmail && !normalizedPhone) {
      return NextResponse.json(
        { error: "Provide at least an email address or a mobile number." },
        { status: 400 }
      );
    }

    if (normalizedEmail) {
      const existing = await queryOne("SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL", [
        normalizedEmail,
      ]);
      if (existing) {
        return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
      }
    }
    if (normalizedPhone) {
      const existing = await queryOne("SELECT id FROM users WHERE phone = $1 AND deleted_at IS NULL", [
        normalizedPhone,
      ]);
      if (existing) {
        return NextResponse.json({ error: "Mobile number is already registered." }, { status: 409 });
      }
    }

    const pwHash = hashPassword(password);
    const createdUser = await withTransaction(async (tx) => {
      const u = await tx.queryOne<{
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        role: "customer" | "agent" | "builder" | "owner";
      }>(
        `INSERT INTO users (
           full_name, email, phone, password_hash, role,
           dpdp_consent_accepted, dpdp_consent_at, marketing_opt_in
         ) VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), $6)
         RETURNING id, full_name, email, phone, role`,
        [fullName, normalizedEmail, normalizedPhone, pwHash, role, marketingOptIn]
      );

      if (role === "customer") {
        await tx.query(`INSERT INTO customer_profiles (user_id) VALUES ($1)`, [u!.id]);
      } else if (role === "agent") {
        await tx.query(`INSERT INTO agents (user_id, kyc_status) VALUES ($1, 'pending')`, [u!.id]);
      } else if (role === "builder") {
        const cname = companyName || `${fullName} Developments`;
        const slug = `${cname.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
        await tx.query(
          `INSERT INTO builders (user_id, company_name, slug, verification_status) VALUES ($1, $2, $3, 'pending')`,
          [u!.id, cname, slug]
        );
      } else if (role === "owner") {
        await tx.query(`INSERT INTO property_owners (user_id) VALUES ($1)`, [u!.id]);
      }

      await writeAuditLog(
        {
          actorUserId: u!.id,
          actorRole: role,
          action: "user.registered",
          resourceType: "user",
          resourceId: u!.id,
          ipAddress: ip,
        },
        tx
      );
      return u!;
    });

    await dispatchNotification({
      userId: createdUser.id,
      eventType: "registration_welcome",
      title: "Welcome to QuickEstate",
      body: `Your ${createdUser.role} account is ready. Explore verified homes and 5-minute reservations.`,
      actionUrl: "/explore",
      channels: ["in_app", "email"],
    });

    const token = createSessionToken(createdUser.id, createdUser.role);
    const res = NextResponse.json(
      { user: createdUser, token },
      { status: 201 }
    );
    res.cookies.set({ ...sessionCookieOptions(), value: token });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 }
    );
  }
}
