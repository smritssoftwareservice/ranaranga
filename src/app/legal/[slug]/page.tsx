import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Primitives";

const LEGAL_DOCS: Record<string, { title: string; subtitle: string; sections: Array<{ h: string; p: string }> }> = {
  terms: {
    title: "Terms & Conditions & Reservation Booking Agreement",
    subtitle: "Applicable to all property discovery, site-visit scheduling, and 5-minute reservation holds on QuickEstate.",
    sections: [
      {
        h: "1. Nature of Reservation Hold (Not a Sale Deed)",
        p: "Paying a reservation amount places a temporary, time-bound hold on the selected inventory unit while the builder, property owner, or authorized agent verifies live unit availability and seller authorization. A payment alone does not transfer legal title or permanently allocate a unit.",
      },
      {
        h: "2. Transparent Fee & Deduction Disclosure",
        p: "Before checkout, QuickEstate displays the total property price, reservation amount, applicable taxes, refundable vs. non-refundable components, and any cancellation fee. QuickEstate never applies undisclosed or automatic post-hoc deductions.",
      },
      {
        h: "3. Legal Review Requirement for Live Funds",
        p: "Before accepting live customer funds in production, all seller agreements, escrow/nodal settlement terms, and state-specific stamp/RERA clauses must undergo qualified Indian legal review.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy (India DPDP Act Readiness)",
    subtitle: "How QuickEstate collects, processes, stores, and protects personal data with explicit user consent.",
    sections: [
      {
        h: "1. Explicit Consent & Purpose Limitation",
        p: "Personal contact details, KYC verification documents, and site-visit pickup addresses are collected only after explicit consent is recorded with a timestamp in our database.",
      },
      {
        h: "2. Address & Payment Privacy",
        p: "Exact street addresses of properties remain masked unless the property owner explicitly authorizes public display or the buyer holds a verified reservation. Card numbers and sensitive payment credentials are never stored on QuickEstate servers.",
      },
      {
        h: "3. Data Grievance & Erasure Requests",
        p: "Users may raise privacy or DPDP access/correction tickets directly through the Customer Support desk in their dashboard.",
      },
    ],
  },
  "refund-policy": {
    title: "Refund & Cancellation Policy",
    subtitle: "Clear, contractually disclosed outcomes for reservation holds.",
    sections: [
      {
        h: "Outcome A — Customer Approves Property",
        p: "Once you approve the property after evaluation/site visit, your reservation connects directly with the builder or authorized agent to begin formal allotment and purchase documentation.",
      },
      {
        h: "Outcome B — Customer Rejects Property",
        p: "Submit your rejection reason via the Booking Controls page. The seller/agent is notified immediately and your eligible refund is initiated through the payment gateway per the accepted policy.",
      },
      {
        h: "Outcome C — Voluntary Cancellation",
        p: "On voluntary cancellation, only the explicitly disclosed cancellation fee (if any) shown prior to payment is deducted. Eligible refunds settle to the original payment method within 5–7 business days.",
      },
    ],
  },
  "rera-compliance": {
    title: "RERA & Property Verification Standards",
    subtitle: "Honest verification states without unverified compliance claims.",
    sections: [
      {
        h: "Verification Discipline",
        p: "QuickEstate marks a project or agent as 'Verified' only after supporting RERA registration IDs, developer credentials, or title ownership records are reviewed and approved by an authorized administrator. Listings awaiting review are explicitly labeled 'Pending' or 'Under Review'.",
      },
    ],
  },
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = LEGAL_DOCS[slug];
  if (!doc) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <Card className="p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
          QuickEstate Legal &amp; Compliance
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#141413]">{doc.title}</h1>
        <p className="mt-2 text-sm text-stone-500">{doc.subtitle}</p>
        <div className="mt-8 space-y-6">
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-base font-bold text-[#141413]">{s.h}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-700">{s.p}</p>
            </section>
          ))}
        </div>
      </Card>
    </div>
  );
}
