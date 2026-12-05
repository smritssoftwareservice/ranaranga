import crypto from "node:crypto";
import type { DbClient } from "./db";
import { withTransaction } from "./db";
import { writeAuditLog } from "./audit";
import {
  createPaymentOrder,
  initiateRazorpayRefund,
  type RazorpayOrderResult,
} from "./integrations/razorpay";
import { dispatchNotification } from "./integrations/notifications";
import type { BookingStatus } from "@/types/domain";

export interface BookingPolicyRow {
  id: string;
  name: string;
  scope: string;
  fee_mode: "fixed" | "percentage";
  fixed_amount_inr: string | number;
  percentage_bps: number;
  min_amount_inr: string | number;
  max_amount_inr: string | number;
  gst_rate_pct: string | number;
  platform_convenience_fee_inr: string | number;
  refundable_pct: string | number;
  cancellation_fee_inr: string | number;
  lock_duration_minutes: number;
  checkout_hold_minutes: number;
  terms_summary: string;
  cancellation_terms: string;
}

export interface ReservationQuote {
  policyId: string;
  policyName: string;
  feeMode: "fixed" | "percentage";
  propertyPriceInr: number;
  reservationAmountInr: number;
  taxAmountInr: number;
  convenienceFeeInr: number;
  totalPayableInr: number;
  refundableAmountInr: number;
  nonRefundableAmountInr: number;
  cancellationFeeInr: number;
  lockDurationMinutes: number;
  checkoutHoldMinutes: number;
  termsSummary: string;
  cancellationTerms: string;
}

export function calculateReservationQuote(
  propertyPriceInr: number,
  bookingAmountOverrideInr: number | null | undefined,
  policy: BookingPolicyRow
): ReservationQuote {
  let baseAmount: number;
  if (bookingAmountOverrideInr && Number(bookingAmountOverrideInr) > 0) {
    baseAmount = Number(bookingAmountOverrideInr);
  } else if (policy.fee_mode === "percentage") {
    const raw = Math.round((propertyPriceInr * Number(policy.percentage_bps)) / 10000);
    const min = Number(policy.min_amount_inr);
    const max = Number(policy.max_amount_inr);
    baseAmount = Math.min(Math.max(raw, min), max);
  } else {
    baseAmount = Number(policy.fixed_amount_inr);
  }

  const convenienceFeeInr = Number(policy.platform_convenience_fee_inr || 0);
  const gstRate = Number(policy.gst_rate_pct || 0);
  const taxAmountInr = Math.round(((baseAmount + convenienceFeeInr) * gstRate) / 100);
  const totalPayableInr = baseAmount + convenienceFeeInr + taxAmountInr;

  const refundablePct = Number(policy.refundable_pct ?? 100);
  const refundableAmountInr = Math.round((baseAmount * refundablePct) / 100);
  const nonRefundableAmountInr = Math.max(0, totalPayableInr - refundableAmountInr);

  return {
    policyId: policy.id,
    policyName: policy.name,
    feeMode: policy.fee_mode,
    propertyPriceInr,
    reservationAmountInr: baseAmount,
    taxAmountInr,
    convenienceFeeInr,
    totalPayableInr,
    refundableAmountInr,
    nonRefundableAmountInr,
    cancellationFeeInr: Number(policy.cancellation_fee_inr || 0),
    lockDurationMinutes: Number(policy.lock_duration_minutes || 4320),
    checkoutHoldMinutes: Number(policy.checkout_hold_minutes || 15),
    termsSummary: policy.terms_summary,
    cancellationTerms: policy.cancellation_terms,
  };
}

export async function releaseExpiredLocks(tx: DbClient): Promise<void> {
  // 1. Mark payment_initiated bookings whose checkout hold expired as 'expired'
  const expiredBookings = await tx.query<{ id: string; inventory_id: string | null }>(
    `UPDATE bookings
     SET status = 'expired', updated_at = NOW()
     WHERE status = 'payment_initiated'
       AND lock_expires_at IS NOT NULL
       AND lock_expires_at < NOW()
       AND deleted_at IS NULL
     RETURNING id, inventory_id`
  );

  for (const b of expiredBookings.rows) {
    await tx.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, reason)
       VALUES ($1, 'payment_initiated', 'expired', 'Checkout reservation lock expired before payment verification')`,
      [b.id]
    );
  }

  // 2. Release expired inventory locks
  await tx.query(
    `UPDATE property_inventory
     SET status = 'available', locked_until = NULL, locked_by_booking_id = NULL, version = version + 1, updated_at = NOW()
     WHERE status = 'locked' AND locked_until IS NOT NULL AND locked_until < NOW()`
  );
}

function generateBookingReference(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `QE-${year}-${suffix}`;
}

export interface InitiateBookingInput {
  customerId: string;
  propertyId: string;
  inventoryId?: string | null;
  agreementAccepted: boolean;
  dpdpConsentAccepted: boolean;
  notes?: string;
  ipAddress?: string | null;
}

export interface InitiateBookingResult {
  booking: Record<string, unknown>;
  payment: Record<string, unknown>;
  quote: ReservationQuote;
  gatewayOrder: RazorpayOrderResult;
}

export async function initiateBookingWithLock(
  input: InitiateBookingInput
): Promise<InitiateBookingResult> {
  if (!input.agreementAccepted || !input.dpdpConsentAccepted) {
    throw new Error("Booking agreement and DPDP privacy consent must be accepted before payment.");
  }

  const result = await withTransaction(async (tx) => {
    await releaseExpiredLocks(tx);

    const property = await tx.queryOne<{
      id: string;
      title: string;
      price_inr: string;
      booking_amount_override_inr: string | null;
      availability_status: string;
      agent_id: string | null;
      builder_id: string | null;
      owner_id: string | null;
      booking_policy_id: string | null;
      is_demo: boolean;
    }>(
      `SELECT id, title, price_inr, booking_amount_override_inr, availability_status,
              agent_id, builder_id, owner_id, booking_policy_id, is_demo
       FROM properties
       WHERE id = $1 AND deleted_at IS NULL`,
      [input.propertyId]
    );

    if (!property) {
      throw new Error("Property not found.");
    }
    if (property.availability_status === "sold_out" || property.availability_status === "inactive") {
      throw new Error("Property is currently unavailable for reservation.");
    }

    // Lock the requested inventory unit (or first available unit) using FOR UPDATE
    let inventoryUnit: {
      id: string;
      unit_code: string;
      price_inr: string;
      status: string;
      locked_until: string | null;
    } | null = null;

    if (input.inventoryId) {
      inventoryUnit = await tx.queryOne(
        `SELECT id, unit_code, price_inr, status, locked_until
         FROM property_inventory
         WHERE id = $1 AND property_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [input.inventoryId, input.propertyId]
      );
    } else {
      inventoryUnit = await tx.queryOne(
        `SELECT id, unit_code, price_inr, status, locked_until
         FROM property_inventory
         WHERE property_id = $1 AND status = 'available' AND deleted_at IS NULL
         ORDER BY created_at ASC
         LIMIT 1
         FOR UPDATE`,
        [input.propertyId]
      );
    }

    if (!inventoryUnit) {
      throw new Error("No available inventory unit found for this property.");
    }
    if (inventoryUnit.status !== "available") {
      throw new Error(
        `Unit ${inventoryUnit.unit_code} is currently ${inventoryUnit.status}. Please select another unit.`
      );
    }

    // Fetch booking policy
    const policy =
      (property.booking_policy_id
        ? await tx.queryOne<BookingPolicyRow>(
            `SELECT * FROM booking_policies WHERE id = $1`,
            [property.booking_policy_id]
          )
        : null) ??
      (await tx.queryOne<BookingPolicyRow>(
        `SELECT * FROM booking_policies WHERE is_active = TRUE ORDER BY created_at ASC LIMIT 1`
      ));

    if (!policy) {
      throw new Error("No active booking policy configured.");
    }

    const unitPrice = Number(inventoryUnit.price_inr || property.price_inr);
    const quote = calculateReservationQuote(
      unitPrice,
      property.booking_amount_override_inr ? Number(property.booking_amount_override_inr) : null,
      policy
    );
    const bookingRef = generateBookingReference();
    const holdMinutes = quote.checkoutHoldMinutes;

    const bookingInsert = await tx.queryOne<Record<string, unknown>>(
      `INSERT INTO bookings (
         booking_reference, customer_id, property_id, inventory_id,
         agent_id, builder_id, owner_id, policy_id, status,
         property_price_inr, reservation_amount_inr, tax_amount_inr,
         convenience_fee_inr, total_payable_inr, refundable_amount_inr,
         non_refundable_amount_inr, policy_snapshot,
         agreement_accepted, agreement_accepted_at, dpdp_consent_accepted,
         lock_expires_at, notes, is_demo
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7, $8, 'payment_initiated',
         $9, $10, $11,
         $12, $13, $14,
         $15, $16,
         TRUE, NOW(), TRUE,
         NOW() + ($17 || ' minutes')::INTERVAL, $18, $19
       ) RETURNING *`,
      [
        bookingRef,
        input.customerId,
        property.id,
        inventoryUnit.id,
        property.agent_id,
        property.builder_id,
        property.owner_id,
        policy.id,
        unitPrice,
        quote.reservationAmountInr,
        quote.taxAmountInr,
        quote.convenienceFeeInr,
        quote.totalPayableInr,
        quote.refundableAmountInr,
        quote.nonRefundableAmountInr,
        JSON.stringify(quote),
        String(holdMinutes),
        input.notes ?? null,
        property.is_demo,
      ]
    );

    const bookingId = String(bookingInsert!.id);

    // Lock inventory row atomically
    await tx.query(
      `UPDATE property_inventory
       SET status = 'locked',
           locked_until = NOW() + ($1 || ' minutes')::INTERVAL,
           locked_by_booking_id = $2,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $3`,
      [String(holdMinutes), bookingId, inventoryUnit.id]
    );

    await tx.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, reason)
       VALUES ($1, NULL, 'payment_initiated', $2, 'Inventory locked for 5-minute checkout')`,
      [bookingId, input.customerId]
    );

    const gatewayOrder = await createPaymentOrder({
      amountInr: quote.totalPayableInr,
      receipt: bookingRef,
      notes: {
        bookingId,
        bookingReference: bookingRef,
        propertyId: property.id,
        unitCode: inventoryUnit.unit_code,
      },
    });

    const paymentInsert = await tx.queryOne<Record<string, unknown>>(
      `INSERT INTO payments (
         booking_id, user_id, gateway, gateway_order_id, amount_inr, currency, status, is_demo
       ) VALUES ($1, $2, $3, $4, $5, 'INR', 'created', $6)
       RETURNING *`,
      [
        bookingId,
        input.customerId,
        gatewayOrder.gateway,
        gatewayOrder.orderId,
        quote.totalPayableInr,
        property.is_demo,
      ]
    );

    await writeAuditLog(
      {
        actorUserId: input.customerId,
        actorRole: "customer",
        action: "booking.initiated_with_lock",
        resourceType: "booking",
        resourceId: bookingId,
        ipAddress: input.ipAddress,
        afterState: {
          bookingReference: bookingRef,
          inventoryId: inventoryUnit.id,
          totalPayableInr: quote.totalPayableInr,
          gateway: gatewayOrder.gateway,
        },
      },
      tx
    );

    return {
      booking: bookingInsert!,
      payment: paymentInsert!,
      quote,
      gatewayOrder,
    };
  });

  return result;
}

export async function recordVerifiedPaymentAndHoldReservation(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature?: string | null;
  method: string;
  webhookVerified: boolean;
  webhookPayload?: unknown;
}): Promise<{ bookingId: string; bookingReference: string; alreadyProcessed: boolean }> {
  const outcome = await withTransaction(async (tx) => {
    const payment = await tx.queryOne<{
      id: string;
      booking_id: string;
      user_id: string;
      status: string;
      amount_inr: string;
    }>(
      `SELECT id, booking_id, user_id, status, amount_inr
       FROM payments
       WHERE gateway_order_id = $1
       FOR UPDATE`,
      [params.gatewayOrderId]
    );

    if (!payment) {
      throw new Error(`Payment order ${params.gatewayOrderId} not found.`);
    }

    const booking = await tx.queryOne<{
      id: string;
      booking_reference: string;
      customer_id: string;
      property_id: string;
      inventory_id: string | null;
      agent_id: string | null;
      builder_id: string | null;
      owner_id: string | null;
      status: BookingStatus;
      policy_snapshot: ReservationQuote;
    }>(
      `SELECT id, booking_reference, customer_id, property_id, inventory_id,
              agent_id, builder_id, owner_id, status, policy_snapshot
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [payment.booking_id]
    );

    if (!booking) {
      throw new Error("Associated booking not found.");
    }

    if (payment.status === "captured") {
      return {
        bookingId: booking.id,
        bookingReference: booking.booking_reference,
        alreadyProcessed: true,
        notifyTargets: null,
      };
    }

    const receiptNumber = `RCPT-${booking.booking_reference}`;
    await tx.query(
      `UPDATE payments
       SET gateway_payment_id = $1,
           gateway_signature = $2,
           method = $3,
           status = 'captured',
           webhook_verified = $4,
           webhook_payload = $5,
           receipt_number = $6,
           updated_at = NOW()
       WHERE id = $7`,
      [
        params.gatewayPaymentId,
        params.gatewaySignature ?? null,
        params.method,
        params.webhookVerified,
        params.webhookPayload ? JSON.stringify(params.webhookPayload) : null,
        receiptNumber,
        payment.id,
      ]
    );

    const validMinutes = Number(booking.policy_snapshot?.lockDurationMinutes || 4320);

    // First record payment_successful, then move to reservation_pending_seller_confirmation
    // per requirement: payment alone never legally sells or permanently allocates without seller verification.
    await tx.query(
      `UPDATE bookings
       SET status = 'reservation_pending_seller_confirmation',
           reservation_valid_until = NOW() + ($1 || ' minutes')::INTERVAL,
           lock_expires_at = NOW() + ($1 || ' minutes')::INTERVAL,
           updated_at = NOW()
       WHERE id = $2`,
      [String(validMinutes), booking.id]
    );

    await tx.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, reason)
       VALUES
         ($1, $2, 'payment_successful', $3, 'Server-side payment verified'),
         ($1, 'payment_successful', 'reservation_pending_seller_confirmation', $3, 'Temporary inventory hold active awaiting seller/agent authorization verification')`,
      [booking.id, booking.status, booking.customer_id]
    );

    if (booking.inventory_id) {
      await tx.query(
        `UPDATE property_inventory
         SET status = 'reserved',
             locked_until = NOW() + ($1 || ' minutes')::INTERVAL,
             locked_by_booking_id = $2,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $3`,
        [String(validMinutes), booking.id, booking.inventory_id]
      );
    }

    await writeAuditLog(
      {
        actorUserId: booking.customer_id,
        actorRole: "customer",
        action: "payment.verified_webhook",
        resourceType: "booking",
        resourceId: booking.id,
        afterState: {
          receiptNumber,
          gatewayPaymentId: params.gatewayPaymentId,
          webhookVerified: params.webhookVerified,
          status: "reservation_pending_seller_confirmation",
        },
      },
      tx
    );

    // Look up agent/builder/owner user IDs to notify
    const sellerUsers = await tx.query<{ user_id: string; role: string }>(
      `SELECT user_id, 'agent' AS role FROM agents WHERE id = $1
       UNION
       SELECT user_id, 'builder' AS role FROM builders WHERE id = $2
       UNION
       SELECT user_id, 'owner' AS role FROM property_owners WHERE id = $3`,
      [booking.agent_id, booking.builder_id, booking.owner_id]
    );

    const propInfo = await tx.queryOne<{ title: string }>(
      `SELECT title FROM properties WHERE id = $1`,
      [booking.property_id]
    );

    return {
      bookingId: booking.id,
      bookingReference: booking.booking_reference,
      alreadyProcessed: false,
      notifyTargets: {
        customerId: booking.customer_id,
        propertyTitle: propInfo?.title || "Property",
        sellerUserIds: sellerUsers.rows.map((r) => r.user_id),
      },
    };
  });

  if (outcome.notifyTargets) {
    const { customerId, propertyTitle, sellerUserIds } = outcome.notifyTargets;
    await dispatchNotification({
      userId: customerId,
      eventType: "booking_payment_confirmed",
      title: `Payment Received — ${outcome.bookingReference}`,
      body: `Your reservation payment for ${propertyTitle} is verified. Temporary hold is active while the seller/agent completes final inventory authorization.`,
      actionUrl: `/bookings/${outcome.bookingId}`,
      channels: ["in_app", "email", "push"],
    });

    for (const sellerUid of sellerUserIds) {
      await dispatchNotification({
        userId: sellerUid,
        eventType: "new_reservation_confirmation_needed",
        title: `Action Required: Confirm Reservation ${outcome.bookingReference}`,
        body: `A customer paid the reservation fee for ${propertyTitle}. Please verify unit availability and confirm reservation.`,
        actionUrl: `/bookings/${outcome.bookingId}`,
        channels: ["in_app", "email"],
      });
    }
  }

  return {
    bookingId: outcome.bookingId,
    bookingReference: outcome.bookingReference,
    alreadyProcessed: outcome.alreadyProcessed,
  };
}

export async function confirmSellerReservation(params: {
  bookingId: string;
  actorUserId: string;
  actorRole: string;
  approved: boolean;
  reason?: string;
}): Promise<{ status: BookingStatus }> {
  const result = await withTransaction(async (tx) => {
    const booking = await tx.queryOne<{
      id: string;
      booking_reference: string;
      customer_id: string;
      property_id: string;
      inventory_id: string | null;
      status: BookingStatus;
    }>(
      `SELECT id, booking_reference, customer_id, property_id, inventory_id, status
       FROM bookings WHERE id = $1 FOR UPDATE`,
      [params.bookingId]
    );

    if (!booking) throw new Error("Booking not found.");
    if (
      booking.status !== "reservation_pending_seller_confirmation" &&
      booking.status !== "payment_successful"
    ) {
      throw new Error(`Booking cannot be seller-confirmed from status '${booking.status}'.`);
    }

    const nextStatus: BookingStatus = params.approved ? "reserved" : "rejected";

    await tx.query(
      `UPDATE bookings
       SET status = $1,
           seller_confirmed_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
           seller_confirmed_by = $3,
           rejection_reason = CASE WHEN $2 THEN NULL ELSE $4 END,
           updated_at = NOW()
       WHERE id = $5`,
      [nextStatus, params.approved, params.actorUserId, params.reason ?? "Seller rejected reservation", booking.id]
    );

    await tx.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        booking.id,
        booking.status,
        nextStatus,
        params.actorUserId,
        params.approved
          ? "Seller/agent verified inventory & authorization; reservation confirmed"
          : params.reason ?? "Seller declined reservation",
      ]
    );

    if (!params.approved && booking.inventory_id) {
      await tx.query(
        `UPDATE property_inventory
         SET status = 'available', locked_until = NULL, locked_by_booking_id = NULL, version = version + 1, updated_at = NOW()
         WHERE id = $1`,
        [booking.inventory_id]
      );
    }

    await writeAuditLog(
      {
        actorUserId: params.actorUserId,
        actorRole: params.actorRole,
        action: params.approved ? "booking.seller_confirmed" : "booking.seller_rejected",
        resourceType: "booking",
        resourceId: booking.id,
        afterState: { status: nextStatus, reason: params.reason },
      },
      tx
    );

    return {
      status: nextStatus,
      customerId: booking.customer_id,
      bookingRef: booking.booking_reference,
    };
  });

  await dispatchNotification({
    userId: result.customerId,
    eventType: params.approved ? "booking_reserved" : "booking_seller_rejected",
    title: params.approved
      ? `Reservation Confirmed — ${result.bookingRef}`
      : `Reservation Declined — ${result.bookingRef}`,
    body: params.approved
      ? "The seller/agent verified inventory availability. Your reservation is now active—schedule your site visit anytime."
      : `Your reservation could not be confirmed by the seller (${params.reason || "Inventory unavailable"}). Eligible refund will be initiated.`,
    actionUrl: `/bookings/${params.bookingId}`,
    channels: ["in_app", "email", "push"],
  });

  return { status: result.status };
}

export async function processCustomerOutcome(params: {
  bookingId: string;
  customerId: string;
  outcome: "approve" | "reject" | "cancel";
  reason?: string;
}): Promise<{ status: BookingStatus; refundId?: string; eligibleRefundInr?: number }> {
  const result = await withTransaction(async (tx) => {
    const booking = await tx.queryOne<{
      id: string;
      booking_reference: string;
      customer_id: string;
      property_id: string;
      inventory_id: string | null;
      agent_id: string | null;
      builder_id: string | null;
      status: BookingStatus;
      property_price_inr: string;
      total_payable_inr: string;
      refundable_amount_inr: string;
      policy_snapshot: ReservationQuote;
    }>(
      `SELECT * FROM bookings WHERE id = $1 AND customer_id = $2 FOR UPDATE`,
      [params.bookingId, params.customerId]
    );

    if (!booking) throw new Error("Booking not found for this customer.");

    const cancellable: BookingStatus[] = [
      "payment_successful",
      "reservation_pending_seller_confirmation",
      "reserved",
      "visit_scheduled",
      "visited",
    ];
    if (!cancellable.includes(booking.status)) {
      throw new Error(`Cannot perform '${params.outcome}' on booking in status '${booking.status}'.`);
    }

    if (params.outcome === "approve") {
      await tx.query(
        `UPDATE bookings SET status = 'accepted', updated_at = NOW() WHERE id = $1`,
        [booking.id]
      );
      await tx.query(
        `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, reason)
         VALUES ($1, $2, 'accepted', $3, 'Customer approved property after evaluation; ready for purchase closure')`,
        [booking.id, booking.status, params.customerId]
      );

      // Create commission accrual record if agent assigned
      if (booking.agent_id) {
        const agent = await tx.queryOne<{ commission_rate_pct: string }>(
          `SELECT commission_rate_pct FROM agents WHERE id = $1`,
          [booking.agent_id]
        );
        const rate = Number(agent?.commission_rate_pct ?? 1.5);
        const gross = Math.round((Number(booking.property_price_inr) * rate) / 100);
        const platformShare = Math.round(gross * 0.2);
        const agentPayout = gross - platformShare;
        await tx.query(
          `INSERT INTO commissions (
             booking_id, agent_id, builder_id, deal_value_inr, commission_rate_pct,
             gross_commission_inr, platform_share_inr, agent_payout_inr, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'accrued')`,
          [
            booking.id,
            booking.agent_id,
            booking.builder_id,
            booking.property_price_inr,
            rate,
            gross,
            platformShare,
            agentPayout,
          ]
        );
      }

      await writeAuditLog(
        {
          actorUserId: params.customerId,
          actorRole: "customer",
          action: "booking.customer_approved_property",
          resourceType: "booking",
          resourceId: booking.id,
        },
        tx
      );

      return {
        status: "accepted" as BookingStatus,
        bookingRef: booking.booking_reference,
      };
    }

    // Outcome B (reject property) or Outcome C (cancel booking)
    if (!params.reason || params.reason.trim().length < 5) {
      throw new Error("Please provide a reason (at least 5 characters) for refund/cancellation.");
    }

    const payment = await tx.queryOne<{
      id: string;
      gateway_payment_id: string | null;
      amount_inr: string;
      status: string;
    }>(
      `SELECT id, gateway_payment_id, amount_inr, status
       FROM payments WHERE booking_id = $1 AND status = 'captured'
       ORDER BY created_at DESC LIMIT 1`,
      [booking.id]
    );

    if (!payment) {
      throw new Error("No captured payment found for refund calculation.");
    }

    // Never invent deductions: only apply contractually disclosed cancellation_fee_inr on explicit cancellation
    const paidAmount = Number(payment.amount_inr);
    const disclosedFee =
      params.outcome === "cancel" ? Number(booking.policy_snapshot?.cancellationFeeInr || 0) : 0;
    const eligibleRefundInr = Math.max(
      0,
      Math.min(paidAmount, Number(booking.refundable_amount_inr || paidAmount) - disclosedFee)
    );
    const deductionAmountInr = Math.max(0, paidAmount - eligibleRefundInr);

    const gatewayRefund = await initiateRazorpayRefund({
      paymentId: payment.gateway_payment_id || `pay_sandbox_${payment.id}`,
      amountInr: eligibleRefundInr,
      notes: { bookingId: booking.id, outcome: params.outcome },
    });

    const intermediateStatus: BookingStatus =
      params.outcome === "reject" ? "rejected" : "cancellation_requested";
    const finalStatus: BookingStatus =
      gatewayRefund.status === "processed" ? "refunded" : "refund_processing";

    await tx.query(
      `UPDATE bookings
       SET status = $1,
           rejection_reason = CASE WHEN $2 = 'reject' THEN $3 ELSE rejection_reason END,
           cancellation_reason = CASE WHEN $2 = 'cancel' THEN $3 ELSE cancellation_reason END,
           updated_at = NOW()
       WHERE id = $4`,
      [finalStatus, params.outcome, params.reason.trim(), booking.id]
    );

    await tx.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, reason)
       VALUES
         ($1, $2, $3, $4, $5),
         ($1, $3, $6, $4, $7)`,
      [
        booking.id,
        booking.status,
        intermediateStatus,
        params.customerId,
        params.reason.trim(),
        finalStatus,
        `Eligible refund ₹${eligibleRefundInr} initiated per accepted policy`,
      ]
    );

    const refundRow = await tx.queryOne<{ id: string }>(
      `INSERT INTO refunds (
         booking_id, payment_id, requested_by, reason, outcome_type,
         requested_amount_inr, deduction_amount_inr, deduction_reason,
         eligible_refund_inr, gateway_refund_id, status, expected_settlement_days
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 5)
       RETURNING id`,
      [
        booking.id,
        payment.id,
        params.customerId,
        params.reason.trim(),
        params.outcome === "reject" ? "customer_rejected_property" : "customer_cancelled",
        paidAmount,
        deductionAmountInr,
        deductionAmountInr > 0
          ? "Contractually disclosed cancellation / non-refundable fee per booking policy"
          : "Zero deduction — full refund eligible",
        eligibleRefundInr,
        gatewayRefund.gatewayRefundId,
        gatewayRefund.status === "processed" ? "processed" : "processing",
      ]
    );

    // Release inventory lock immediately
    if (booking.inventory_id) {
      await tx.query(
        `UPDATE property_inventory
         SET status = 'available', locked_until = NULL, locked_by_booking_id = NULL, version = version + 1, updated_at = NOW()
         WHERE id = $1`,
        [booking.inventory_id]
      );
    }

    await writeAuditLog(
      {
        actorUserId: params.customerId,
        actorRole: "customer",
        action: `booking.${params.outcome}_refund_initiated`,
        resourceType: "refund",
        resourceId: refundRow!.id,
        afterState: {
          bookingId: booking.id,
          eligibleRefundInr,
          deductionAmountInr,
          status: finalStatus,
        },
      },
      tx
    );

    return {
      status: finalStatus,
      refundId: refundRow!.id,
      eligibleRefundInr,
      bookingRef: booking.booking_reference,
    };
  });

  await dispatchNotification({
    userId: params.customerId,
    eventType: params.outcome === "approve" ? "booking_accepted" : "refund_initiated",
    title:
      params.outcome === "approve"
        ? `Property Approved — ${result.bookingRef}`
        : `Refund Update — ${result.bookingRef}`,
    body:
      params.outcome === "approve"
        ? "Great choice! Your agent and builder have been notified to start the purchase documentation."
        : `Your refund of ₹${result.eligibleRefundInr} has been initiated and typically settles within 5 business days.`,
    actionUrl: `/bookings/${params.bookingId}`,
    channels: ["in_app", "email"],
  });

  return {
    status: result.status,
    refundId: result.refundId,
    eligibleRefundInr: result.eligibleRefundInr,
  };
}
