import { NextResponse } from "next/server";
import { isGoogleOAuthConfigured } from "@/lib/integrations/maps";

export async function GET(req: Request) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        error: "Google Sign-In is not yet active (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured).",
        integrationStatus: "not_yet_active",
      },
      { status: 503 }
    );
  }

  const origin = new URL(req.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  return NextResponse.redirect(authUrl.toString());
}
