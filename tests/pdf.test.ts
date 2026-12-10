import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFRawStream, StandardFonts } from "pdf-lib";
import { buildPacket } from "@/server/pdf/build-packet";
import { countersignPacket } from "@/server/pdf/countersign";
import { CONSENT_TEXT, type ReceiptFile } from "@/server/pdf/types";
import { fitText, winAnsi } from "@/server/pdf/text";
import { CHAIR_TEXT_SIZE, chairCaption, signatureArea } from "@/server/pdf/chair-line";
import { eventLabel } from "@/lib/events";
import type { RequestInput } from "@/lib/request-schema";
import { NOT_INVOICE } from "./support";

async function jpegReceipt(fileId: string, width = 1200, height = 1800): Promise<ReceiptFile> {
  const bytes = await sharp({ create: { width, height, channels: 3, background: { r: 240, g: 240, b: 240 } } })
    .jpeg()
    .toBuffer();
  return { fileId, name: `${fileId}.jpg`, mimeType: "image/jpeg", bytes: new Uint8Array(bytes) };
}

async function pdfReceipt(fileId: string, pages = 2): Promise<ReceiptFile> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) doc.addPage([612, 792]).drawText(`Receipt page ${i + 1}`, { x: 72, y: 700, size: 24, font });
  return { fileId, name: `${fileId}.pdf`, mimeType: "application/pdf", bytes: await doc.save() };
}

function request(itemCount: number, receiptsPerItem: (i: number) => string[]): RequestInput {
  return {
    ...NOT_INVOICE,
    payeeName: "Jane Doe",
    ptaPosition: "Teacher, Room 12",
    phone: "(415) 555-1234",
    checkDelivery: "pickup",
    address: "",
    cityStateZip: "",
    purpose: "2nd grade art supplies",
    event: "",
    donationCents: 500,
    items: Array.from({ length: itemCount }, (_, i) => ({
      description: `Item ${i + 1} supplies`,
      amountCents: 1000 * (i + 1) + 25,
      receipts: receiptsPerItem(i).map((fileId) => ({ fileId, name: `${fileId}.jpg`, mimeType: "image/jpeg" as const })),
      funding: "none",
    })),
  };
}

describe("winAnsi", () => {
  it("keeps Latin text and typographic punctuation, replaces the rest", () => {
    expect(winAnsi("Café – “quotes” … ok")).toBe("Café – “quotes” ... ok");
    expect(winAnsi("emoji 🎨 and 漢字")).toBe("emoji ? and ??");
  });
});

describe("buildPacket", () => {
  it("builds an unsigned preview: form page plus one page per receipt image", async () => {
    const input = request(2, (i) => [`r${i}`]);
    const files = new Map([["r0", await jpegReceipt("r0")], ["r1", await jpegReceipt("r1", 1800, 1200)]]);
    const packet = await buildPacket({ requestId: "PREVIEW", submittedAt: new Date(), request: input, requesterEmail: "jane@example.org", receiptFiles: files, signature: null, audit: null });
    expect(packet.pageCount).toBe(3);
    expect(packet.sha256).toMatch(/^[0-9a-f]{64}$/);
    const doc = await PDFDocument.load(packet.bytes);
    expect(doc.getForm().getFields()).toHaveLength(0); // flattened
    expect(doc.getTitle()).toBe("PTA reimbursement request PREVIEW");
  }, 30_000);

  it("keeps five items on one form page, copies PDF receipt pages, and ends with the audit page when signed", async () => {
    const input = request(5, (i) => (i === 4 ? ["pdf1"] : [`r${i}`]));
    const files = new Map<string, ReceiptFile>();
    for (let i = 0; i < 4; i++) files.set(`r${i}`, await jpegReceipt(`r${i}`, 600, 800));
    files.set("pdf1", await pdfReceipt("pdf1", 2));
    const packet = await buildPacket({
      requestId: "FY27-042",
      submittedAt: new Date("2026-10-14T22:00:00Z"),
      request: input,
      requesterEmail: "jane@example.org",
      receiptFiles: files,
      signature: { type: "typed", name: "Jane Doe" },
      audit: { requesterEmail: "jane@example.org", signInMethod: "One-time email link", signedInAt: new Date(), ip: "127.0.0.1", userAgent: "vitest", consentText: CONSENT_TEXT },
    });
    // 1 form + 4 images + 2 pdf pages + 1 audit
    expect(packet.pageCount).toBe(8);
  }, 30_000);

  it("lets the expenditures run over several form pages when there are many long items", async () => {
    const input = request(40, () => ["r0"]);
    input.items.forEach((item, i) => {
      item.description = `Item ${i + 1}: ` + "a long description of what was bought and why it was needed for the classroom ".repeat(2).trim();
    });
    const files = new Map([["r0", await jpegReceipt("r0", 300, 300)]]);
    const packet = await buildPacket({ requestId: "PREVIEW", submittedAt: new Date(), request: input, requesterEmail: "jane@example.org", receiptFiles: files, signature: null, audit: null });
    // 40 three-line items need more than one page; the receipts follow (40 pages, one per line).
    expect(packet.pageCount).toBeGreaterThan(41);
    expect(packet.pageCount).toBeLessThan(46);
  }, 60_000);

  it("places a drawn signature image", async () => {
    const png = await sharp({ create: { width: 400, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const input = request(1, () => ["r0"]);
    const files = new Map([["r0", await jpegReceipt("r0", 300, 300)]]);
    const packet = await buildPacket({
      requestId: "FY27-001",
      submittedAt: new Date(),
      request: input,
      requesterEmail: "jane@example.org",
      receiptFiles: files,
      signature: { type: "drawn", png: new Uint8Array(png) },
      audit: { requesterEmail: "jane@example.org", signInMethod: "One-time email link", signedInAt: new Date(), ip: "", userAgent: "", consentText: CONSENT_TEXT },
    });
    expect(packet.pageCount).toBe(3);
  }, 30_000);

  it("records where the VP/Chairman line landed, on the last form page", async () => {
    const files = new Map([["r0", await jpegReceipt("r0", 300, 300)]]);
    const short = await buildPacket({ requestId: "PREVIEW", submittedAt: new Date(), request: request(1, () => ["r0"]), requesterEmail: "jane@example.org", receiptFiles: files, signature: null, audit: null });
    expect(short.chairLine).toMatchObject({ page: 0, x: expect.closeTo(238.08, 1), width: expect.closeTo(300, 1) });
    const long = request(40, () => ["r0"]);
    long.items.forEach((item) => (item.description = "a long description of what was bought and why it was needed ".repeat(3).trim()));
    const many = await buildPacket({ requestId: "PREVIEW", submittedAt: new Date(), request: long, requesterEmail: "jane@example.org", receiptFiles: files, signature: null, audit: null });
    expect(many.chairLine.page).toBeGreaterThan(0);
    expect(many.chairLine.page).toBe(many.pageCount - 41); // the form pages, then 40 receipt pages
  }, 60_000);
});

describe("countersignPacket", () => {
  it("adds the chair's signature and a countersignature page to a copy, leaving the requester's file as it was", async () => {
    const files = new Map([["r0", await jpegReceipt("r0", 300, 300)]]);
    const input = { ...request(1, () => ["r0"]), event: "Fun Run" };
    const signed = await buildPacket({
      requestId: "FY27-042",
      submittedAt: new Date("2026-11-12T20:00:00Z"),
      request: input,
      requesterEmail: "jane@example.org",
      receiptFiles: files,
      signature: { type: "typed", name: "Jane Doe" },
      audit: { requesterEmail: "jane@example.org", signInMethod: "One-time email link", signedInAt: new Date(), ip: "", userAgent: "", consentText: CONSENT_TEXT },
    });
    const original = signed.bytes.slice();
    const base = {
      packet: signed.bytes,
      requesterSha256: signed.sha256,
      requestId: "FY27-042",
      chairLine: signed.chairLine,
      event: "Fun Run",
      payeeName: "Jane Doe",
      name: "Lillie Coit",
      signedAt: new Date("2026-11-14T18:00:00Z"),
      chairEmail: "lillie@example.org",
      linkSentAt: new Date("2026-11-12T20:00:00Z"),
      consentText: "I agree",
      note: "Water station",
    };
    const typed = await countersignPacket({ ...base, signature: { type: "typed", name: "Lillie Coit" } });
    expect(typed.pageCount).toBe(signed.pageCount + 1);
    // The record page and the footers call the chair the Budget Steward.
    for (const text of ["Budget Steward signature record", "Budget Steward, Fun Run", "Request FY27-042 - Budget Steward signature added"]) {
      expect(await pdfHasText(typed.bytes, text), text).toBe(true);
    }
    expect(await pdfHasText(typed.bytes, "Chair signature record")).toBe(false);
    expect(typed.sha256).not.toBe(signed.sha256);
    expect(signed.bytes).toEqual(original);
    expect((await PDFDocument.load(typed.bytes)).getPageCount()).toBe(signed.pageCount + 1);

    const png = await sharp({ create: { width: 400, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const drawn = await countersignPacket({ ...base, signature: { type: "drawn", png: new Uint8Array(png) } });
    expect(drawn.pageCount).toBe(signed.pageCount + 1);
  }, 30_000);

  it("keeps a long name and event within the line, leaving the signature room", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const line = { page: 0, x: 238, y: 100, width: 300, height: 20 };
    const name = "Christopher Alexander Montgomery-Wellington the Third of San Francisco";
    const event = "The Annual Miraloma Elementary Spring Carnival, Silent Auction and Community Picnic Fundraiser";
    const caption = chairCaption(font, line, name, "11/14/2026");
    expect(caption.endsWith("…, 11/14/2026")).toBe(true);
    for (const text of [caption, eventLabel(event)]) expect(font.widthOfTextAtSize(fitText(font, text, CHAIR_TEXT_SIZE, line.width * 0.45), CHAIR_TEXT_SIZE)).toBeLessThanOrEqual(line.width * 0.45);
    const area = signatureArea(font, line, [eventLabel(event), caption]);
    expect(area.width).toBeGreaterThan(line.width / 2 - 20);
    expect(area.x + area.width).toBeLessThanOrEqual(line.x + line.width * 0.55);
    expect(fitText(font, "Short", 7, 100)).toBe("Short");
  });
});

/** Whether `text` was drawn on one line somewhere in the PDF: the app draws it with the standard fonts, as a hex string, in a content stream. */
async function pdfHasText(bytes: Uint8Array, text: string): Promise<boolean> {
  const doc = await PDFDocument.load(bytes);
  const hex = Buffer.from(winAnsi(text), "latin1").toString("hex").toUpperCase();
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    // Content streams are unfiltered or Flate; images and fonts are skipped.
    const filter = object.dict.get(PDFName.of("Filter"));
    if (filter && filter !== PDFName.of("FlateDecode")) continue;
    const contents = object.getContents();
    const decoded = filter ? inflateSync(contents) : Buffer.from(contents);
    if (decoded.toString("latin1").toUpperCase().includes(hex)) return true;
  }
  return false;
}
