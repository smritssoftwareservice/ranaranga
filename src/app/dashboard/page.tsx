"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  Bookmark,
  Calendar,
  Car,
  CreditCard,
  GitCompareArrows,
  LifeBuoy,
  RefreshCcw,
  UserCheck,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Card } from "@/components/ui/Primitives";
import { BOOKING_STATUS_LABELS, formatExactINR, formatINR, type BookingStatus } from "@/types/domain";

function CustomerDashboardInner() {
  const sp = useSearchParams();
  const { user, loadingUser, refreshUser, toggleSave, compareIds } = useApp();
  const [tab, setTab] = useState(sp.get("tab") || "bookings");

  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [saved, setSaved] = useState<Array<Record<string, unknown>>>([]);
  const [appointments, setAppointments] = useState<Array<Record<string, unknown>>>([]);
  const [transportReqs, setTransportReqs] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [complaints, setComplaints] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  // Profile form
  const [fullName, setFullName] = useState("");
  const [prefCity, setPrefCity] = useState("Bengaluru");
  const [prefs, setPrefs] = useState({ email: true, push: true, whatsapp: false });

  // Support ticket form
  const [ticketCat, setTicketCat] = useState("booking_refund");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");

  // Cab request form
  const [cabPropId, setCabPropId] = useState("");
  const [cabPickup, setCabPickup] = useState("");
  const [cabTime, setCabTime] = useState(() => new Date(Date.now() + 86400_000).toISOString().slice(0, 16));
  const [cabProvider, setCabProvider] = useState<"manual_dispatch" | "uber_partner" | "rapido_partner">("manual_dispatch");

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [meRes, bRes, sRes, aRes, tRes, nRes, cRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/bookings"),
        fetch("/api/saved"),
        fetch("/api/appointments"),
        fetch("/api/transportation"),
        fetch("/api/notifications"),
        fetch("/api/complaints"),
      ]);
      const [meJson, bJson, sJson, aJson, tJson, nJson, cJson] = await Promise.all([
        meRes.json(),
        bRes.json(),
        sRes.json(),
        aRes.json(),
        tRes.json(),
        nRes.json(),
        cRes.json(),
      ]);
      setFullName(meJson.user?.full_name || "");
      if (meJson.profile) {
        setPrefCity(meJson.profile.preferred_city || "Bengaluru");
        if (meJson.profile.notification_preferences) {
          setPrefs(meJson.profile.notification_preferences);
        }
      }
      setBookings(bJson.bookings || []);
      setSaved(sJson.saved || []);
      setAppointments(aJson.appointments || []);
      setTransportReqs(tJson.requests || []);
      setNotifications(nJson.notifications || []);
      setComplaints(cJson.complaints || []);
      if (!cabPropId && (sJson.saved?.[0]?.id || bJson.bookings?.[0]?.property_id)) {
        setCabPropId(sJson.saved?.[0]?.id || bJson.bookings?.[0]?.property_id);
      }
    } finally {
      setLoading(false);
    }
  }, [user, cabPropId]);

  useEffect(() => {
    if (user) loadAll();
    else setLoading(false);
  }, [user, loadAll]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        preferredCity: prefCity,
        notificationPreferences: prefs,
      }),
    });
    if (res.ok) {
      setMsg("Profile & notification preferences updated.");
      await refreshUser();
    }
  }

  async function updateAppointment(id: string, status: "cancelled" | "rescheduled") {
    const res = await fetch(`/api/appointments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMsg(`Appointment marked ${status}.`);
      await loadAll();
    }
  }

  async function submitCabRequest(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/transportation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: cabPropId,
        provider: cabProvider,
        pickupAddress: cabPickup,
        preferredPickupTime: new Date(cabTime).toISOString(),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCabPickup("");
      setMsg(`Transportation request logged (${data.request?.provider_status}).`);
      await loadAll();
    } else {
      setMsg(data.error || "Could not submit transport request.");
    }
  }

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: ticketCat,
        subject: ticketSubject,
        description: ticketDesc,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setTicketSubject("");
      setTicketDesc("");
      setMsg(`Support ticket created: ${data.complaint?.ticket_number}`);
      await loadAll();
    }
  }

  if (loadingUser || loading) {
    return <div className="mx-auto max-w-7xl p-8 text-sm text-stone-500">Loading customer dashboard...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl p-10">
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold">Sign in to access your Customer Dashboard</h1>
          <p className="mt-2 text-sm text-stone-500">
            Track reservations, refunds, site visits, saved homes, and support tickets.
          </p>
          <Link href="/auth?next=/dashboard" className="mt-5 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white">
            Sign In / OTP
          </Link>
        </Card>
      </div>
    );
  }

  const activeBookings = bookings.filter(
    (b) => !["refunded", "expired", "completed"].includes(String(b.status))
  );
  const historyBookings = bookings.filter((b) =>
    ["refunded", "expired", "completed", "accepted"].includes(String(b.status))
  );
  const paidBookings = bookings.filter((b) => b.payment_status === "captured");
  const refundBookings = bookings.filter((b) => b.refund_status);

  const tabs = [
    { id: "bookings", label: `Active Bookings (${activeBookings.length})`, icon: CreditCard },
    { id: "history", label: `History (${historyBookings.length})`, icon: RefreshCcw },
    { id: "saved", label: `Saved (${saved.length})`, icon: Bookmark },
    { id: "appointments", label: `Visits & Cabs (${appointments.length})`, icon: Calendar },
    { id: "payments", label: `Payments & Refunds (${paidBookings.length})`, icon: CreditCard },
    { id: "notifications", label: `Alerts (${notifications.filter((n) => !n.is_read).length})`, icon: Bell },
    { id: "support", label: "Support", icon: LifeBuoy },
    { id: "profile", label: "Profile", icon: UserCheck },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#141413] sm:text-3xl">
            Welcome, {user.full_name}
          </h1>
          <p className="text-sm text-stone-500">
            Customer Hub • Compare ({compareIds.length}/4){" "}
            <Link href="/compare" className="text-blue-600 underline">
              Open Compare View
            </Link>
          </p>
        </div>
        <Link
          href="/explore"
          className="inline-flex items-center gap-2 rounded-xl bg-[#141413] px-4 py-2.5 text-xs font-semibold text-white"
        >
          <GitCompareArrows className="h-4 w-4" /> Discover Properties
        </Link>
      </div>

      {msg && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}

      <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === t.id
                  ? "bg-[#141413] text-white"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {(tab === "bookings" || tab === "history") && (
          <div className="space-y-4">
            {(tab === "bookings" ? activeBookings : historyBookings).length === 0 ? (
              <Card className="p-8 text-center text-sm text-stone-500">
                No bookings in this view yet.{" "}
                <Link href="/explore" className="text-blue-600 underline">
                  Reserve a property in 5 minutes
                </Link>
              </Card>
            ) : (
              (tab === "bookings" ? activeBookings : historyBookings).map((b) => (
                <Card key={String(b.id)} className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-blue-600">
                      {String(b.booking_reference)}
                    </p>
                    <h3 className="text-base font-bold text-[#141413]">{String(b.property_title)}</h3>
                    <p className="text-xs text-stone-500">
                      {String(b.locality_name)}, {String(b.city_name)} • Unit {String(b.unit_code || "—")} • Paid {formatExactINR(String(b.total_payable_inr))}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone="blue">
                      {BOOKING_STATUS_LABELS[b.status as BookingStatus] || String(b.status)}
                    </Badge>
                    <Link
                      href={`/bookings/${b.id}`}
                      className="rounded-xl bg-[#141413] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Manage / Refund Controls
                    </Link>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === "saved" && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {saved.length === 0 ? (
              <Card className="col-span-full p-8 text-center text-sm text-stone-500">
                No saved properties yet.
              </Card>
            ) : (
              saved.map((p) => (
                <Card key={String(p.id)} className="overflow-hidden">
                  {Boolean(p.primary_image) && (
                    <img src={String(p.primary_image)} alt={String(p.title)} className="h-44 w-full object-cover" />
                  )}
                  <div className="p-4">
                    <h3 className="font-bold text-[#141413]">{String(p.title)}</h3>
                    <p className="text-xs text-stone-500">{String(p.locality_name)}, {String(p.city_name)}</p>
                    <p className="mt-2 font-bold tabular-nums">{formatINR(String(p.price_inr))}</p>
                    <div className="mt-3 flex gap-2">
                      <Link href={`/book/${p.id}`} className="flex-1 rounded-xl bg-[#141413] py-2 text-center text-xs font-semibold text-white">
                        Book Now
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleSave(String(p.id)).then(loadAll)}
                        className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-rose-600 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === "appointments" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Site-Visit Calendar</h2>
              <div className="mt-4 space-y-3">
                {appointments.length === 0 ? (
                  <p className="text-sm text-stone-500">No upcoming site visits.</p>
                ) : (
                  appointments.map((a) => (
                    <div key={String(a.id)} className="rounded-xl border border-stone-200 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#141413]">{String(a.property_title)}</span>
                        <Badge tone="blue">{String(a.status)}</Badge>
                      </div>
                      <p className="mt-1 text-stone-600">
                        {String(a.appointment_date).slice(0, 10)} • {String(a.time_period)} ({String(a.time_slot)})
                      </p>
                      {Boolean(a.assigned_rep_name) && (
                        <p className="mt-1 text-emerald-700">
                          Site Rep: {String(a.assigned_rep_name)} ({String(a.assigned_rep_phone || "")})
                        </p>
                      )}
                      {["requested", "confirmed"].includes(String(a.status)) && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => updateAppointment(String(a.id), "cancelled")}
                            className="rounded-lg border border-rose-200 px-3 py-1 text-rose-700 cursor-pointer"
                          >
                            Cancel Visit
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#141413]">
                <Car className="h-5 w-5 text-blue-600" /> Site-Visit Transportation Request
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Uber &amp; Rapido partner APIs are integration-ready (not yet active without partner keys). Requests route to our verified manual transport coordinator without fabricated cab telemetry.
              </p>
              <form onSubmit={submitCabRequest} className="mt-4 space-y-3">
                <select
                  required
                  value={cabPropId}
                  onChange={(e) => setCabPropId(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
                >
                  <option value="">Select Property Destination</option>
                  {saved.concat(bookings.map((b) => ({ id: b.property_id, title: b.property_title }))).map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={cabPickup}
                  onChange={(e) => setCabPickup(e.target.value)}
                  placeholder="Enter pickup address / metro station"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="datetime-local"
                    required
                    value={cabTime}
                    onChange={(e) => setCabTime(e.target.value)}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <select
                    value={cabProvider}
                    onChange={(e) => setCabProvider(e.target.value as typeof cabProvider)}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  >
                    <option value="manual_dispatch">QuickEstate Coordinator Desk</option>
                    <option value="uber_partner">Uber Partner (If Active)</option>
                    <option value="rapido_partner">Rapido Partner (If Active)</option>
                  </select>
                </div>
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-xs font-semibold text-white cursor-pointer">
                  Request Site-Visit Cab
                </button>
              </form>

              {transportReqs.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                  {transportReqs.map((tr) => (
                    <div key={String(tr.id)} className="rounded-xl bg-stone-50 p-3 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{String(tr.destination_label)}</span>
                        <Badge tone="amber">{String(tr.provider_status)}</Badge>
                      </div>
                      <p className="text-stone-500">Pickup: {String(tr.pickup_address)}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === "payments" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Payment History</h2>
              <div className="mt-4 space-y-3">
                {paidBookings.length === 0 ? (
                  <p className="text-sm text-stone-500">No payments recorded yet.</p>
                ) : (
                  paidBookings.map((b) => (
                    <div key={String(b.id)} className="flex items-center justify-between rounded-xl border border-stone-200 p-4 text-xs">
                      <div>
                        <p className="font-mono font-bold">{String(b.receipt_number || b.booking_reference)}</p>
                        <p className="text-stone-600">{String(b.property_title)} • {String(b.gateway)}</p>
                      </div>
                      <span className="font-bold text-emerald-700 tabular-nums">
                        {formatExactINR(String(b.total_payable_inr))}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Refund Tracking</h2>
              <div className="mt-4 space-y-3">
                {refundBookings.length === 0 ? (
                  <p className="text-sm text-stone-500">No refunds requested.</p>
                ) : (
                  refundBookings.map((b) => (
                    <div key={String(b.id)} className="rounded-xl border border-stone-200 p-4 text-xs">
                      <div className="flex justify-between">
                        <span className="font-bold">{String(b.booking_reference)}</span>
                        <Badge tone="blue">{String(b.refund_status)}</Badge>
                      </div>
                      <p className="mt-1 font-semibold tabular-nums">
                        Eligible Refund: {formatExactINR(String(b.eligible_refund_inr))} (Est. {String(b.expected_settlement_days || 5)} days)
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "notifications" && (
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#141413]">Notifications &amp; Delivery Logs</h2>
              <button
                type="button"
                onClick={() =>
                  fetch("/api/notifications", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ markAll: true }),
                  }).then(loadAll)
                }
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-sm text-stone-500">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={String(n.id)} className="rounded-xl border border-stone-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#141413]">{String(n.title)}</span>
                      <Badge tone="neutral">{String(n.channel)} • {String(n.delivery_status)}</Badge>
                    </div>
                    <p className="mt-1 text-stone-600">{String(n.body)}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}

        {tab === "support" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Customer Support &amp; Grievance Desk</h2>
              <form onSubmit={submitTicket} className="mt-4 space-y-3">
                <select
                  value={ticketCat}
                  onChange={(e) => setTicketCat(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                >
                  <option value="booking_refund">Booking &amp; Refund</option>
                  <option value="listing_accuracy">Listing Accuracy</option>
                  <option value="agent_conduct">Agent Conduct</option>
                  <option value="payment_issue">Payment Issue</option>
                  <option value="privacy_dpdp">DPDP Privacy Request</option>
                </select>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  placeholder="Describe your request..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-xl bg-[#141413] py-2.5 text-sm font-semibold text-white cursor-pointer">
                  Submit Support Ticket
                </button>
              </form>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Your Support Tickets</h2>
              <div className="mt-4 space-y-3">
                {complaints.length === 0 ? (
                  <p className="text-sm text-stone-500">No open tickets.</p>
                ) : (
                  complaints.map((c) => (
                    <div key={String(c.id)} className="rounded-xl border border-stone-200 p-3.5 text-xs">
                      <div className="flex justify-between">
                        <span className="font-mono font-bold">{String(c.ticket_number)}</span>
                        <Badge tone="amber">{String(c.status)}</Badge>
                      </div>
                      <p className="mt-1 font-semibold">{String(c.subject)}</p>
                      <p className="text-stone-600">{String(c.description)}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        )}

        {tab === "profile" && (
          <Card className="max-w-lg p-6">
            <h2 className="text-lg font-bold text-[#141413]">Profile &amp; Notification Preferences</h2>
            <form onSubmit={saveProfile} className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-stone-600">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600">Preferred City</label>
                <select
                  value={prefCity}
                  onChange={(e) => setPrefCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                >
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Pune">Pune</option>
                  <option value="Mumbai">Mumbai</option>
                </select>
              </div>
              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.email} onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })} />
                  Email Notifications (Resend)
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.push} onChange={(e) => setPrefs({ ...prefs, push: e.target.checked })} />
                  Mobile Push Notifications (FCM)
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.whatsapp} onChange={(e) => setPrefs({ ...prefs, whatsapp: e.target.checked })} />
                  WhatsApp Updates (WhatsApp Business API)
                </label>
              </div>
              <button type="submit" className="rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer">
                Save Settings
              </button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function CustomerDashboardPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-8 text-sm text-stone-500">Loading dashboard...</div>}>
      <CustomerDashboardInner />
    </Suspense>
  );
}
