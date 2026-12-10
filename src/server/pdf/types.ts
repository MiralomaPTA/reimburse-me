import type { RequestInput } from "@/lib/request-schema";

export interface ReceiptFile {
  fileId: string;
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export type PacketSignature = { type: "typed"; name: string } | { type: "drawn"; png: Uint8Array };

export interface AuditInfo {
  requesterEmail: string;
  signInMethod: string;
  signedInAt: Date;
  ip: string;
  userAgent: string;
  consentText: string;
}

export interface PacketInput {
  /** e.g. FY27-042, or "PREVIEW" before signing. */
  requestId: string;
  /** 2 and up for a returned request signed again; printed in the footer and on the audit page. 1 when left out. */
  version?: number;
  submittedAt: Date;
  request: RequestInput;
  requesterEmail: string;
  /** Keyed by fileId; every receipt referenced by the request must be present. */
  receiptFiles: Map<string, ReceiptFile>;
  /** null for the unsigned preview. */
  signature: PacketSignature | null;
  /** Present only when signing; produces the audit page. */
  audit: AuditInfo | null;
}

/** A rectangle on one page of a packet: where a line of the form ended up after the expenditures were laid out. */
export interface LineBox {
  /** Zero-based page index in the packet. */
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Packet {
  bytes: Uint8Array;
  sha256: string;
  pageCount: number;
  /**
   * Where the form's VP/Chairman line landed. It moves with the length of the
   * expenditure list, so it is recorded with the request and the event chair's
   * signature can be stamped there later without rebuilding the packet.
   */
  chairLine: LineBox;
}

export const CONSENT_TEXT =
  "I agree to sign this reimbursement request electronically. I certify that the expenses listed were " +
  "made on behalf of the Miraloma Elementary PTA and that the attached receipts are accurate.";

/** What the requester agrees to by signing a request to pay a vendor's invoice. */
export const INVOICE_CONSENT_TEXT =
  "I agree to sign this request for payment electronically. I certify that the attached invoice is for goods or services " +
  "provided to the Miraloma Elementary PTA, that the PTA hasn't paid it, and that the vendor's details I entered match it.";

/** What the requester agrees to by signing `request`. */
export const consentText = (request: { kind?: string }) => (request.kind === "invoice" ? INVOICE_CONSENT_TEXT : CONSENT_TEXT);

/** What an event chair (the Budget Steward, to the people using the portal) agrees to by signing the VP/Chairman line; `invoice` for a vendor's invoice. */
export const chairConsentText = (event: string, invoice = false) =>
  invoice
    ? `I agree to sign this request for payment electronically as the Budget Steward for ${event}. ` + `I confirm that, to my knowledge, the invoice listed is for ${event}.`
    : `I agree to sign this reimbursement request electronically as the Budget Steward for ${event}. ` +
      `I confirm that, to my knowledge, the expenses listed were made for ${event}.`;

/** What a check signer agrees to by signing an Authorized By line of a mailed check's FO10. */
export const SIGNER_CONSENT_TEXT =
  "I agree to sign this Authorization for Payment via Electronic Services electronically, as an authorized check signer of the Miraloma Elementary PTA. " +
  "I have checked the request and its receipts, and I authorize paying the amount on the form to the payee, at the address on it, by bank bill pay.";

/** What a check signer agrees to by signing an Authorized By line of an invoice's FO10. */
export const SIGNER_INVOICE_CONSENT_TEXT =
  "I agree to sign this Authorization for Payment via Electronic Services electronically, as an authorized check signer of the Miraloma Elementary PTA. " +
  "I have checked the request and the invoice, and I authorize paying the amount on the form to the vendor on it, by bank bill pay or ACH.";

export const signerConsentText = (request: { kind?: string }) => (request.kind === "invoice" ? SIGNER_INVOICE_CONSENT_TEXT : SIGNER_CONSENT_TEXT);
