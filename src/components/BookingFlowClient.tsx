"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Lock,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { useApp } from "./AppProvider";
import type { PropertyDetailData } from "./PropertyDetailClient";
import { Badge, Card } from "./ui/Primitives";
import { formatExactINR, formatINR } from "@/types/domain";

interface BookingSuccessPayload {
  bookingId: string;
  bookingReference: string;
  receiptNumber: string;
  amountPaidInr: number;
  unitCode: string;
  validUntil: string;
  gatewayNotice?: string;
}

export function BookingFlowClient({
  property,
  initialUnitId,
  razorpayConfigured,
}: {
  property: PropertyDetailData;
  initialUnitId?: string;
  razorpayConfigured: boolean;
}) {
  const { user } = useApp();
  const availableUnits = property.inventory.filter((u) => u.status === "available");

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    initialUnitId && availableUnits.some((u) => u.id === initialUnitId)
      ? initialUnitId
      : availableUnits[0]?.id || ""
  );
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [dpdpAccepted, setDpdpAccepted] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "card" | "netbanking" | "wallet">("upi");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [initiatedOrder, setInitiatedOrder] = useState<{
    bookingId: string;
    bookingReference: string;
    gateway: "razorpay" | "sandbox_test";
    gatewayOrderId: string;
    totalPayableInr: number;
    lockExpiresAt: string;
    notice: string;
  } | null>(null);

  const [success, setSuccess] = useState<BookingSuccessPayload | null>(null);

  const selectedUnit =
    property.inventory.find((u) => u.id === selectedUnitId) ?? availableUnits[0] ?? null;

  const quote = property.quote;

  async function handleInitiateCheckout() {
    if (!user) {
      window.location.href = `/auth?next=${encodeURIComponent(`/book/${property.id}`)}`;
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/bookings/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          inventoryId: selectedUnit?.id || null,
          agreementAccepted: true,
          dpdpConsentAccepted: true,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not lock inventory unit.");
        return;
      }
      setInitiatedOrder({
        bookingId: data.booking.id,
        bookingReference: data.booking.booking_reference,
        gateway: data.gatewayOrder.gateway,
        gatewayOrderId: data.gatewayOrder.orderId,
        totalPayableInr: data.quote.totalPayableInr,
        lockExpiresAt: data.booking.lock_expires_at,
        notice: data.gatewayOrder.notice,
      });
      setStep(3);
    } catch {
      setError("Network error while locking unit.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyPayment() {
    if (!initiatedOrder) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway: initiatedOrder.gateway,
          gatewayOrderId: initiatedOrder.gatewayOrderId,
          method: paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Payment verification failed.");
        return;
      }

      setSuccess({
        bookingId: data.bookingId,
        bookingReference: data.bookingReference,
        receiptNumber: `RCPT-${data.bookingReference}`,
        amountPaidInr: initiatedOrder.totalPayableInr,
        unitCode: selectedUnit?.unit_code || "PRIMARY",
        validUntil: new Date(
          Date.now() + (quote?.lockDurationMinutes || 4320) * 60_000
        ).toLocaleString("en-IN"),
        gatewayNotice: data.notice,
      });
      setStep(4);
    } catch {
      setError("Network error verifying payment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      {/* Progress Stepper */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            5-Minute Property Reservation
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
            {property.title}
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          {[
            { n: 1, label: "1. Unit & Terms" },
            { n: 2, label: "2. Policy & Consent" },
            { n: 3, label: "3. Payment" },
            { n: 4, label: "4. Confirmed Hold" },
          ].map((s) => (
            <span
              key={s.n}
              className={`rounded-full px-3 py-1.5 ${
                step === s.n
                  ? "bg-[#141413] text-white"
                  : step > s.n
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-stone-200 text-stone-600"
              }`}
            >
              {s.label}
            </span>
          ))}
        </div>
      </div>

      {!user && (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 border-amber-300 bg-amber-50 p-5">
          <div>
            <p className="text-sm font-semibold text-amber-900">Sign in required to lock inventory</p>
            <p className="text-xs text-amber-800">
              Sign in via Email, Mobile OTP, or switch to the Customer Demo account in the top bar.
            </p>
          </div>
          <Link
            href={`/auth?next=${encodeURIComponent(`/book/${property.id}`)}`}
            className="rounded-xl bg-[#141413] px-4 py-2 text-xs font-semibold text-white"
          >
            Sign In / OTP
          </Link>
        </Card>
      )}

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="p-6">
            <h2 className="text-lg font-bold text-[#141413]">Step 1: Check Live Unit Availability</h2>
            <p className="mt-1 text-xs text-stone-500">
              PostgreSQL row-level locking ensures no two buyers can double-book the same unit.
            </p>

            {availableUnits.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-rose-300 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-900">All units are currently locked or reserved</p>
                <Link href="/explore" className="mt-3 inline-block text-xs font-semibold text-blue-600 underline">
                  Browse other available properties
                </Link>
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {property.inventory.map((u) => {
                  const open = u.status === "available";
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={!open}
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`rounded-2xl border p-4 text-left transition cursor-pointer disabled:opacity-50 ${
                        selectedUnitId === u.id
                          ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/20"
                          : "border-stone-200 hover:border-stone-300"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{u.unit_code}</span>
                        <Badge tone={open ? "verified" : "amber"}>{u.status}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        {u.tower_or_block} • Floor {u.floor_number ?? 0} • {u.area_sqft} sq.ft
                      </p>
                      <p className="mt-2 text-base font-bold tabular-nums">{formatINR(u.price_inr)}</p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6">
              <label className="text-xs font-semibold text-stone-600">
                Optional Reservation Notes for Seller / Agent
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred site-visit timing, home loan pre-approval status, etc."
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="button"
              disabled={!selectedUnit}
              onClick={() => setStep(2)}
              className="mt-6 w-full rounded-xl bg-[#141413] py-3.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-50 cursor-pointer"
            >
              Continue to Reservation Terms &amp; Fee Breakdown →
            </button>
          </Card>

          <QuoteSummaryCard property={property} selectedUnit={selectedUnit} quote={quote} />
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="p-6">
            <h2 className="text-lg font-bold text-[#141413]">
              Step 2: Review Refund Policy &amp; Accept Booking Agreement
            </h2>
            <div className="mt-4 space-y-4 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-5 text-xs leading-relaxed text-stone-700">
              <div>
                <p className="font-semibold text-[#141413]">Reservation &amp; Legal Disclosure</p>
                <p className="mt-1">{quote?.termsSummary}</p>
              </div>
              <div>
                <p className="font-semibold text-[#141413]">Cancellation &amp; Refund Terms</p>
                <p className="mt-1">{quote?.cancellationTerms}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <strong>Important:</strong> Payment places a temporary inventory lock and initiates seller/builder verification. A successful payment does not automatically transfer title or permanently allocate the property until seller authorization is verified.
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <label className="flex items-start gap-2.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={agreementAccepted}
                  onChange={(e) => setAgreementAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I have reviewed the{" "}
                  <Link href="/legal/refund-policy" target="_blank" className="text-blue-600 underline">
                    Refund Policy
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/terms" target="_blank" className="text-blue-600 underline">
                    Booking Agreement
                  </Link>{" "}
                  including any disclosed charges.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={dpdpAccepted}
                  onChange={(e) => setDpdpAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to processing my contact &amp; KYC details for this property reservation in accordance with India&apos;s{" "}
                  <Link href="/legal/privacy" target="_blank" className="text-blue-600 underline">
                    DPDP Privacy Policy
                  </Link>
                  .
                </span>
              </label>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={!agreementAccepted || !dpdpAccepted || loading || !user}
                onClick={handleInitiateCheckout}
                className="flex-1 rounded-xl bg-[#141413] py-3.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-50 cursor-pointer"
              >
                {loading ? "Locking Unit & Creating Order..." : "Lock Unit & Proceed to Payment →"}
              </button>
            </div>
          </Card>

          <QuoteSummaryCard property={property} selectedUnit={selectedUnit} quote={quote} />
        </div>
      )}

      {step === 3 && initiatedOrder && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#141413]">
                Step 3: Complete Reservation Payment
              </h2>
              <Badge tone="blue">
                <Clock className="h-3 w-3" /> Hold Ref: {initiatedOrder.bookingReference}
              </Badge>
            </div>

            <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
              <p className="font-semibold">
                {razorpayConfigured
                  ? "Razorpay Indian Payment Gateway Ready"
                  : "Razorpay Keys Not Configured — Beta Sandbox Payment Mode"}
              </p>
              <p className="mt-1">{initiatedOrder.notice}</p>
              <p className="mt-1 font-mono text-[11px]">
                Order ID: {initiatedOrder.gatewayOrderId}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Select Payment Method
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { id: "upi" as const, label: "UPI (GPay / PhonePe)", icon: Smartphone },
                  { id: "card" as const, label: "Credit / Debit Card", icon: CreditCard },
                  { id: "netbanking" as const, label: "Net Banking", icon: ShieldCheck },
                  { id: "wallet" as const, label: "Wallets", icon: Lock },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`flex flex-col items-center gap-2 rounded-2xl border p-3.5 text-center text-xs font-semibold transition cursor-pointer ${
                        paymentMethod === m.id
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-stone-200 text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleVerifyPayment}
              className="mt-6 w-full rounded-xl bg-blue-600 py-4 text-sm font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? "Verifying Server Webhook & Locking Inventory..."
                : razorpayConfigured
                ? `Pay ${formatExactINR(initiatedOrder.totalPayableInr)} via Razorpay`
                : `Verify Beta Sandbox Payment (${formatExactINR(initiatedOrder.totalPayableInr)})`}
            </button>
            <p className="mt-3 text-center text-[11px] text-stone-500">
              Card details are never stored on QuickEstate servers. Verified via HMAC-SHA256 gateway signatures.
            </p>
          </Card>

          <QuoteSummaryCard property={property} selectedUnit={selectedUnit} quote={quote} />
        </div>
      )}

      {step === 4 && success && (
        <Card className="mx-auto max-w-2xl p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Payment Verified • Hold Active
              </p>
              <h2 className="text-2xl font-bold text-[#141413]">
                Reservation Hold Created!
              </h2>
            </div>
          </div>

          {success.gatewayNotice && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              {success.gatewayNotice}
            </div>
          )}

          <div className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-stone-500">Booking Reference</p>
              <p className="font-mono font-bold text-[#141413]">{success.bookingReference}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Payment Receipt</p>
              <p className="font-mono font-semibold text-[#141413]">{success.receiptNumber}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Property &amp; Unit</p>
              <p className="font-semibold text-[#141413]">
                {property.title} ({success.unitCode})
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Amount Paid</p>
              <p className="font-bold text-emerald-700 tabular-nums">
                {formatExactINR(success.amountPaidInr)}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Reservation Hold Validity</p>
              <p className="font-medium text-[#141413]">{success.validUntil}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Seller Confirmation Status</p>
              <p className="font-medium text-amber-700">Pending Seller Authorization</p>
            </div>
          </div>

          {property.agent_name && (
            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-stone-200 p-4">
              <UserCheck className="h-5 w-5 text-blue-600" />
              <div className="text-xs">
                <p className="font-semibold text-[#141413]">Assigned Agent: {property.agent_name}</p>
                <p className="text-stone-500">
                  Contact: {property.agent_phone || "Assigned via Dashboard"} • Notified automatically
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/bookings/${success.bookingId}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#141413] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-600"
            >
              <FileText className="h-4 w-4" /> View Booking &amp; Refund Controls
            </Link>
            <Link
              href={`/properties/${property.slug}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-[#141413] hover:bg-stone-50"
            >
              <Calendar className="h-4 w-4" /> Schedule Site Visit
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}

function QuoteSummaryCard({
  property,
  selectedUnit,
  quote,
}: {
  property: PropertyDetailData;
  selectedUnit: { unit_code: string; price_inr: string | number; area_sqft: number } | null;
  quote: PropertyDetailData["quote"];
}) {
  const unitPrice = Number(selectedUnit?.price_inr || property.price_inr);
  return (
    <Card className="h-fit p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
        Transparent Price Breakdown
      </p>
      <p className="mt-2 text-lg font-bold text-[#141413]">{property.title}</p>
      <p className="text-xs text-stone-500">
        {property.locality_name}, {property.city_name}
        {selectedUnit ? ` • Unit ${selectedUnit.unit_code}` : ""}
      </p>

      <div className="mt-5 space-y-2.5 border-t border-stone-100 pt-4 text-xs">
        <div className="flex justify-between">
          <span className="text-stone-500">Total Property Price</span>
          <span className="font-semibold text-[#141413] tabular-nums">{formatINR(unitPrice)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-stone-500">Reservation Amount</span>
          <span className="font-semibold text-[#141413] tabular-nums">
            {formatExactINR(quote?.reservationAmountInr || 25000)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-stone-500">Taxes / GST</span>
          <span className="font-semibold text-[#141413] tabular-nums">
            {formatExactINR(quote?.taxAmountInr || 0)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-stone-500">Platform Service Fee</span>
          <span className="font-semibold text-[#141413] tabular-nums">
            {formatExactINR(quote?.convenienceFeeInr || 0)}
          </span>
        </div>
        <div className="flex justify-between border-t border-stone-200 pt-2.5 text-sm font-bold">
          <span>Payable Now</span>
          <span className="text-blue-600 tabular-nums">
            {formatExactINR(quote?.totalPayableInr || 25000)}
          </span>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-900">
        <p className="font-semibold">
          Refundable: {formatExactINR(quote?.refundableAmountInr || 25000)} | Non-refundable:{" "}
          {formatExactINR(quote?.nonRefundableAmountInr || 0)}
        </p>
        <p className="mt-0.5">
          Hold Validity: {Math.round((quote?.lockDurationMinutes || 4320) / 60)} hours after payment.
        </p>
      </div>
    </Card>
  );
}
