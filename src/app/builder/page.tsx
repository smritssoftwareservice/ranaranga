"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Card } from "@/components/ui/Primitives";
import { formatExactINR, formatINR } from "@/types/domain";

const SAMPLE_CSV = `title,city,locality,category,construction_status,price_inr,area_sqft,bedrooms,bathrooms,rera_id,unit_code
Emerald Terrace 3BHK (CSV Demo),Bengaluru,Whitefield,apartment,ready_to_move,16800000,1740,3,3,PRM/KA/RERA/DEMO/CSV1,ET-402
Neopolis Horizon Suite (CSV Demo),Hyderabad,Kokapet,apartment,under_construction,19500000,2050,3,3,P024000DEMO_CSV2,NH-1201`;

export default function BuilderPortalPage() {
  const { user, loadingUser } = useApp();
  const [data, setData] = useState<{
    builder: Record<string, unknown> | null;
    owner: Record<string, unknown> | null;
    properties: Array<Record<string, unknown>>;
    inventory: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    leads: Array<Record<string, unknown>>;
    commissions: Array<Record<string, unknown>>;
    agents: Array<{ id: string; full_name: string; kyc_status: string }>;
  } | null>(null);
  const [tab, setTab] = useState<"inventory" | "approvals" | "csv" | "analytics">("inventory");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/builder/dashboard", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    } else {
      const json = await res.json();
      setError(json.error || "Access restricted to Builders & Owners");
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function updateUnit(unitId: string, payload: { status?: string; priceInr?: number; assignAgentId?: string }) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/builder/inventory/${unitId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Unit update blocked");
      return;
    }
    setNotice("Inventory unit updated safely.");
    load();
  }

  async function confirmReservation(bookingId: string, approved: boolean) {
    const res = await fetch(`/api/bookings/${bookingId}/seller-confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved }),
    });
    if (res.ok) {
      setNotice(approved ? "Reservation verified & confirmed!" : "Reservation declined.");
      load();
    }
  }

  async function handleCsvUpload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await fetch("/api/builder/import-csv", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv: csvText }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "CSV import failed");
      return;
    }
    setNotice(`Imported ${json.importedCount} properties (${json.errors?.length || 0} row warnings).`);
    load();
  }

  if (loadingUser) return <div className="mx-auto max-w-7xl p-8 text-sm">Loading Builder Portal...</div>;
  if (!user || !["builder", "owner", "admin"].includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl p-10">
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold">Builder &amp; Property Owner Portal</h1>
          <p className="mt-2 text-sm text-stone-500">
            Sign in as a Builder or Property Owner (or switch via Demo Role bar above).
          </p>
          <Link href="/auth" className="mt-4 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-xs font-semibold text-white">
            Sign In
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Builder &amp; Property Owner Console
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#141413] sm:text-3xl">
            <Building2 className="h-7 w-7 text-amber-600" />
            {String(data?.builder?.company_name || user.full_name)}
          </h1>
        </div>
        <Badge tone="verified">
          <ShieldCheck className="h-3.5 w-3.5" />
          Verification: {String(data?.builder?.verification_status || data?.owner?.ownership_proof_status || "verified")}
        </Badge>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Projects / Listings" value={String(data?.properties.length || 0)} />
        <StatCard label="Total Units Tracked" value={String(data?.inventory.length || 0)} />
        <StatCard label="Reservation Requests" value={String(data?.bookings.length || 0)} />
        <StatCard label="Active Leads" value={String(data?.leads.length || 0)} />
      </div>

      {notice && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{notice}</div>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">{error}</div>}

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: "inventory" as const, label: "Unit Inventory & Pricing" },
          { id: "approvals" as const, label: "Reservation Approvals" },
          { id: "csv" as const, label: "Bulk CSV Upload" },
          { id: "analytics" as const, label: "Commissions & Reports" },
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
        {tab === "inventory" && (
          <Card className="overflow-x-auto p-6">
            <h2 className="text-lg font-bold">Unit-Level Availability &amp; Pricing Control</h2>
            <p className="mt-1 text-xs text-stone-500">
              RBAC-protected: only the verified project owner/builder or admin can modify pricing or unit availability.
            </p>
            <table className="mt-4 w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2">Property</th>
                  <th className="py-2">Unit Code</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Current Price</th>
                  <th className="py-2">Update Price (₹)</th>
                  <th className="py-2">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(data?.inventory || []).map((u) => {
                  const uid = String(u.id);
                  return (
                    <tr key={uid}>
                      <td className="py-3 font-medium">{String(u.property_title)}</td>
                      <td className="py-3 font-mono font-semibold">{String(u.unit_code)}</td>
                      <td className="py-3">
                        <Badge tone={u.status === "available" ? "verified" : "amber"}>{String(u.status)}</Badge>
                      </td>
                      <td className="py-3 font-semibold tabular-nums">{formatINR(String(u.price_inr))}</td>
                      <td className="py-3">
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            value={priceEdits[uid] ?? String(u.price_inr)}
                            onChange={(e) => setPriceEdits({ ...priceEdits, [uid]: e.target.value })}
                            className="w-28 rounded-lg border border-stone-200 px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => updateUnit(uid, { priceInr: Number(priceEdits[uid] ?? u.price_inr) })}
                            className="rounded-lg bg-[#141413] px-2.5 py-1 text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateUnit(uid, { status: u.status === "blocked" ? "available" : "blocked" })}
                            className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium cursor-pointer"
                          >
                            {u.status === "blocked" ? "Unblock" : "Block Unit"}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateUnit(uid, { status: "sold" })}
                            className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium cursor-pointer"
                          >
                            Mark Sold
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

        {tab === "approvals" && (
          <div className="space-y-3">
            {(data?.bookings || []).length === 0 ? (
              <Card className="p-8 text-center text-sm text-stone-500">No reservation approvals yet.</Card>
            ) : (
              (data?.bookings || []).map((b) => (
                <Card key={String(b.id)} className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-blue-600">{String(b.booking_reference)}</p>
                    <p className="font-bold">{String(b.property_title)} • Unit {String(b.unit_code || "—")}</p>
                    <p className="text-xs text-stone-500">Buyer: {String(b.customer_name)} • Paid {formatExactINR(String(b.total_payable_inr))}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{String(b.status)}</Badge>
                    {b.status === "reservation_pending_seller_confirmation" && (
                      <>
                        <button
                          type="button"
                          onClick={() => confirmReservation(String(b.id), true)}
                          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          Authorize Reservation
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmReservation(String(b.id), false)}
                          className="rounded-xl border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === "csv" && (
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <FileSpreadsheet className="h-5 w-5 text-blue-600" /> Bulk Property Upload via CSV
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Required columns: <code>title,city,locality,category,construction_status,price_inr,area_sqft</code>. Optional: <code>bedrooms,bathrooms,rera_id,unit_code</code>.
            </p>
            <form onSubmit={handleCsvUpload} className="mt-4 space-y-3">
              <textarea
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-xl border border-stone-200 p-3 font-mono text-xs"
              />
              <button type="submit" className="rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer">
                Import CSV Properties
              </button>
            </form>
          </Card>
        )}

        {tab === "analytics" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold">Project Agent Assignments</h2>
              <div className="mt-4 space-y-3">
                {(data?.properties || []).map((p) => (
                  <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-stone-200 p-3 text-xs">
                    <div>
                      <p className="font-semibold">{String(p.title)}</p>
                      <p className="text-stone-500">Agent: {String(p.assigned_agent_name || "Unassigned")}</p>
                    </div>
                    <Badge tone="neutral">{String(p.city_name)}</Badge>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Commission Statements</h2>
              <div className="mt-4 space-y-2.5">
                {(data?.commissions || []).length === 0 ? (
                  <p className="text-sm text-stone-500">No commission statements yet.</p>
                ) : (
                  (data?.commissions || []).map((c) => (
                    <div key={String(c.id)} className="flex justify-between rounded-xl border border-stone-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold">{String(c.booking_reference)} • {String(c.agent_name || "Agent")}</p>
                        <p className="text-stone-500">{String(c.property_title)}</p>
                      </div>
                      <span className="font-bold tabular-nums">{formatExactINR(String(c.gross_commission_inr))}</span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[#141413] tabular-nums">{value}</p>
    </Card>
  );
}
