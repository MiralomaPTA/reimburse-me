import { parseDay } from "@/lib/dates";
import { addressProblems, oneLine, squash } from "@/lib/mailing";

/**
 * Invoices: a request whose payee is a vendor the PTA owes, rather than the
 * requester. Shared by the form (client) and the server.
 *
 * An invoice is the same request as a reimbursement, with `kind` "invoice".
 * Its `payeeName` and `ptaPosition` are still the requester's, since most of
 * the app speaks of who asked. Its `phone`, `address` and `cityStateZip` are
 * the vendor's, since those are the lines both forms print for the payee. The
 * vendor's name and email, the invoice's number and due date, and the
 * requester's note are its own fields. It has one line, whose receipts are the
 * invoice, and goes to the check signers as a mailed check does.
 *
 * Text that goes on the FO10 is refused when it's too long rather than shrunk,
 * as for a mailed check's address, so the FO10 prints exactly what the emails say.
 */

export const VENDOR_NAME_MAX = 60;
export const INVOICE_NUMBER_MAX = 20;
export const REQUESTER_NOTE_MAX = 300;

const VENDOR_NAME_CHARS = /^[A-Za-z0-9 .,#\-/'&()]*$/;
const INVOICE_NUMBER_CHARS = /^[A-Za-z0-9 \-/#.]*$/;
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** What the PTA's form prints as the vendor's PTA position. */
export const VENDOR_POSITION = "Vendor";

/** The fields an invoice adds, or uses for the vendor, as the form sends them. */
export interface VendorFields {
  vendorName: string;
  address: string;
  cityStateZip: string;
  /** The vendor's phone, or blank; the request's `phone`. */
  phone: string;
  vendorEmail: string;
  invoiceNumber: string;
  /** YYYY-MM-DD, or blank. */
  dueDate: string;
  requesterNote: string;
}

export type VendorProblems = Partial<Record<keyof VendorFields, string>>;

/** What's wrong with each of the vendor's and the invoice's fields, in the requester's terms; empty when all are fine. */
export function vendorProblems(fields: VendorFields): VendorProblems {
  const problems: VendorProblems = {};
  const name = oneLine(fields.vendorName);
  if (!name) problems.vendorName = "Enter the vendor's name, as it is on the invoice.";
  else if (name.length > VENDOR_NAME_MAX) problems.vendorName = `Keep the vendor's name to ${VENDOR_NAME_MAX} characters.`;
  else if (!VENDOR_NAME_CHARS.test(name)) problems.vendorName = "Use only letters, numbers, spaces and . , # - / ' & ( ) in the vendor's name.";

  const address = addressProblems(fields);
  if (address.address) problems.address = address.address.replace("the check should go to", "on the invoice");
  if (address.cityStateZip) problems.cityStateZip = address.cityStateZip;

  const phone = oneLine(fields.phone);
  if (phone && phone.replace(/\D/g, "").length < 7) problems.phone = "Enter the vendor's phone number, like (415) 555-0142, or leave it blank.";
  const email = oneLine(fields.vendorEmail);
  if (email && (email.length > 120 || !EMAIL.test(email))) problems.vendorEmail = "Enter the vendor's email, like billing@example.com, or leave it blank.";

  const number = oneLine(fields.invoiceNumber);
  if (number.length > INVOICE_NUMBER_MAX) problems.invoiceNumber = `Keep the invoice number to ${INVOICE_NUMBER_MAX} characters.`;
  else if (!INVOICE_NUMBER_CHARS.test(number)) problems.invoiceNumber = "Use only letters, numbers, spaces and - / # . in the invoice number.";

  const due = String(fields.dueDate ?? "").trim();
  if (due && !parseDay(due)) problems.dueDate = "Enter the due date, or leave it blank.";

  if (String(fields.requesterNote ?? "").trim().length > REQUESTER_NOTE_MAX) problems.requesterNote = `Keep the note to ${REQUESTER_NOTE_MAX} characters.`;
  return problems;
}

/** "Invoice 1042 from Bay Bus Co.", or "Invoice from Bay Bus Co." without a number: the invoice's one line on the PTA's form. */
export function invoiceLine({ vendorName, invoiceNumber }: Pick<VendorFields, "vendorName" | "invoiceNumber">): string {
  const number = oneLine(invoiceNumber);
  return `Invoice${number ? ` ${number}` : ""} from ${oneLine(vendorName)}`;
}

export const isInvoice = (request: { kind?: string }) => request.kind === "invoice";

/** An invoice's row; every row from before invoices is a reimbursement. */
export const isInvoiceRow = (row: { kind?: string }) => String(row.kind ?? "").trim() === "invoice";

/**
 * Whether a request goes to the PTA's check signers, who sign its FO10 before
 * AP gets it: a mailed check, or an invoice. The one test for the signer path.
 */
export const needsSigners = (request: { kind?: string; checkDelivery?: string }) => request.checkDelivery === "mail" || isInvoice(request);

/** needsSigners, for a row of the Requests tab. */
export const rowNeedsSigners = (row: { kind?: string; check_delivery?: string }) => row.check_delivery === "mail" || isInvoiceRow(row);

/**
 * Who asked, on a row: an invoice's `requester_name`, since its `payee_name`
 * is the vendor's. Blank when that cell was cleared in the Sheet: never the
 * vendor's name, which would then greet the requester and prefill their form.
 */
export const requesterNameOf = (row: { kind?: string; payee_name: string; requester_name?: string }) =>
  isInvoiceRow(row) ? String(row.requester_name ?? "").trim() : row.payee_name;

/** The requester's name for an email or a list, or their email when an invoice's name cell was cleared. */
export const requesterLabel = (row: { kind?: string; payee_name: string; requester_name?: string; requester_email: string }) =>
  requesterNameOf(row) || row.requester_email;

/** "Invoice: Bay Bus Co.", how lists show an invoice. */
export const invoiceTitle = (vendorName: string) => `Invoice: ${oneLine(vendorName)}`;

/** Whether two names are the same, ignoring case, spacing and punctuation. */
export const sameName = (a: string, b: string) => {
  const x = squash(a);
  return x !== "" && x === squash(b);
};

/** Whether a due date (YYYY-MM-DD) has passed by `today` (YYYY-MM-DD, in Pacific time). */
export const isOverdue = (dueDate: string, today: string) => {
  const due = parseDay(dueDate);
  return due !== null && due < today;
};

/** The cells of a row the invoice checks read. */
export interface InvoiceRowCells {
  request_id: string;
  status: string;
  kind?: string;
  payee_name: string;
  invoice_number?: string;
}

/** Just the cells of the invoice rows in `rows` that `sameInvoice` reads, for the form to warn about paying one twice. */
export const invoiceRowCells = (rows: InvoiceRowCells[]): InvoiceRowCells[] =>
  rows.filter(isInvoiceRow).map((r) => ({ request_id: r.request_id, status: r.status, kind: r.kind, payee_name: r.payee_name, invoice_number: r.invoice_number }));

/**
 * The other requests for the same invoice: the same vendor and invoice
 * number, on any request but `exceptId` that isn't Returned, whoever sent it
 * and whether or not it's paid. None when the invoice has no number.
 */
export function sameInvoice<R extends InvoiceRowCells>(rows: R[], invoice: Pick<VendorFields, "vendorName" | "invoiceNumber">, exceptId: string): R[] {
  const number = squash(invoice.invoiceNumber);
  if (!number) return [];
  return rows.filter(
    (r) => r.request_id !== exceptId && isInvoiceRow(r) && r.status !== "Returned" && sameName(r.payee_name, invoice.vendorName) && squash(r.invoice_number ?? "") === number,
  );
}
