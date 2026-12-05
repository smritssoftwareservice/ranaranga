"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound, Mail, Phone, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Card } from "@/components/ui/Primitives";

function AuthPageInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { refreshUser, switchDemoRole } = useApp();

  const initialTab = sp.get("tab") === "register" ? "register" : "login";
  const nextUrl = sp.get("next") || "/";

  const [mode, setMode] = useState<"login" | "register" | "otp">(initialTab);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"customer" | "agent" | "builder" | "owner">("customer");
  const [companyName, setCompanyName] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(false);

  // OTP state
  const [otpTarget, setOtpTarget] = useState("");
  const [otpChannel, setOtpChannel] = useState<"sms" | "email">("sms");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [sandboxOtpNote, setSandboxOtpNote] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      await refreshUser();
      router.push(nextUrl);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          password,
          role,
          companyName: role === "builder" ? companyName : undefined,
          dpdpConsentAccepted: dpdpConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      await refreshUser();
      router.push(role === "agent" ? "/agent" : role === "builder" || role === "owner" ? "/builder" : nextUrl);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: otpTarget, channel: otpChannel }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send OTP");
        return;
      }
      setOtpSent(true);
      if (data.sandboxOtp) {
        setSandboxOtpNote(
          `${data.notice} Beta Sandbox Test Code: ${data.sandboxOtp}`
        );
      } else {
        setSandboxOtpNote(data.notice);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: otpTarget, code: otpCode, dpdpConsentAccepted: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "OTP verification failed");
        return;
      }
      await refreshUser();
      router.push(nextUrl);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    const res = await fetch("/api/auth/google", { redirect: "manual" });
    if (res.status === 503) {
      const json = await res.json();
      setError(json.error);
      return;
    }
    window.location.href = "/api/auth/google";
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Card className="p-7 shadow-lg">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600">
          <ShieldCheck className="h-4 w-4" /> Secure QuickEstate Account
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[#141413]">
          {mode === "login"
            ? "Sign in to QuickEstate"
            : mode === "register"
            ? "Create Your Account"
            : "OTP Mobile / Email Sign-In"}
        </h1>

        <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 p-1 text-xs font-semibold">
          {[
            { id: "login" as const, label: "Password" },
            { id: "otp" as const, label: "Mobile / Email OTP" },
            { id: "register" as const, label: "Register" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id);
                setError(null);
              }}
              className={`rounded-lg py-2 transition cursor-pointer ${
                mode === t.id ? "bg-white text-[#141413] shadow-2xs" : "text-stone-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-stone-600">Email or Mobile Number</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="aarav.sharma@demo.quickestate.in or +919800000002"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-600">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Demo password: QuickEstate@2026"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#141413] py-3 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
            >
              {busy ? "Signing in..." : "Sign In"}
            </button>
          </form>
        )}

        {mode === "otp" && (
          <div className="mt-5 space-y-4">
            {!otpSent ? (
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpChannel("sms")}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold cursor-pointer ${
                      otpChannel === "sms" ? "border-blue-600 bg-blue-50 text-blue-700" : "border-stone-200"
                    }`}
                  >
                    <Phone className="mr-1 inline h-3.5 w-3.5" /> Mobile SMS
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpChannel("email")}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold cursor-pointer ${
                      otpChannel === "email" ? "border-blue-600 bg-blue-50 text-blue-700" : "border-stone-200"
                    }`}
                  >
                    <Mail className="mr-1 inline h-3.5 w-3.5" /> Email OTP
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={otpTarget}
                  onChange={(e) => setOtpTarget(e.target.value)}
                  placeholder={otpChannel === "sms" ? "+9198XXXXXXXX" : "you@example.com"}
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#141413] py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  Request 6-Digit OTP
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                {sandboxOtpNote && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {sandboxOtpNote}
                  </div>
                )}
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  Verify &amp; Continue
                </button>
              </form>
            )}
          </div>
        )}

        {mode === "register" && (
          <form onSubmit={handleRegister} className="mt-5 space-y-3">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm font-medium"
            >
              <option value="customer">Homebuyer / Customer</option>
              <option value="agent">Real Estate Agent / Broker</option>
              <option value="builder">Builder / Developer Company</option>
              <option value="owner">Property Owner</option>
            </select>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
            />
            {role === "builder" && (
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Builder Company Name"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Indian Mobile (+9198XXXXXXXX)"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
            />
            <label className="flex items-start gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={dpdpConsent}
                onChange={(e) => setDpdpConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I consent to data processing under QuickEstate&apos;s{" "}
                <Link href="/legal/privacy" className="text-blue-600 underline">
                  Privacy Policy (DPDP Compliance)
                </Link>
                .
              </span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#141413] py-3 text-sm font-semibold text-white cursor-pointer"
            >
              Create Account
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-stone-200 pt-5">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-blue-600" /> Continue with Google Sign-In
          </button>

          <div className="mt-4 rounded-xl bg-stone-50 p-3 text-xs">
            <p className="font-semibold text-stone-700">Beta Demo Accounts (No Real Credentials Required):</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(["customer", "agent", "builder", "owner", "admin"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={async () => {
                    await switchDemoRole(r);
                    router.push(r === "customer" ? "/dashboard" : `/${r === "owner" ? "builder" : r}`);
                  }}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold capitalize hover:bg-stone-100 cursor-pointer"
                >
                  Demo {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg p-12 text-sm text-stone-500">Loading authentication...</div>}>
      <AuthPageInner />
    </Suspense>
  );
}
