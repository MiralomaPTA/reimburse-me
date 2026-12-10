import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFTextField } from "pdf-lib";
import { formatDateShort } from "@/lib/dates";
import { isInvoice, VENDOR_POSITION } from "@/lib/invoice";
import { splitPhone, type RequestInput } from "@/lib/request-schema";
import { fitFontSize, fitText, winAnsi } from "@/server/pdf/text";
import { FIELDS } from "@/server/pdf/template";
import type { PacketSignature } from "@/server/pdf/types";

/**
 * The template's DA strings store the font name with an octal-escaped slash
 * (\057Helv), which pdf-lib does not decode, so set a clean DA ourselves
 * rather than going through setFontSize().
 */
export function setFontSize(field: PDFTextField, size: number) {
  field.acroField.setDefaultAppearance(`/Helv ${size} Tf 0 g`);
}

export function setFitted(field: PDFTextField, font: PDFFont, text: string, max = 10) {
  const clean = winAnsi(text);
  const rect = field.acroField.getWidgets()[0].getRectangle();
  field.setText(clean);
  setFontSize(field, fitFontSize(font, clean, rect.width - 4, max));
}

export interface FillOptions {
  /** The loaded template; its first page is filled in place. */
  doc: PDFDocument;
  request: RequestInput;
  requesterEmail: string;
  signedAt: Date;
  signature: PacketSignature | null;
}

/** A rectangle in the template's own page coordinates. */
export interface TemplateRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** "Requested by Harvey Milk, Teacher - 2nd - Room 106": on an invoice the payee is the vendor, so the form says who signed. */
export const requestedByLine = (request: Pick<RequestInput, "payeeName" | "ptaPosition">) => `Requested by ${request.payeeName}, ${request.ptaPosition}`;

/**
 * Fills the payee details and signature on page 1 of the template and
 * flattens the form. On an invoice the payee is the vendor: its name, its
 * address (a reimbursement leaves the address blank, so the event chair never
 * sees a requester's home), its phone and email, and "Vendor" as its PTA
 * position; the requester's name and position go small at the right end of
 * the Signature line, which they sign. The purpose, expenditure and total fields stay empty:
 * that part of the page is redrawn by form-pages.ts so the list can grow.
 * Returns where the VP/Chairman signature field was, since flattening removes
 * it and the event chair signs there later.
 */
export async function fillForm({ doc, request, requesterEmail, signedAt, signature }: FillOptions): Promise<{ chairField: TemplateRect }> {
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const form = doc.getForm();
  const page = doc.getPage(0);
  const text = (name: string) => form.getTextField(name);

  const invoice = isInvoice(request);
  setFitted(text(FIELDS.payeeName), helv, invoice ? request.vendorName : request.payeeName);
  setFitted(text(FIELDS.ptaPosition), helv, invoice ? VENDOR_POSITION : request.ptaPosition);
  if (invoice) {
    setFitted(text(FIELDS.address), helv, request.address);
    setFitted(text(FIELDS.cityZip), helv, request.cityStateZip);
  }
  const phone = splitPhone(request.phone);
  setFitted(text(FIELDS.phoneArea), helv, phone.area);
  setFitted(text(FIELDS.phoneNumber), helv, phone.number);
  setFitted(text(FIELDS.email), helv, invoice ? request.vendorEmail : requesterEmail);

  const sigField = text(FIELDS.requesterSignature);
  const sigRect = sigField.acroField.getWidgets()[0].getRectangle();
  // On an invoice, the right end of the line names who signed, and the signature keeps to the left of it.
  let reserved = 0;
  if (invoice) {
    const line = winAnsi(requestedByLine(request));
    const room = sigRect.width * 0.5;
    const size = fitFontSize(helv, line, room, 6.5, 4.5);
    const shown = helv.widthOfTextAtSize(line, size) > room ? fitText(helv, line, size, room) : line;
    const width = helv.widthOfTextAtSize(shown, size);
    page.drawText(shown, { x: sigRect.x + sigRect.width - 2 - width, y: sigRect.y + 2, size, font: helv, color: rgb(0.25, 0.25, 0.25) });
    reserved = width + 8;
  }
  if (signature) {
    setFitted(text(FIELDS.requesterSignatureDate), helv, formatDateShort(signedAt));
  }
  form.updateFieldAppearances(helv);

  if (signature?.type === "typed" && reserved > 0) {
    // Drawn rather than set as the field's text, so it can stop short of the requester's name.
    const clean = winAnsi(signature.name);
    const room = sigRect.width - 6 - reserved;
    const size = fitFontSize(oblique, clean, room, 13, 7);
    page.drawText(fitText(oblique, clean, size, room), { x: sigRect.x + 2, y: sigRect.y + (sigRect.height - size) / 2 + 1, size, font: oblique });
  } else if (signature?.type === "typed") {
    const clean = winAnsi(signature.name);
    sigField.setText(clean);
    setFontSize(sigField, fitFontSize(oblique, clean, sigRect.width - 6, 13, 7));
    sigField.updateAppearances(oblique);
  } else if (signature?.type === "drawn") {
    // Draw the image sitting on the signature line, allowed to rise above it
    // the way an ink signature would.
    const rect = sigRect;
    const png = await doc.embedPng(signature.png);
    const maxHeight = 34;
    const maxWidth = rect.width - 4 - reserved;
    const scale = Math.min(maxHeight / png.height, maxWidth / png.width);
    page.drawImage(png, {
      x: rect.x + 2,
      y: rect.y + 2,
      width: png.width * scale,
      height: png.height * scale,
    });
  }

  const chairField = text(FIELDS.vpChairSignature).acroField.getWidgets()[0].getRectangle();
  form.flatten({ updateFieldAppearances: false });
  return { chairField };
}
