"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Card } from "@/components/ui/Primitives";
import {
  formatExactINR,
  formatINR,
  LEAD_STATUS_LABELS,
  type LeadStatus,
} from "@/types/domain";

export default function AgentPortalPage() {
  const { user, loadingUser } = useApp();
  const [data, setData] = useState<{
    agent: Record<string, unknown> | null;
    properties: Array<Record<string, unknown>>;
    leads: Array<Record<string, unknown>>;
    appointments: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    commissions: Array<Record<string, unknown>>;
  } | null>(null);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [localities, setLocalities] = useState<Array<{ id: string; city_id: string; name: string }>>([]);
  const [tab, setTab] = useState<"leads" | "bookings" | "appointments" | "properties" | "kyc">("leads");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add property form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("apartment");
  const [constructionStatus, setConstructionStatus] = useState("ready_to_move");
  const [cityId, setCityId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [priceInr, setPriceInr] = useState("15000000");
  const [areaSqft, setAreaSqft] = useState("1650");
  const [bedrooms, setBedrooms] = useState("3");
  const [reraId, setReraId] = useState("");
  const [imageUrl, setImageUrl] = useState("https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80");

  // KYC form
  const [reraAgentId, setReraAgentId] = useState("");
  const [licenseNum, setLicenseNum] = useState("");
  const [docMasked, setDocMasked] = useState("");
  const [docUrl, setDocUrl] = useState("https://example.com/kyc-rera-certificate.pdf");

  const load = useCallback(async () => {
    const [dRes, cRes] = await Promise.all([
      fetch("/api/agent/dashboard", { cache: "no-store" }),
      fetch("/api/cities"),
    ]);
    if (dRes.ok) {
      setData(await dRes.json());
    } else {
      const err = await dRes.json();
      setError(err.error || "Access restricted to Agents");
    }
    if (cRes.ok) {
      const cJson = await cRes.json();
      setCities(cJson.cities || []);
      setLocalities(cJson.localities || []);
      if (cJson.cities?.[0] && !cityId) {
        setCityId(cJson.cities[0].id);
        const firstLoc = (cJson.localities || []).find((l: { city_id: string }) => l.city_id === cJson.cities[0].id);
        if (firstLoc) setLocationId(firstLoc.id);
      }
    }
  }, [cityId]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function updateLeadStatus(id: string, status: LeadStatus) {
    const res = await fetch(`/api/agent/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(`Lead updated to ${LEAD_STATUS_LABELS[status]}`);
      load();
    }
  }

  async function confirmBooking(bookingId: string, approved: boolean) {
    const res = await fetch(`/api/bookings/${bookingId}/seller-confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved }),
    });
    if (res.ok) {
      setNotice(approved ? "Reservation confirmed!" : "Reservation rejected.");
      load();
    }
  }

  async function updateAppt(id: string, status: "confirmed" | "rejected" | "completed") {
    const res = await fetch(`/api/appointments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        assignedRepName: status === "confirmed" ? user?.full_name : undefined,
        assignedRepPhone: status === "confirmed" ? user?.phone || undefined : undefined,
      }),
    });
    if (res.ok) {
      setNotice(`Appointment marked ${status}.`);
      load();
    }
  }

  async function createProperty(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/agent/properties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        category,
        constructionStatus,
        cityId,
        locationId,
        priceInr: Number(priceInr),
        areaSqft: Number(areaSqft),
        bedrooms: Number(bedrooms),
        reraId: reraId || null,
        imageUrl,
        amenities: ["24/7 Security", "Covered Parking"],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not add property");
      return;
    }
    setTitle("");
    setDescription("");
    setNotice("Property created (status: pending admin verification).");
    load();
  }

  async function submitKyc(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/agent/kyc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reraAgentId,
        licenseNumber: licenseNum,
        documentType: "rera_certificate",
        documentNumberMasked: docMasked,
        fileUrl: docUrl,
      }),
    });
    if (res.ok) {
      setNotice("KYC documents submitted for admin verification.");
      load();
    }
  }

  if (loadingUser) return <div className="mx-auto max-w-7xl p-8 text-sm">Loading Agent Portal...</div>;
  if (!user || (user.role !== "agent" && user.role !== "admin")) {
    return (
      <div className="mx-auto max-w-xl p-10">
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold">Agent Portal Access Required</h1>
          <p className="mt-2 text-sm text-stone-500">
            Sign in with an Agent account or use the Demo Agent role in the top bar.
          </p>
          <Link href="/auth" className="mt-4 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-xs font-semibold text-white">
            Sign In
          </Link>
        </Card>
      </div>
    );
  }

  const totalCommission = (data?.commissions || []).reduce(
    (sum, c) => sum + Number(c.agent_payout_inr || 0),
    0
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Real Estate Agent Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#141413] sm:text-3xl">
            {user.full_name}
          </h1>
        </div>
        {data?.agent && (
          <Badge tone={data.agent.kyc_status === "verified" ? "verified" : "amber"}>
            <ShieldCheck className="h-3.5 w-3.5" /> KYC: {String(data.agent.kyc_status)}
          </Badge>
        )}
      </div>

      {/* Analytics Summary */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Active Listings" value={String(data?.properties.length || 0)} />
        <MetricCard label="Pipeline Leads" value={String(data?.leads.length || 0)} />
        <MetricCard label="Site Visits" value={String(data?.appointments.length || 0)} />
        <MetricCard label="Accrued Commissions" value={formatExactINR(totalCommission)} />
      </div>

      {notice && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{notice}</div>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">{error}</div>}

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: "leads" as const, label: "Lead CRM" },
          { id: "bookings" as const, label: "Reservations & Approvals" },
          { id: "appointments" as const, label: "Site Visits" },
          { id: "properties" as const, label: "Add & Manage Listings" },
          { id: "kyc" as const, label: "KYC & Commissions" },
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
        {tab === "leads" && (
          <Card className="overflow-x-auto p-6">
            <h2 className="text-lg font-bold">Customer Enquiries &amp; Lead Pipeline</h2>
            <table className="mt-4 w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2">Lead</th>
                  <th className="py-2">Property</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Update Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(data?.leads || []).map((l) => (
                  <tr key={String(l.id)}>
                    <td className="py-3">
                      <p className="font-semibold text-[#141413]">{String(l.lead_name)}</p>
                      <p className="text-stone-500">{String(l.lead_phone)}</p>
                    </td>
                    <td className="py-3">{String(l.property_title)}</td>
                    <td className="py-3 capitalize">{String(l.source).replace("_", " ")}</td>
                    <td className="py-3">
                      <Badge tone="blue">{LEAD_STATUS_LABELS[l.status as LeadStatus] || String(l.status)}</Badge>
                    </td>
                    <td className="py-3">
                      <select
                        value={String(l.status)}
                        onChange={(e) => updateLeadStatus(String(l.id), e.target.value as LeadStatus)}
                        className="rounded-lg border border-stone-200 px-2 py-1 text-xs"
                      >
                        {Object.entries(LEAD_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === "bookings" && (
          <div className="space-y-3">
            {(data?.bookings || []).map((b) => (
              <Card key={String(b.id)} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-mono text-xs font-semibold text-blue-600">{String(b.booking_reference)}</p>
                  <p className="font-bold">{String(b.property_title)} • Unit {String(b.unit_code || "—")}</p>
                  <p className="text-xs text-stone-500">Customer: {String(b.customer_name)} ({String(b.customer_phone || "")})</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="amber">{String(b.status)}</Badge>
                  {b.status === "reservation_pending_seller_confirmation" && (
                    <>
                      <button
                        type="button"
                        onClick={() => confirmBooking(String(b.id), true)}
                        className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Accept Reservation
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmBooking(String(b.id), false)}
                        className="rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === "appointments" && (
          <div className="space-y-3">
            {(data?.appointments || []).map((a) => (
              <Card key={String(a.id)} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-bold">{String(a.property_title)}</p>
                  <p className="text-xs text-stone-500">
                    {String(a.appointment_date).slice(0, 10)} • {String(a.time_slot)} • Customer: {String(a.customer_name)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="blue">{String(a.status)}</Badge>
                  {a.status === "requested" && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateAppt(String(a.id), "confirmed")}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Confirm &amp; Assign Self
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAppt(String(a.id), "rejected")}
                        className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {a.status === "confirmed" && (
                    <button
                      type="button"
                      onClick={() => updateAppt(String(a.id), "completed")}
                      className="rounded-xl bg-[#141413] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Mark Visited
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === "properties" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Plus className="h-4 w-4 text-blue-600" /> Add Property Listing
              </h2>
              <form onSubmit={createProperty} className="mt-4 space-y-3">
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Property Title" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detailed property description (min 20 chars)" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-xs">
                    <option value="apartment">Apartment</option>
                    <option value="flat">Flat</option>
                    <option value="luxury_villa">Luxury Villa</option>
                    <option value="independent_house">Independent House</option>
                    <option value="plot">Plot</option>
                    <option value="commercial">Commercial</option>
                  </select>
                  <select value={constructionStatus} onChange={(e) => setConstructionStatus(e.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-xs">
                    <option value="ready_to_move">Ready to Move</option>
                    <option value="under_construction">Under Construction</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={cityId}
                    onChange={(e) => {
                      setCityId(e.target.value);
                      const first = localities.find((l) => l.city_id === e.target.value);
                      if (first) setLocationId(first.id);
                    }}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  >
                    {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-xs">
                    {localities.filter((l) => l.city_id === cityId).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" required value={priceInr} onChange={(e) => setPriceInr(e.target.value)} placeholder="Price INR" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                  <input type="number" required value={areaSqft} onChange={(e) => setAreaSqft(e.target.value)} placeholder="Sq.ft" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                  <input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} placeholder="BHK" className="rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                </div>
                <input type="text" value={reraId} onChange={(e) => setReraId(e.target.value)} placeholder="RERA ID (Optional)" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                <input type="url" required value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Image URL" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs" />
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  Publish Listing (Pending Verification)
                </button>
              </form>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-bold">My Listings</h2>
              <div className="mt-4 space-y-3">
                {(data?.properties || []).map((p) => (
                  <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-stone-200 p-3.5 text-xs">
                    <div>
                      <Link href={`/properties/${p.slug}`} className="font-bold text-[#141413] hover:text-blue-600">{String(p.title)}</Link>
                      <p className="text-stone-500">{String(p.locality_name)}, {String(p.city_name)} • {formatINR(String(p.price_inr))}</p>
                    </div>
                    <Badge tone={p.verification_status === "verified" ? "verified" : "amber"}>{String(p.verification_status)}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "kyc" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold">Submit Agent KYC &amp; RERA Credentials</h2>
              <form onSubmit={submitKyc} className="mt-4 space-y-3">
                <input type="text" required value={reraAgentId} onChange={(e) => setReraAgentId(e.target.value)} placeholder="RERA Agent Registration ID" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <input type="text" required value={licenseNum} onChange={(e) => setLicenseNum(e.target.value)} placeholder="Broker License Number" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <input type="text" required value={docMasked} onChange={(e) => setDocMasked(e.target.value)} placeholder="Masked PAN / ID (e.g. XXXXX1234A)" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <input type="url" required value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Document Storage URL" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  Submit for Admin Verification
                </button>
              </form>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold">Commission Ledger</h2>
              <div className="mt-4 space-y-2.5">
                {(data?.commissions || []).length === 0 ? (
                  <p className="text-sm text-stone-500">Commissions accrue when a customer approves a reserved property.</p>
                ) : (
                  (data?.commissions || []).map((c) => (
                    <div key={String(c.id)} className="flex justify-between rounded-xl border border-stone-200 p-3 text-xs">
                      <div>
                        <p className="font-bold">{String(c.booking_reference)}</p>
                        <p className="text-stone-500">{String(c.property_title)}</p>
                      </div>
                      <span className="font-bold text-emerald-700">{formatExactINR(String(c.agent_payout_inr))}</span>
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

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[#141413] tabular-nums">{value}</p>
    </Card>
  );
}
