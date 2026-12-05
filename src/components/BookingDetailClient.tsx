"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  RefreshCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { Badge, Card } from "./ui/Primitives";
import {
  BOOKING_STATUS_LABELS,
  formatExactINR,
  formatINR,
  type BookingStatus,
} from "@/types/domain";

interface BookingBundle {
  booking: Record<string, unknown> & {
    id: string;
    booking_reference: string;
    status: BookingStatus;
    property_id: string;
    property_slug: string;
    property_title: string;
    city_name: string;
    locality_name: string;
    unit_code: string | null;
    property_price_inr: string;
    reservation_amount_inr: string;
    total_payable_inr: string;
    refundable_amount_inr: string;
    reservation_valid_until: string | null;
    agent_name: string | null;
    agent_phone: string | null;
    builder_name: string | null;
    customer_id: string;
    customer_name: string;
    policy_snapshot: {
      cancellationFeeInr?: number;
      cancellationTerms?: string;
    };
  };
  history: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    reason: string | null;
    created_at: string;
  }>;
  payments: Array<{
    id: string;
    gateway: string;
    gateway_payment_id: string | null;
    receipt_number: string | null;
    amount_inr: string;
    method: string | null;
    status: string;
    webhook_verified: boolean;
    created_at: string;
  }>;
  refunds: Array<{
    id: string;
    outcome_type: string;
    reason: string;
    requested_amount_inr: string;
    deduction_amount_inr: string;
    deduction_reason: string | null;
    eligible_refund_inr: string;
    gateway_refund_id: string | null;
    status: string;
    expected_settlement_days: number;
  }>;
}

export function BookingDetailClient({ bookingId }: { bookingId: string }) {
  const { user } = useApp();
  const [data, setData] = useState<BookingBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not load booking");
      } else {
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    load();
  }, [load]);

  async function runCustomerOutcome(outcome: "approve" | "reject" | "cancel") {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/bookings/${bookingId}/outcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          reason: actionReason || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed");
      } else {
        setNotice(
          outcome === "approve"
            ? "Property approved! Your builder/agent is connected to start purchase documentation."
            : `Refund initiated: ₹${json.eligibleRefundInr} (${json.status}).`
        );
        setActionReason("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function runSellerConfirm(approved: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${bookingId}/seller-confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, reason: actionReason || undefined }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Seller confirmation failed");
      else await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-4xl p-8 text-sm text-stone-500">Loading booking details...</div>;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-4xl p-8">
        <Card className="p-8 text-center">
          <p className="font-semibold text-rose-700">{error}</p>
          <Link href="/auth" className="mt-4 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-xs font-semibold text-white">
            Sign In to View Booking
          </Link>
        </Card>
      </div>
    );
  }
  if (!data) return null;

  const { booking, history, payments, refunds } = data;
  const isCustomer = user?.id === booking.customer_id;
  const isSellerOrAdmin = user && ["agent", "builder", "owner", "admin"].includes(user.role);
  const canCustomerDecide =
    isCustomer &&
    [
      "payment_successful",
      "reservation_pending_seller_confirmation",
      "reserved",
      "visit_scheduled",
      "visited",
    ].includes(booking.status);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold text-blue-600">
            {booking.booking_reference}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#141413] sm:text-3xl">
            {booking.property_title}
          </h1>
          <p className="text-sm text-stone-500">
            {booking.locality_name}, {booking.city_name}
            {booking.unit_code ? ` • Unit ${booking.unit_code}` : ""}
          </p>
        </div>
        <Badge tone="blue" className="px-3.5 py-1.5 text-xs font-semibold">
          {BOOKING_STATUS_LABELS[booking.status] || booking.status}
        </Badge>
      </div>

      {notice && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Seller Authorization Verification Panel */}
          {isSellerOrAdmin && booking.status === "reservation_pending_seller_confirmation" && (
            <Card className="border-amber-300 bg-amber-50 p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-amber-950">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                Seller Inventory &amp; Authorization Verification Required
              </h2>
              <p className="mt-1 text-xs text-amber-900">
                Customer payment is verified. Confirm that unit {booking.unit_code} is authorized for reservation.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runSellerConfirm(true)}
                  className="rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Verify &amp; Confirm Reservation
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runSellerConfirm(false)}
                  className="rounded-xl border border-rose-300 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 cursor-pointer"
                >
                  Decline (Trigger Refund)
                </button>
              </div>
            </Card>
          )}

          {/* Customer 3-Outcome Decision Workflow */}
          {canCustomerDecide && (
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">
                Reservation Decision &amp; Refund Workflow
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                After evaluating or visiting the property, choose how you want to proceed. Disclosed cancellation fee: {formatExactINR(booking.policy_snapshot?.cancellationFeeInr || 0)}.
              </p>

              <div className="mt-4">
                <label className="text-xs font-semibold text-stone-600">
                  Reason (required if rejecting property or cancelling)
                </label>
                <textarea
                  rows={2}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Optional for approval; required for rejection or cancellation..."
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runCustomerOutcome("approve")}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" /> A. Approve Property
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runCustomerOutcome("reject")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" /> B. Reject &amp; Refund
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runCustomerOutcome("cancel")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                >
                  <RefreshCcw className="h-4 w-4" /> C. Cancel Booking
                </button>
              </div>
            </Card>
          )}

          {/* Refund Tracking */}
          {refunds.length > 0 && (
            <Card className="p-6">
              <h2 className="text-lg font-bold text-[#141413]">Refund Status &amp; Settlement</h2>
              <div className="mt-4 space-y-3">
                {refunds.map((r) => (
                  <div key={r.id} className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-stone-700">
                        {r.outcome_type.replace(/_/g, " ")}
                      </span>
                      <Badge tone="blue">{r.status}</Badge>
                    </div>
                    <p className="mt-1 text-stone-600">Reason: {r.reason}</p>
                    <p className="mt-2 font-semibold text-[#141413] tabular-nums">
                      Eligible Refund: {formatExactINR(r.eligible_refund_inr)} (Deduction: {formatExactINR(r.deduction_amount_inr)})
                    </p>
                    <p className="mt-0.5 text-stone-500">
                      {r.deduction_reason} • Expected settlement: {r.expected_settlement_days} business days
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Status Timeline */}
          <Card className="p-6">
            <h2 className="text-lg font-bold text-[#141413]">Booking Audit Timeline</h2>
            <ol className="mt-4 space-y-3 border-l-2 border-stone-200 pl-4">
              {history.map((h) => (
                <li key={h.id} className="text-xs">
                  <p className="font-semibold text-[#141413]">
                    {BOOKING_STATUS_LABELS[h.to_status as BookingStatus] || h.to_status}
                  </p>
                  {h.reason && <p className="text-stone-600">{h.reason}</p>}
                  <p className="text-[11px] text-stone-400">
                    {new Date(h.created_at).toLocaleString("en-IN")}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        {/* Receipt & Details Sidebar */}
        <div className="space-y-5">
          <Card className="p-6">
            <h3 className="text-sm font-bold text-[#141413]">Payment &amp; Hold Summary</h3>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-stone-500">Property Price</span>
                <span className="font-semibold tabular-nums">{formatINR(booking.property_price_inr)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Reservation Paid</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatExactINR(booking.total_payable_inr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Hold Valid Until</span>
                <span className="font-medium">
                  {booking.reservation_valid_until
                    ? new Date(booking.reservation_valid_until).toLocaleDateString("en-IN")
                    : "Pending payment"}
                </span>
              </div>
            </div>

            {payments.map((p) => (
              <div key={p.id} className="mt-4 rounded-xl bg-stone-50 p-3 text-[11px] text-stone-600">
                <p className="font-semibold text-[#141413]">
                  Receipt: {p.receipt_number || "Pending"}
                </p>
                <p>Gateway: {p.gateway} • Method: {p.method || "—"}</p>
                <p>Webhook Verified: {p.webhook_verified ? "Yes" : "Pending"}</p>
              </div>
            ))}
          </Card>

          <Card className="p-5">
            <p className="text-xs font-semibold text-stone-500">Assigned Advisor</p>
            <p className="mt-1 text-sm font-bold text-[#141413]">
              {booking.agent_name || booking.builder_name || "QuickEstate Concierge"}
            </p>
            {booking.agent_phone && (
              <p className="text-xs text-stone-600">{booking.agent_phone}</p>
            )}
            <Link
              href={`/properties/${booking.property_slug}`}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 py-2.5 text-xs font-semibold text-[#141413] hover:bg-stone-50"
            >
              <Clock className="h-3.5 w-3.5" /> Schedule Visit / Transport
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
