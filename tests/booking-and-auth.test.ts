import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "pglite://memory://";
process.env.ENABLE_SANDBOX_MODE = "true";
process.env.AUTO_SEED_DEMO = "true";
process.env.AUTH_SECRET = "test-secret-key-at-least-32-characters-long";

import { initQuickEstateDb } from "../src/lib/bootstrap";
import { query, queryOne, resetDbForTests } from "../src/lib/db";
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth";
import {
  confirmSellerReservation,
  initiateBookingWithLock,
  processCustomerOutcome,
  recordVerifiedPaymentAndHoldReservation,
} from "../src/lib/booking-engine";
import { sanitizePropertyAddress } from "../src/lib/integrations/maps";
import {
  createSandboxWebhookSignature,
  verifySandboxWebhookSignature,
} from "../src/lib/integrations/razorpay";

describe("QuickEstate Core Engine Integration Tests", () => {
  before(async () => {
    await initQuickEstateDb();
  });

  after(async () => {
    await resetDbForTests();
  });

  it("seeds launch cities, demo properties, and all 5 RBAC roles", async () => {
    const cities = await query<{ name: string }>("SELECT name FROM cities ORDER BY launch_order ASC");
    assert.deepEqual(
      cities.rows.map((r) => r.name),
      ["Bengaluru", "Hyderabad", "Pune", "Mumbai"]
    );

    const props = await query<{ count: string }>("SELECT COUNT(*)::text AS count FROM properties");
    assert.ok(Number(props.rows[0].count) >= 9);

    const roles = await query<{ role: string }>("SELECT DISTINCT role FROM users ORDER BY role ASC");
    assert.deepEqual(
      roles.rows.map((r) => r.role),
      ["admin", "agent", "builder", "customer", "owner"]
    );
  });

  it("hashes passwords securely and verifies signed session tokens", () => {
    const hash = hashPassword("SecretPass123!");
    assert.equal(verifyPassword("SecretPass123!", hash), true);
    assert.equal(verifyPassword("WrongPass!", hash), false);

    const tok = createSessionToken("11111111-1111-1111-1111-111111111111", "customer");
    const parsed = verifySessionToken(tok);
    assert.equal(parsed?.sub, "11111111-1111-1111-1111-111111111111");
    assert.equal(parsed?.role, "customer");
    assert.equal(verifySessionToken(`${tok}tamper`), null);
  });

  it("protects exact street addresses unless authorized", () => {
    const masked = sanitizePropertyAddress({
      showExactAddress: false,
      exactAddress: "Plot 42, Private Lane",
      localityName: "Whitefield",
      cityName: "Bengaluru",
      viewerHasConfirmedBooking: false,
    });
    assert.equal(masked.exactAddressAuthorized, false);
    assert.ok(!masked.displayAddress.includes("Plot 42"));

    const unlocked = sanitizePropertyAddress({
      showExactAddress: false,
      exactAddress: "Plot 42, Private Lane",
      localityName: "Whitefield",
      cityName: "Bengaluru",
      viewerHasConfirmedBooking: true,
    });
    assert.equal(unlocked.exactAddressAuthorized, true);
    assert.equal(unlocked.displayAddress, "Plot 42, Private Lane");
  });

  it("executes 5-minute booking with inventory lock, prevents double booking, verifies webhook, confirms seller, and handles refund release", async () => {
    const customer = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE role = 'customer' LIMIT 1"
    );
    const agent = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE role = 'agent' LIMIT 1"
    );
    const prop = await queryOne<{ id: string }>(
      "SELECT id FROM properties WHERE slug = 'deccan-crest-glasshouse-whitefield-bengaluru'"
    );
    const unit = await queryOne<{ id: string }>(
      "SELECT id FROM property_inventory WHERE property_id = $1 AND status = 'available' LIMIT 1",
      [prop!.id]
    );
    assert.ok(customer && agent && prop && unit);

    // 1. First buyer initiates booking -> locks unit
    const init = await initiateBookingWithLock({
      customerId: customer.id,
      propertyId: prop.id,
      inventoryId: unit.id,
      agreementAccepted: true,
      dpdpConsentAccepted: true,
    });
    assert.equal(init.booking.status, "payment_initiated");

    // 2. Second concurrent buyer trying the same unit MUST be rejected
    await assert.rejects(
      () =>
        initiateBookingWithLock({
          customerId: customer.id,
          propertyId: prop.id,
          inventoryId: unit.id,
          agreementAccepted: true,
          dpdpConsentAccepted: true,
        }),
      /currently locked/
    );

    // 3. Verify sandbox webhook signature & finalize payment -> pending seller confirmation
    const rawWebhook = JSON.stringify({ order_id: init.gatewayOrder.orderId });
    const sig = createSandboxWebhookSignature(rawWebhook);
    assert.equal(verifySandboxWebhookSignature(rawWebhook, sig), true);

    const verified = await recordVerifiedPaymentAndHoldReservation({
      gatewayOrderId: init.gatewayOrder.orderId,
      gatewayPaymentId: "pay_sandbox_test_001",
      gatewaySignature: sig,
      method: "upi",
      webhookVerified: true,
    });
    assert.equal(verified.alreadyProcessed, false);

    // Idempotency check
    const repeat = await recordVerifiedPaymentAndHoldReservation({
      gatewayOrderId: init.gatewayOrder.orderId,
      gatewayPaymentId: "pay_sandbox_test_001",
      method: "upi",
      webhookVerified: true,
    });
    assert.equal(repeat.alreadyProcessed, true);

    const afterPay = await queryOne<{ status: string }>("SELECT status FROM bookings WHERE id = $1", [
      verified.bookingId,
    ]);
    assert.equal(afterPay?.status, "reservation_pending_seller_confirmation");

    // 4. Seller confirms authorization -> 'reserved'
    const sellerConfirm = await confirmSellerReservation({
      bookingId: verified.bookingId,
      actorUserId: agent.id,
      actorRole: "agent",
      approved: true,
    });
    assert.equal(sellerConfirm.status, "reserved");

    // 5. Customer rejects property -> initiates full eligible refund & releases inventory unit!
    const refundOutcome = await processCustomerOutcome({
      bookingId: verified.bookingId,
      customerId: customer.id,
      outcome: "reject",
      reason: "Found road traffic noise higher than expected during visit",
    });
    assert.equal(refundOutcome.status, "refund_processing");
    assert.equal(refundOutcome.eligibleRefundInr, Number(init.quote.totalPayableInr));

    const releasedUnit = await queryOne<{ status: string }>(
      "SELECT status FROM property_inventory WHERE id = $1",
      [unit.id]
    );
    assert.equal(releasedUnit?.status, "available");
  });

  it("prevents overlapping agent appointments at the database constraint level", async () => {
    const customer = await queryOne<{ id: string }>("SELECT id FROM users WHERE role = 'customer' LIMIT 1");
    const prop = await queryOne<{ id: string; agent_id: string }>(
      "SELECT id, agent_id FROM properties WHERE agent_id IS NOT NULL LIMIT 1"
    );
    assert.ok(customer && prop);

    await query(
      `INSERT INTO appointments (customer_id, property_id, agent_id, appointment_date, time_period, time_slot, status)
       VALUES ($1, $2, $3, '2026-12-20', 'morning', '10:00', 'confirmed')`,
      [customer.id, prop.id, prop.agent_id]
    );

    await assert.rejects(
      () =>
        query(
          `INSERT INTO appointments (customer_id, property_id, agent_id, appointment_date, time_period, time_slot, status)
           VALUES ($1, $2, $3, '2026-12-20', 'morning', '10:00', 'requested')`,
          [customer.id, prop.id, prop.agent_id]
        ),
      /idx_appointments_no_overlap|duplicate key|unique/i
    );
  });
});
