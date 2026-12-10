import type { RequestRow } from "@/server/adapters/types";
import { isInvoiceRow, requesterNameOf } from "@/lib/invoice";

/** The "about you" details a requester used last time, so the form can start filled in. */
export interface Profile {
  payeeName: string;
  ptaPosition: string;
  phone: string;
  checkDelivery: "pickup" | "mailbox" | "mail";
  /** From their most recent mailed request, even when the last request wasn't mailed; blank when none was. */
  address: string;
  cityStateZip: string;
}

/**
 * Derived from the requester's requests in the log rather than a separate
 * profile store: nothing new to keep in sync, it follows the teacher across
 * devices, and it is always the details they used last. `mailing` says whether
 * the account is offered mailing now; while it isn't, a last request that was
 * mailed starts the choice on pickup, as it did before mailing came back.
 *
 * The name and position come from the last request of either kind. The rest
 * comes from the last reimbursement only, so a vendor's phone or address never
 * turns up as the requester's own.
 */
export function profileFrom(rows: RequestRow[], mailing: boolean): Profile | null {
  if (rows.length === 0) return null;
  const newestFirst = [...rows].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const last = newestFirst[0];
  const lastOwn = newestFirst.find((row) => !isInvoiceRow(row));
  // Rows from before pickup replaced mailing say "mail" and have an address, and they count too.
  const mailed = newestFirst.find((row) => !isInvoiceRow(row) && row.check_delivery === "mail" && String(row.address ?? "").trim());
  return {
    payeeName: requesterNameOf(last),
    ptaPosition: last.pta_position,
    phone: lastOwn?.phone ?? "",
    checkDelivery: lastOwn?.check_delivery === "mailbox" ? "mailbox" : lastOwn?.check_delivery === "mail" && mailing ? "mail" : lastOwn ? "pickup" : "mailbox",
    address: mailed ? String(mailed.address).trim() : "",
    cityStateZip: mailed ? String(mailed.city_zip ?? "").trim() : "",
  };
}
