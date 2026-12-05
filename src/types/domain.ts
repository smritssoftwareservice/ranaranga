export type UserRole = "customer" | "agent" | "builder" | "owner" | "admin";

export type PropertyCategory =
  | "apartment"
  | "flat"
  | "luxury_villa"
  | "independent_house"
  | "plot"
  | "commercial";

export type ConstructionStatus = "ready_to_move" | "under_construction";

export type BookingStatus =
  | "pending"
  | "payment_initiated"
  | "payment_successful"
  | "reservation_pending_seller_confirmation"
  | "reserved"
  | "visit_scheduled"
  | "visited"
  | "accepted"
  | "rejected"
  | "cancellation_requested"
  | "refund_processing"
  | "refunded"
  | "expired"
  | "completed";

export type LeadStatus =
  | "new_lead"
  | "contacted"
  | "interested"
  | "site_visit_scheduled"
  | "negotiation"
  | "converted"
  | "lost";

export type AppointmentStatus =
  | "requested"
  | "confirmed"
  | "rescheduled"
  | "completed"
  | "cancelled"
  | "rejected"
  | "no_show";

export const PROPERTY_CATEGORY_LABELS: Record<PropertyCategory, string> = {
  apartment: "Residential Apartment",
  flat: "Flat",
  luxury_villa: "Luxury Villa",
  independent_house: "Independent House",
  plot: "Residential Plot / Site",
  commercial: "Commercial Property",
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pending",
  payment_initiated: "Payment Initiated",
  payment_successful: "Payment Successful",
  reservation_pending_seller_confirmation: "Awaiting Seller Confirmation",
  reserved: "Reserved",
  visit_scheduled: "Visit Scheduled",
  visited: "Visited",
  accepted: "Approved by Customer",
  rejected: "Rejected by Customer",
  cancellation_requested: "Cancellation Requested",
  refund_processing: "Refund Processing",
  refunded: "Refunded",
  expired: "Expired",
  completed: "Completed",
};

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new_lead: "New Lead",
  contacted: "Contacted",
  interested: "Interested",
  site_visit_scheduled: "Site Visit Scheduled",
  negotiation: "Negotiation",
  converted: "Converted",
  lost: "Lost",
};

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  if (num >= 10000000) {
    const cr = num / 10000000;
    return `₹${cr.toFixed(cr >= 10 ? 1 : 2)} Cr`;
  }
  if (num >= 100000) {
    const l = num / 100000;
    return `₹${l.toFixed(l >= 10 ? 1 : 2)} L`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatExactINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

export interface SessionUser {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  organization_id: string | null;
  is_demo: boolean;
}
