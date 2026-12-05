"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Globe, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Card } from "@/components/ui/Primitives";
import { formatExactINR } from "@/types/domain";

export default function AdminDashboardPage() {
  const { user, loadingUser } = useApp();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [tab, setTab] = useState<"metrics" | "verifications" | "cities" | "policies" | "listings" | "audit">("metrics");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add City form
  const [cityName, setCityName] = useState("");
  const [cityState, setCityState] = useState("");
  const [cityLat, setCityLat] = useState("13.0827");
  const [cityLng, setCityLng] = useState("80.2707");

  // Add Policy form
  const [polName, setPolName] = useState("");
  const [polMode, setPolMode] = useState<"fixed" | "percentage">("percentage");
  const [polFixed, setPolFixed] = useState("25000");
  const [polPctBps, setPolPctBps] = useState("100");
  const [polCancelFee, setPolCancelFee] = useState("0");

  // Campaign form
  const [campTitle, setCampTitle] = useState("");
  const [campDiscount, setCampDiscount] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    } else {
      const json = await res.json();
      setError(json.error || "Admin privileges required");
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user, load]);

  async function verifyEntity(entityType: "agent" | "builder" | "property", entityId: string, decision: "verified" | "rejected") {
    const res = await fetch("/api/admin/verifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType,
        entityId,
        decision,
        reraVerified: entityType === "property" ? decision === "verified" : undefined,
      }),
    });
    if (res.ok) {
      setNotice(`${entityType} marked ${decision}.`);
      load();
    }
  }

  async function addCity(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/cities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "city",
        name: cityName,
        state: cityState,
        latitude: Number(cityLat),
        longitude: Number(cityLng),
      }),
    });
    if (res.ok) {
      setCityName("");
      setCityState("");
      setNotice("New launch city added dynamically!");
      load();
    }
  }

  async function createPolicy(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/policies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: polName,
        feeMode: polMode,
        fixedAmountInr: Number(polFixed),
        percentageBps: Number(polPctBps),
        cancellationFeeInr: Number(polCancelFee),
        termsSummary: "Configurable reservation policy with explicit seller confirmation.",
        cancellationTerms: "Transparent refund terms per accepted booking policy.",
      }),
    });
    if (res.ok) {
      setPolName("");
      setNotice("Booking policy created.");
      load();
    }
  }

  async function toggleFeatured(id: string, isFeatured: boolean) {
    await fetch(`/api/admin/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFeatured: !isFeatured }),
    });
    load();
  }

  async function addCampaign(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: campTitle, discountNote: campDiscount }),
    });
    if (res.ok) {
      setCampTitle("");
      setCampDiscount("");
      setNotice("Promotional campaign launched.");
      load();
    }
  }

  if (loadingUser) return <div className="mx-auto max-w-7xl p-8 text-sm">Loading Admin Panel...</div>;
  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl p-10">
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold">Super Admin Access Required</h1>
          <p className="mt-2 text-sm text-stone-500">
            Switch to the Demo Admin account in the top disclosure bar or sign in as Admin.
          </p>
          <Link href="/auth" className="mt-4 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-xs font-semibold text-white">
            Sign In
          </Link>
        </Card>
      </div>
    );
  }

  const metrics = (data?.metrics || {}) as Record<string, number | string>;
  const integrations = (data?.integrations || {}) as Record<string, { label?: string; active?: boolean }>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            QuickEstate Super-Admin Control Plane
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#141413] sm:text-3xl">
            <ShieldCheck className="h-7 w-7 text-blue-600" /> Platform Operations &amp; Analytics
          </h1>
        </div>
        <a
          href="/api/admin/reports?format=csv"
          className="inline-flex items-center gap-2 rounded-xl bg-[#141413] px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Download className="h-4 w-4" /> Export Financial CSV
        </a>
      </div>

      {notice && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{notice}</div>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">{error}</div>}

      {/* Real Database Metrics */}
      <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Registered Users" value={String(metrics.total_users ?? 0)} />
        <Kpi label="Active Agents" value={String(metrics.active_agents ?? 0)} />
        <Kpi label="Verified Builders" value={String(metrics.verified_builders ?? 0)} />
        <Kpi label="Total Listings" value={String(metrics.total_listings ?? 0)} />
        <Kpi label="Available Units" value={String(metrics.available_inventory ?? 0)} />
        <Kpi label="Active Holds" value={String(metrics.active_reservations ?? 0)} />
        <Kpi label="Completed Deals" value={String(metrics.completed_bookings ?? 0)} />
        <Kpi label="Gross Tx Value" value={formatExactINR(metrics.gross_transaction_value_inr ?? 0)} />
        <Kpi label="Platform Revenue" value={formatExactINR(metrics.platform_revenue_inr ?? 0)} />
        <Kpi label="Total Refunds" value={formatExactINR(metrics.total_refunds_inr ?? 0)} />
        <Kpi label="Conversion Rate" value={`${metrics.conversion_rate_pct ?? 0}%`} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: "metrics" as const, label: "Bookings, Refunds & Integrations" },
          { id: "verifications" as const, label: "Verification Queue" },
          { id: "cities" as const, label: "Cities & Campaigns" },
          { id: "policies" as const, label: "Booking Policies" },
          { id: "listings" as const, label: "Listings & Complaints" },
          { id: "audit" as const, label: "Audit Logs" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              tab === t.id ? "bg-[#141413] text-white" : "border border-stone-200 bg-white text-stone-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "metrics" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold">External Integration Readiness</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {Object.entries(integrations).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between rounded-xl border border-stone-200 p-3">
                    <span className="font-semibold capitalize">{k}</span>
                    <Badge tone={v?.active ? "verified" : "amber"}>{v?.label || "Check Config"}</Badge>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Recent Bookings &amp; Refunds</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {((data?.bookings as Array<Record<string, unknown>>) || []).slice(0, 8).map((b) => (
                  <div key={String(b.id)} className="flex items-center justify-between rounded-xl border border-stone-200 p-3">
                    <div>
                      <Link href={`/bookings/${b.id}`} className="font-mono font-bold text-blue-600">{String(b.booking_reference)}</Link>
                      <p className="text-stone-600">{String(b.property_title)} • {String(b.customer_name)}</p>
                    </div>
                    <Badge tone="blue">{String(b.status)}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "verifications" && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5">
              <h3 className="font-bold">Agents</h3>
              <div className="mt-3 space-y-2.5 text-xs">
                {((data?.agents as Array<Record<string, unknown>>) || []).map((a) => (
                  <div key={String(a.id)} className="rounded-xl border border-stone-200 p-3">
                    <p className="font-semibold">{String(a.full_name)}</p>
                    <p className="text-stone-500">KYC: {String(a.kyc_status)} • {String(a.rera_agent_id || "No RERA")}</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => verifyEntity("agent", String(a.id), "verified")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white cursor-pointer">Approve</button>
                      <button type="button" onClick={() => verifyEntity("agent", String(a.id), "rejected")} className="rounded-lg border border-rose-300 px-2.5 py-1 text-rose-700 cursor-pointer">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold">Builders</h3>
              <div className="mt-3 space-y-2.5 text-xs">
                {((data?.builders as Array<Record<string, unknown>>) || []).map((b) => (
                  <div key={String(b.id)} className="rounded-xl border border-stone-200 p-3">
                    <p className="font-semibold">{String(b.company_name)}</p>
                    <p className="text-stone-500">Status: {String(b.verification_status)}</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => verifyEntity("builder", String(b.id), "verified")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white cursor-pointer">Verify</button>
                      <button type="button" onClick={() => verifyEntity("builder", String(b.id), "rejected")} className="rounded-lg border border-rose-300 px-2.5 py-1 text-rose-700 cursor-pointer">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold">Property Listings</h3>
              <div className="mt-3 space-y-2.5 text-xs">
                {((data?.properties as Array<Record<string, unknown>>) || []).map((p) => (
                  <div key={String(p.id)} className="rounded-xl border border-stone-200 p-3">
                    <p className="font-semibold">{String(p.title)}</p>
                    <p className="text-stone-500">Status: {String(p.verification_status)} • RERA: {p.rera_verified ? "Yes" : "No"}</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => verifyEntity("property", String(p.id), "verified")} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white cursor-pointer">Verify + RERA</button>
                      <button type="button" onClick={() => verifyEntity("property", String(p.id), "rejected")} className="rounded-lg border border-rose-300 px-2.5 py-1 text-rose-700 cursor-pointer">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "cities" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Globe className="h-5 w-5 text-blue-600" /> Add Indian Launch City (Zero Code Changes)
              </h2>
              <form onSubmit={addCity} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" required value={cityName} onChange={(e) => setCityName(e.target.value)} placeholder="City (e.g. Chennai)" className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                  <input type="text" required value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="State (e.g. Tamil Nadu)" className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.0001" required value={cityLat} onChange={(e) => setCityLat(e.target.value)} placeholder="Latitude" className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                  <input type="number" step="0.0001" required value={cityLng} onChange={(e) => setCityLng(e.target.value)} placeholder="Longitude" className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  Activate City
                </button>
              </form>
              <div className="mt-4 flex flex-wrap gap-2">
                {((data?.cities as Array<Record<string, unknown>>) || []).map((c) => (
                  <Badge key={String(c.id)} tone="blue">{String(c.name)}, {String(c.state)}</Badge>
                ))}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Promotional Campaigns</h2>
              <form onSubmit={addCampaign} className="mt-4 space-y-3">
                <input type="text" required value={campTitle} onChange={(e) => setCampTitle(e.target.value)} placeholder="Campaign Title" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <input type="text" value={campDiscount} onChange={(e) => setCampDiscount(e.target.value)} placeholder="Offer / Incentive Note" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">Create Campaign</button>
              </form>
              <div className="mt-4 space-y-2 text-xs">
                {((data?.campaigns as Array<Record<string, unknown>>) || []).map((cp) => (
                  <div key={String(cp.id)} className="rounded-xl border border-stone-200 p-3">
                    <p className="font-semibold">{String(cp.title)}</p>
                    <p className="text-stone-500">{String(cp.discount_note || "")}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "policies" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold">Configure Reservation Fee Policy</h2>
              <form onSubmit={createPolicy} className="mt-4 space-y-3">
                <input type="text" required value={polName} onChange={(e) => setPolName(e.target.value)} placeholder="Policy Name (e.g. 2% Luxury Hold)" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <select value={polMode} onChange={(e) => setPolMode(e.target.value as "fixed" | "percentage")} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm">
                  <option value="fixed">Fixed Reservation Amount</option>
                  <option value="percentage">Percentage-Based (e.g. 1% = 100 bps, 2% = 200 bps)</option>
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" value={polFixed} onChange={(e) => setPolFixed(e.target.value)} placeholder="Fixed ₹" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                  <input type="number" value={polPctBps} onChange={(e) => setPolPctBps(e.target.value)} placeholder="Pct bps (100=1%)" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                  <input type="number" value={polCancelFee} onChange={(e) => setPolCancelFee(e.target.value)} placeholder="Cancel Fee ₹" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                </div>
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">Save Booking Policy</button>
              </form>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Active Policies</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {((data?.policies as Array<Record<string, unknown>>) || []).map((pol) => (
                  <div key={String(pol.id)} className="rounded-xl border border-stone-200 p-3">
                    <p className="font-semibold">{String(pol.name)}</p>
                    <p className="text-stone-500">
                      Mode: {String(pol.fee_mode)} • Fixed: {formatExactINR(String(pol.fixed_amount_inr))} • Pct: {Number(pol.percentage_bps) / 100}%
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "listings" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold">Manage Featured &amp; Reported Listings</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {((data?.properties as Array<Record<string, unknown>>) || []).map((p) => (
                  <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-stone-200 p-3">
                    <div>
                      <p className="font-semibold">{String(p.title)}</p>
                      <p className="text-stone-500">{String(p.city_name)} {p.is_reported ? "• REPORTED" : ""}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFeatured(String(p.id), Boolean(p.is_featured))}
                      className={`rounded-lg px-3 py-1 font-semibold cursor-pointer ${
                        p.is_featured ? "bg-amber-500 text-white" : "border border-stone-200"
                      }`}
                    >
                      {p.is_featured ? "Featured ★" : "Set Featured"}
                    </button>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Customer Complaints</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {((data?.complaints as Array<Record<string, unknown>>) || []).map((c) => (
                  <div key={String(c.id)} className="rounded-xl border border-stone-200 p-3">
                    <div className="flex justify-between">
                      <span className="font-mono font-bold">{String(c.ticket_number)}</span>
                      <Badge tone="amber">{String(c.status)}</Badge>
                    </div>
                    <p className="mt-1 font-semibold">{String(c.subject)}</p>
                    <p className="text-stone-500">{String(c.reporter_name)} — {String(c.description)}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "audit" && (
          <Card className="overflow-x-auto p-6">
            <h2 className="text-lg font-bold">Immutable Security Audit Logs</h2>
            <table className="mt-4 w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2">Time</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {((data?.auditLogs as Array<Record<string, unknown>>) || []).map((al) => (
                  <tr key={String(al.id)}>
                    <td className="py-2 text-stone-500">{new Date(String(al.created_at)).toLocaleString("en-IN")}</td>
                    <td className="py-2">{String(al.actor_name || al.actor_role || "system")}</td>
                    <td className="py-2 font-mono font-semibold text-blue-700">{String(al.action)}</td>
                    <td className="py-2">{String(al.resource_type)} {al.resource_id ? `(${String(al.resource_id).slice(0, 8)})` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-1.5 text-lg font-bold text-[#141413] tabular-nums">{value}</p>
    </Card>
  );
}
