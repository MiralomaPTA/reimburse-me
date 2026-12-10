import Link from "next/link";
import { getAdapters } from "@/server/adapters";
import { requireApprovedSession } from "@/server/auth/session";
import { isAp } from "@/server/auth/roles";
import { requesterStatusLabel } from "@/server/ap/mailed";
import { invoicesOffered } from "@/server/requests/mailing";
import { currentFunding } from "@/server/requests/stipends";
import { formatDateTime } from "@/lib/dates";
import { invoiceTitle, isInvoiceRow } from "@/lib/invoice";
import { formatMoney, parseMoney } from "@/lib/money";
import { StipendSummary } from "@/components/StipendSummary";
import { NewRequestLink } from "@/components/NewRequestLink";
import { StatusBadge } from "@/components/StatusBadge";

export default async function RequestsPage() {
  const session = await requireApprovedSession("/requests");
  const { log } = await getAdapters();
  const [rows, funding] = await Promise.all([log.listByEmail(session.email), currentFunding(session.user)]);
  rows.sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const invoices = invoicesOffered(session.user);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">My requests</h1>
        <div className="flex flex-wrap gap-2">
          {invoices && (
            <Link href="/requests/new?pay=invoice" className="btn-secondary text-center">
              Pay an invoice
            </Link>
          )}
          <NewRequestLink email={session.email} label="New request" draftLabel="Continue where I left off" className="btn-primary text-center" />
        </div>
      </div>
      {funding.stipends.length > 0 && (
        <div className="mb-6">
          <StipendSummary funding={funding} />
        </div>
      )}
      {rows.length === 0 ? (
        <div className="card text-neutral-600">
          You haven&apos;t submitted anything yet.{" "}
          <NewRequestLink email={session.email} label="Start a request" draftLabel="Continue where you left off" className="underline" />.
        </div>
      ) : (
        <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200 bg-white">
          {rows.map((row) => (
            <li key={row.request_id}>
              <Link href={`/requests/${row.request_id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-neutral-50">
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {isInvoiceRow(row) ? `${invoiceTitle(row.payee_name)} · ` : ""}
                    {row.purpose}
                  </div>
                  <div className="text-sm text-neutral-500">
                    {row.request_id} · {formatDateTime(new Date(row.submitted_at))}
                    {row.funding ? ` · ${row.funding}` : ""}
                    {row.status === "Awaiting signers" && row.signers_step === "1 of 2 signed" ? " · 1 of 2 check signers signed" : ""}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="font-medium">{formatMoney(parseMoney(row.reimbursement_claimed) ?? 0)}</span>
                  <StatusBadge status={row.status} label={requesterStatusLabel(row)} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-neutral-500">Signed in as {session.email}.</p>
      {isAp(session.user) && (
        <p className="mt-2 text-sm">
          <Link href="/ap" className="underline">
            Open the AP dashboard
          </Link>{" "}
          to see every request.
        </p>
      )}
    </div>
  );
}
