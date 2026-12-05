import { query, queryOne } from "@/lib/db";

export type NotificationChannel = "in_app" | "email" | "push" | "whatsapp";

export interface DispatchNotificationInput {
  userId: string;
  eventType: string;
  title: string;
  body: string;
  actionUrl?: string;
  channels?: NotificationChannel[];
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isFcmConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim()
  );
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
}

async function sendResendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { status: "logged_unconfigured" as const, id: null, response: { note: "RESEND_API_KEY not set" } };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL?.trim() || "QuickEstate <noreply@quickestate.in>",
      to: [to],
      subject,
      html,
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { status: "failed" as const, id: null, response: payload };
  }
  return { status: "sent" as const, id: (payload as { id?: string }).id ?? null, response: payload };
}

async function sendWhatsAppMessage(phone: string, text: string) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneId) {
    return {
      status: "logged_unconfigured" as const,
      id: null,
      response: { note: "WhatsApp Business API credentials not configured" },
    };
  }
  const normalizedPhone = phone.replace(/[^\d]/g, "");
  const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: normalizedPhone.startsWith("91") ? normalizedPhone : `91${normalizedPhone}`,
      type: "text",
      text: { body: text },
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { status: "failed" as const, id: null, response: payload };
  }
  return { status: "sent" as const, id: null, response: payload };
}

export async function dispatchNotification(input: DispatchNotificationInput): Promise<void> {
  const channels = input.channels ?? ["in_app", "email"];
  const user = await queryOne<{
    id: string;
    email: string | null;
    phone: string | null;
    full_name: string;
    prefs: { email?: boolean; push?: boolean; whatsapp?: boolean } | null;
  }>(
    `SELECT u.id, u.email, u.phone, u.full_name, cp.notification_preferences AS prefs
     FROM users u
     LEFT JOIN customer_profiles cp ON cp.user_id = u.id
     WHERE u.id = $1`,
    [input.userId]
  );
  if (!user) return;

  const prefs = user.prefs ?? { email: true, push: true, whatsapp: false };

  for (const channel of channels) {
    let deliveryStatus: "sent" | "logged_unconfigured" | "failed" | "skipped_preference" = "sent";
    let providerMessageId: string | null = null;
    let providerResponse: unknown = {};

    if (channel === "in_app") {
      deliveryStatus = "sent";
    } else if (channel === "email") {
      if (prefs.email === false || !user.email) {
        deliveryStatus = "skipped_preference";
      } else {
        const res = await sendResendEmail(
          user.email,
          input.title,
          `<div style="font-family:sans-serif;max-width:560px"><h2>${input.title}</h2><p>${input.body}</p></div>`
        );
        deliveryStatus = res.status;
        providerMessageId = res.id;
        providerResponse = res.response;
      }
    } else if (channel === "push") {
      if (prefs.push === false) {
        deliveryStatus = "skipped_preference";
      } else if (!isFcmConfigured()) {
        deliveryStatus = "logged_unconfigured";
        providerResponse = { note: "FCM credentials not configured" };
      } else {
        deliveryStatus = "logged_unconfigured";
        providerResponse = { note: "FCM ready; device token registration required from mobile client" };
      }
    } else if (channel === "whatsapp") {
      if (prefs.whatsapp === false || !user.phone) {
        deliveryStatus = "skipped_preference";
      } else {
        const res = await sendWhatsAppMessage(user.phone, `${input.title}: ${input.body}`);
        deliveryStatus = res.status;
        providerMessageId = res.id;
        providerResponse = res.response;
      }
    }

    await query(
      `INSERT INTO notifications (
         user_id, event_type, channel, title, body, action_url,
         delivery_status, provider_message_id, provider_response
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        input.userId,
        input.eventType,
        channel,
        input.title,
        input.body,
        input.actionUrl ?? null,
        deliveryStatus,
        providerMessageId,
        JSON.stringify(providerResponse),
      ]
    );
  }
}
