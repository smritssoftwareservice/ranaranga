import {
  isRazorpayConfigured,
  isRazorpayWebhookConfigured,
  isSandboxModeEnabled,
} from "./razorpay";
import { isFcmConfigured, isResendConfigured, isWhatsAppConfigured } from "./notifications";
import { isGoogleMapsConfigured, isGoogleOAuthConfigured } from "./maps";
import { getTransportProviderStatus } from "./transport";

export function getAllIntegrationStatuses() {
  const transport = getTransportProviderStatus();
  return {
    razorpay: {
      active: isRazorpayConfigured(),
      webhookVerifiedConfigured: isRazorpayWebhookConfigured(),
      sandboxModeEnabled: isSandboxModeEnabled(),
      label: isRazorpayConfigured()
        ? "Active (Live Razorpay)"
        : "Not Yet Active (Beta Sandbox Mode Available)",
    },
    googleMaps: {
      active: isGoogleMapsConfigured(),
      label: isGoogleMapsConfigured()
        ? "Active (Google Maps Platform)"
        : "Not Yet Active (Interactive Coordinate Map Fallback)",
    },
    googleOAuth: {
      active: isGoogleOAuthConfigured(),
      label: isGoogleOAuthConfigured() ? "Active" : "Not Yet Active (Credentials Pending)",
    },
    resendEmail: {
      active: isResendConfigured(),
      label: isResendConfigured() ? "Active (Resend)" : "Not Yet Active (Logged in DB)",
    },
    fcmPush: {
      active: isFcmConfigured(),
      label: isFcmConfigured() ? "Active (Firebase)" : "Not Yet Active (Logged in DB)",
    },
    whatsappBusiness: {
      active: isWhatsAppConfigured(),
      label: isWhatsAppConfigured() ? "Active (Meta Cloud API)" : "Not Yet Active (Logged in DB)",
    },
    transportation: transport,
  };
}
