import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import type { MailMessage, RequestRow, UserRecord } from "@/server/adapters/types";
import { config } from "@/server/config";
import { recordPayment } from "@/server/ap/actions";
import { requesterStatusLabel } from "@/server/ap/mailed";
import { requestsCsv } from "@/server/ap/csv";
import { sha256 } from "@/server/hash";
import { lockTiming } from "@/server/requests/lock";
import { invoiceRefusal, MailingError } from "@/server/requests/mailing";
import { profileFrom } from "@/server/requests/profile";
import { resubmitRequest } from "@/server/requests/resubmit";
import { fo10Details, invoiceFlags, resendToSigners, signAsSigner } from "@/server/requests/signers";
import type { StoredRequest } from "@/server/requests/stored";
import { submitRequest } from "@/server/requests/submit";
import { invoiceLine, invoiceRowCells, isOverdue, requesterLabel, requesterNameOf, sameInvoice, vendorProblems, type VendorFields } from "@/lib/invoice";
import { paymentLabel, requestInputSchema, type RequestInput } from "@/lib/request-schema";
import { apRow, jpeg, ME, NOT_INVOICE, request, session, teacher, world } from "./support";

const COIT = "coit@example.org";
const NORTON = "norton@example.org";
const ALIOTO = "alioto@example.org";
const ACCOUNTS = ["Bill pay checking ••1234", "Reserve ••9876"];
const payer: UserRecord = { ...teacher, invoice_payments: "yes" };

const VENDOR = {
  vendorName: "Bay Bus Co.",
  address: "500 Market St Ste 200",
  cityStateZip: "San Francisco, CA 94105",
  phone: "(415) 555-0142",
  vendorEmail: "billing@baybus.example",
  invoiceNumber: "1042",
  dueDate: "2026-12-18",
  requesterNote: "Vendor asked to be paid by ACH",
};

/** Pat asks the PTA to pay Bay Bus Co. $850.00 for the field trip, with the invoice as file `fileId`. */
const invoice = (fileId = "invoice-file-1", extra: Partial<RequestInput> = {}): RequestInput => ({
  ...NOT_INVOICE,
  kind: "invoice",
  payeeName: "Pat Teacher",
  ptaPosition: "Teacher, Room 12",
  checkDelivery: "",
  purpose: "Field trip bus",
  event: "",
  donationCents: 0,
  items: [{ description: "anything", amountCents: 85000, receipts: [{ fileId, name: "invoice.pdf", mimeType: "image/jpeg" }], funding: "none" }],
  ...VENDOR,
  ...extra,
});

function linkIn(mail: MailMessage): { requestId: string; token: string } {
  const match = mail.text.match(/\/signers\/([^?\s]+)\?t=(\S+)/);
  if (!match) throw new Error(`no signer link in: ${mail.text}`);
  return { requestId: decodeURIComponent(match[1]), token: decodeURIComponent(match[2]) };
}

const saved = { ...config };
const settle = lockTiming.settleMs;
beforeEach(() => {
  config.checkSigners = [COIT, NORTON, ALIOTO];
  config.billPayAccounts = [...ACCOUNTS];
  config.invoicePayments = "pilot";
  config.sendPacketsTo = "requester";
  lockTiming.settleMs = 0;
});
afterEach(() => {
  Object.assign(config, saved);
  lockTiming.settleMs = settle;
});

describe("the invoice request", () => {
  it("fills in what an invoice doesn't ask: no check delivery, no donation, and the line's description", () => {
    const parsed = requestInputSchema.parse({ ...invoice(), checkDelivery: "mailbox", donationCents: 500, vendorName: "  Bay  Bus Co. " });
    expect(parsed).toMatchObject({ kind: "invoice", checkDelivery: "", donationCents: 0, vendorName: "Bay Bus Co.", phone: "(415) 555-0142" });
    expect(parsed.items[0].description).toBe("Invoice 1042 from Bay Bus Co.");
    expect(paymentLabel(parsed)).toBe("Payment: invoice, by bill pay or ACH, with an FO10");
  });

  it("needs the vendor's name and address, and exactly one line", () => {
    const issues = (input: object) => requestInputSchema.safeParse({ ...invoice(), ...input }).error?.issues.map((i) => i.message) ?? [];
    expect(issues({})).toEqual([]);
    expect(issues({ vendorName: "" }).join(" ")).toContain("vendor's name");
    expect(issues({ address: "" }).length).toBeGreaterThan(0);
    expect(issues({ cityStateZip: "San Francisco, CA" }).join(" ")).toContain("ZIP");
    expect(issues({ items: [...invoice().items, ...invoice("invoice-file-2").items] }).length).toBeGreaterThan(0);
    // The vendor's phone and email, the invoice number and the due date are optional.
    expect(issues({ phone: "", vendorEmail: "", invoiceNumber: "", dueDate: "" })).toEqual([]);
  });

  it("takes a vendor without a phone, but not half of one, and still needs a requester's", () => {
    const parse = (input: object) => requestInputSchema.safeParse({ ...invoice(), ...input });
    expect(parse({ phone: "   " }).data?.phone).toBe("");
    for (const phone of ["555-014", "n/a"]) expect(parse({ phone }).error?.issues.map((i) => i.message)).toEqual([expect.stringContaining("or leave it blank")]);
    const own = { ...invoice(), ...NOT_INVOICE, checkDelivery: "mailbox" };
    expect(requestInputSchema.safeParse(own).success).toBe(true);
    expect(requestInputSchema.safeParse({ ...own, phone: "" }).error?.issues.map((i) => i.path.join("."))).toEqual(["phone"]);
  });

  it("refuses too-long or unprintable vendor details rather than shrinking them", () => {
    const fields = (extra: Partial<VendorFields>): VendorFields => ({ ...VENDOR, ...extra });
    expect(vendorProblems(fields({}))).toEqual({});
    expect(vendorProblems(fields({ vendorName: "B".repeat(61) })).vendorName).toContain("60");
    expect(vendorProblems(fields({ vendorName: "Bay Bus ☃" })).vendorName).toBeTruthy();
    expect(vendorProblems(fields({ invoiceNumber: "1".repeat(21) })).invoiceNumber).toContain("20");
    expect(vendorProblems(fields({ invoiceNumber: "INV:1042" })).invoiceNumber).toBeTruthy();
    expect(vendorProblems(fields({ address: "1234 Extraordinarily Long Boulevard Name Apt 5" })).address).toContain("40 characters");
    expect(vendorProblems(fields({ vendorEmail: "billing at baybus" })).vendorEmail).toBeTruthy();
    expect(vendorProblems(fields({ requesterNote: "n".repeat(301) })).requesterNote).toContain("300");
  });

  it("blanks the invoice's fields on a reimbursement", () => {
    const parsed = requestInputSchema.parse({ ...request(["receipt-1"]), vendorName: "Bay Bus Co.", invoiceNumber: "1042", requesterNote: "hi" });
    expect(parsed).toMatchObject({ kind: "reimbursement", vendorName: "", invoiceNumber: "", requesterNote: "" });
  });

  it("names the invoice on the form's one line, with or without a number", () => {
    expect(invoiceLine({ vendorName: "Bay Bus Co.", invoiceNumber: " 1042 " })).toBe("Invoice 1042 from Bay Bus Co.");
    expect(invoiceLine({ vendorName: "Bay Bus Co.", invoiceNumber: "" })).toBe("Invoice from Bay Bus Co.");
  });

  it("says a due date is overdue only once it has passed", () => {
    expect(isOverdue("2026-12-18", "2026-12-18")).toBe(false);
    expect(isOverdue("2026-12-18", "2026-12-19")).toBe(true);
    expect(isOverdue("", "2026-12-19")).toBe(false);
  });
});

describe("who is offered invoices", () => {
  it("follows the account's invoice_payments cell, INVOICE_PAYMENTS and the signer settings", () => {
    expect(invoiceRefusal({ email: ME, invoice_payments: "" })).toBe("not-switched-on");
    expect(invoiceRefusal({ email: ME, invoice_payments: "Yes" })).toBeNull();
    config.invoicePayments = "everyone";
    expect(invoiceRefusal({ email: ME, invoice_payments: "" })).toBeNull();
    expect(invoiceRefusal({ email: ME, invoice_payments: "no" })).toBe("not-switched-on");
    config.invoicePayments = "off";
    expect(invoiceRefusal({ email: ME, invoice_payments: "yes" })).toBe("off");
    config.invoicePayments = "pilot";
    config.checkSigners = [];
    expect(invoiceRefusal({ email: ME, invoice_payments: "yes" })).toBe("not-set-up");
    config.checkSigners = [COIT, NORTON];
    expect(invoiceRefusal({ email: COIT, invoice_payments: "yes" })).toBe("too-few-signers");
  });

  it("refuses an invoice from an account invoices aren't switched on for, reading the row at signing", async () => {
    const w = world();
    w.files.add("invoice-file-1", ME, await jpeg());
    const sent = submitRequest(
      { request: invoice(), signature: { type: "typed", name: "Pat Teacher" }, session: session(teacher), ip: "127.0.0.1", userAgent: "vitest", linkBase: "https://portal.example" },
      w.adapters,
    );
    await expect(sent).rejects.toBeInstanceOf(MailingError);
    await expect(sent).rejects.toThrow("Paying an invoice through the portal isn't available");
    expect(w.log.rows).toEqual([]);
  });
});

describe("the form's memory", () => {
  it("carries the name and position over from an invoice, but never the vendor's phone or address", () => {
    const own = apRow({ request_id: "FY27-001", submitted_at: "2026-10-01T00:00:00Z", payee_name: "Pat Teacher", pta_position: "Teacher", phone: "(415) 555-1234", check_delivery: "mail", address: "1 Home St", city_zip: "San Francisco, CA 94127" });
    const paid = apRow({
      request_id: "FY27-002",
      submitted_at: "2026-11-01T00:00:00Z",
      kind: "invoice",
      payee_name: "Bay Bus Co.",
      requester_name: "Pat Q. Teacher",
      pta_position: "Teacher, Room 12",
      phone: "(415) 555-0142",
      check_delivery: "",
      address: VENDOR.address,
      city_zip: VENDOR.cityStateZip,
    });
    expect(profileFrom([own, paid], true)).toEqual({
      payeeName: "Pat Q. Teacher",
      ptaPosition: "Teacher, Room 12",
      phone: "(415) 555-1234",
      checkDelivery: "mail",
      address: "1 Home St",
      cityStateZip: "San Francisco, CA 94127",
    });
    // With only invoices, nothing of the vendor's is offered as the requester's own.
    expect(profileFrom([paid], true)).toMatchObject({ payeeName: "Pat Q. Teacher", phone: "", checkDelivery: "mailbox", address: "" });
    expect(requesterNameOf(paid)).toBe("Pat Q. Teacher");
    expect(requesterNameOf(own)).toBe("Pat Teacher");
    // A requester_name cleared in the Sheet never turns the vendor into the requester.
    const cleared = { ...paid, requester_email: ME, requester_name: "" };
    expect(requesterNameOf(cleared)).toBe("");
    expect(requesterLabel(cleared)).toBe(ME);
    expect(profileFrom([cleared], true)).toMatchObject({ payeeName: "", phone: "", address: "" });
  });

  it("shows the requester Payment set up, not Check written, for an invoice or a check mailed by bill pay", () => {
    const written = { status: "Check written", check_number: "4821", request_file_id: "json-1", signers_step: "Signed" } as const;
    expect(requesterStatusLabel(apRow({ ...written, kind: "invoice" }))).toBe("Payment set up");
    expect(requesterStatusLabel(apRow({ ...written, check_delivery: "mail" }))).toBe("Payment set up");
    expect(requesterStatusLabel(apRow({ ...written, check_delivery: "mailbox" }))).toBe("Check written");
    expect(requesterStatusLabel(apRow({ status: "Awaiting chair", kind: "invoice" }))).toBe("Awaiting Budget Steward");
  });

  it("finds the requester's other requests for the same invoice, ignoring case and punctuation, but not returned ones", () => {
    const rows = [
      apRow({ request_id: "FY27-031", kind: "invoice", payee_name: "BAY BUS CO", invoice_number: "1042", status: "Paid" }),
      apRow({ request_id: "FY27-032", kind: "invoice", payee_name: "Bay Bus Co.", invoice_number: "1042", status: "Returned" }),
      apRow({ request_id: "FY27-033", kind: "invoice", payee_name: "Bay Bus Co.", invoice_number: "1043" }),
      apRow({ request_id: "FY27-034", payee_name: "Bay Bus Co.", invoice_number: "1042" }),
    ];
    const cells = invoiceRowCells(rows);
    // Only invoices, and only the cells the check reads, go to the browser.
    expect(cells.map((r) => r.request_id)).toEqual(["FY27-031", "FY27-032", "FY27-033"]);
    expect(Object.keys(cells[0]).sort()).toEqual(["invoice_number", "kind", "payee_name", "request_id", "status"]);
    expect(sameInvoice(cells, { vendorName: "Bay Bus Co.", invoiceNumber: " 1042" }, "").map((r) => r.request_id)).toEqual(["FY27-031"]);
    expect(sameInvoice(cells, { vendorName: "Bay Bus Co.", invoiceNumber: "1042" }, "FY27-031")).toEqual([]);
    expect(sameInvoice(cells, { vendorName: "Bay Bus Co.", invoiceNumber: "" }, "")).toEqual([]);
  });
});

describe("paying an invoice", () => {
  async function setup(user: UserRecord = payer) {
    const w = world();
    w.files.add("invoice-file-1", user.email, await jpeg());
    // The route parses the request before it gets here, so the tests do too.
    const submit = (input: RequestInput = invoice()) =>
      submitRequest({ request: requestInputSchema.parse(input), signature: { type: "typed", name: "Pat Teacher" }, session: session(user), ip: "127.0.0.1", userAgent: "vitest", linkBase: "https://portal.example" }, w.adapters);
    const sign = (link: { requestId: string; token: string }, name: string, slot: 1 | 2 = 1) =>
      signAsSigner(
        {
          ...link,
          slot,
          version: 1,
          name,
          signature: { type: "typed", name },
          note: "",
          budgetAccount: "Field trips",
          paymentAccount: ACCOUNTS[0],
          ip: "10.0.0.9",
          userAgent: "vitest",
          linkBase: "https://portal.example",
        },
        w.adapters,
      );
    return { ...w, submit, sign };
  }

  it("records the vendor as the payee and the requester by name, and sends it to every check signer, never AP", async () => {
    const { submit, log, mailer } = await setup();
    const result = await submit();
    expect(log.rows[0]).toMatchObject({
      kind: "invoice",
      status: "Awaiting signers",
      payee_name: "Bay Bus Co.",
      requester_name: "Pat Teacher",
      check_delivery: "",
      address: VENDOR.address,
      city_zip: VENDOR.cityStateZip,
      vendor_email: VENDOR.vendorEmail,
      invoice_number: "1042",
      due_date: "2026-12-18",
      requester_note: VENDOR.requesterNote,
      reimbursement_claimed: "850.00",
    });
    expect(mailer.to(config.apEmail)).toEqual([]);
    const [toCoit] = mailer.to(COIT);
    expect(toCoit.subject).toBe(`Please authorize: invoice from Bay Bus Co., $850.00 (${result.requestId})`);
    expect(toCoit.text).toContain("1. Invoice 1042 from Bay Bus Co. - $850.00");
    expect(toCoit.text).toContain(VENDOR.requesterNote);
    expect(toCoit.text).toContain(`Vendor phone: ${VENDOR.phone}`);
    expect(toCoit.text).toContain("The PTA hasn't paid Bay Bus Co. through the portal before.");
    expect(mailer.to(NORTON)).toHaveLength(1);
    expect(mailer.to(ALIOTO)).toHaveLength(1);
  }, 30_000);

  it("flags another requester's request for the same invoice in the first email and in a resend", async () => {
    const { submit, log, mailer, adapters } = await setup();
    // Someone else's request for the same invoice, already paid.
    log.rows.push(
      apRow({ request_id: "FY27-000", requester_email: "someone@example.org", submitted_at: "2026-10-01T00:00:00Z", kind: "invoice", status: "Paid", signers_step: "Signed", payee_name: "Bay Bus Co.", address: VENDOR.address, city_zip: VENDOR.cityStateZip, invoice_number: "1042" }),
    );
    const { requestId } = await submit();
    const flagged = ["Invoice 1042 from Bay Bus Co. is also on FY27-000."];
    const flagsIn = (mail: MailMessage) => flagged.concat("The PTA hasn't paid Bay Bus Co. through the portal before.").filter((flag) => mail.text.includes(flag));
    expect(flagsIn(mailer.to(COIT)[0])).toEqual(flagged);
    mailer.sent = [];
    // A day later the requester resends to everyone; the reminder flags what the first email did.
    await resendToSigners({ requestId, requesterEmail: ME, linkBase: "https://portal.example", now: new Date(Date.now() + 25 * 3_600_000) }, adapters);
    expect(mailer.to(COIT)[0].subject).toMatch(/^Reminder: please authorize: invoice from Bay Bus Co./);
    expect(flagsIn(mailer.to(COIT)[0])).toEqual(flagged);
  }, 30_000);

  it("won't let a signer sign under the vendor's name or the requester's", async () => {
    const { submit, sign, mailer } = await setup();
    await submit();
    const link = linkIn(mailer.to(COIT)[0]);
    await expect(sign(link, "bay bus co")).rejects.toThrow("You can't authorize a payment to yourself.");
    await expect(sign(link, "Pat Teacher")).rejects.toThrow("You can't authorize a payment to yourself.");
  }, 30_000);

  it("after two signatures, goes to AP with the vendor to pay and the warning about bank details", async () => {
    const { submit, sign, mailer, log, files } = await setup();
    const { requestId } = await submit();
    await sign(linkIn(mailer.to(COIT)[0]), "Lillie Coit");
    await sign(linkIn(mailer.to(NORTON).at(-1)!), "Emperor Norton", 2);
    expect(log.rows[0]).toMatchObject({ status: "Submitted", signers_step: "Signed" });
    // The FO10, every page of the packet, and one authorization page, even with the invoice's extra row and a Budget Account the first signer filled in.
    const authorized = await PDFDocument.load(files.files.get(log.rows[0].authorized_pdf_file_id)!.bytes);
    const packet = await PDFDocument.load(files.files.get(log.rows[0].pdf_file_id)!.bytes);
    expect(authorized.getPageCount()).toBe(packet.getPageCount() + 2);
    const [toAp] = mailer.to(config.apEmail);
    expect(toAp.subject).toContain("invoice");
    expect(toAp.subject).toContain("Bay Bus Co.");
    expect(toAp.text).toContain("Pay only the vendor and amount on the signed FO10.");
    expect(toAp.text).toContain(`/ap/${requestId}`);
    expect(mailer.to(ME).at(-1)!.text).toContain("Bay Bus Co.");
  }, 60_000);

  it("fills the FO10 with the invoice as the reason and the requester as who asked", async () => {
    const { submit, log, files } = await setup();
    await submit();
    const row = log.rows[0];
    const stored = JSON.parse(new TextDecoder().decode(files.files.get(row.request_file_id)!.bytes)) as StoredRequest;
    const details = fo10Details(row, stored, { budgetAccount: "Field trips", paymentAccount: ACCOUNTS[0] });
    expect(details.reason).toContain("1042");
    expect(details.reason).toContain(row.request_id);
    expect(details.requestedBy).toContain("Pat Teacher");
  }, 30_000);

  it("goes all the way to AP without the vendor's phone, leaving it out of the emails and the FO10", async () => {
    const { submit, sign, mailer, log, files } = await setup();
    await submit(invoice("invoice-file-1", { phone: "" }));
    expect(log.rows[0].phone).toBe("");
    const stored = JSON.parse(new TextDecoder().decode(files.files.get(log.rows[0].request_file_id)!.bytes)) as StoredRequest;
    expect(fo10Details(log.rows[0], stored, { budgetAccount: "Field trips", paymentAccount: ACCOUNTS[0] }).phone).toBe("");
    await sign(linkIn(mailer.to(COIT)[0]), "Lillie Coit");
    await sign(linkIn(mailer.to(NORTON).at(-1)!), "Emperor Norton", 2);
    expect(log.rows[0]).toMatchObject({ status: "Submitted", signers_step: "Signed" });
    for (const mail of [mailer.to(COIT)[0], mailer.to(config.apEmail)[0]]) {
      expect(mail.text).toContain("Vendor address: ");
      expect(mail.text).not.toContain("Vendor phone");
    }
  }, 60_000);

  it("won't let a fix change who the PTA is paying", async () => {
    const { submit, log, adapters } = await setup();
    const { requestId } = await submit();
    await log.update(requestId, { status: "Returned", signers_step: "Sent back", returned_note: "Wrong amount" });
    const fix = resubmitRequest(
      {
        request: { ...request(["invoice-file-1"]), checkDelivery: "mailbox" },
        requestId,
        version: 1,
        signature: { type: "typed", name: "Pat Teacher" },
        session: session(payer),
        ip: "127.0.0.1",
        userAgent: "vitest",
        linkBase: "https://portal.example",
      },
      adapters,
    );
    await expect(fix).rejects.toThrow("A fix can't change who the PTA is paying.");
  }, 30_000);
});

describe("the invoice flags", () => {
  const row = { request_id: "FY27-043", submitted_at: "2026-11-10T00:00:00Z", requester_email: ME };
  const paidBefore = (extra: Partial<RequestRow> = {}) =>
    apRow({
      request_id: "FY27-020",
      submitted_at: "2026-10-01T00:00:00Z",
      requester_email: "someone@example.org",
      kind: "invoice",
      status: "Paid",
      signers_step: "Signed",
      payee_name: "Bay Bus Co",
      address: VENDOR.address,
      city_zip: VENDOR.cityStateZip,
      invoice_number: "998",
      ...extra,
    });
  const req = invoice();

  it("flags a vendor the PTA hasn't paid before, and is quiet once one went through", () => {
    expect(invoiceFlags(row, req, [])).toEqual(["The PTA hasn't paid Bay Bus Co. through the portal before."]);
    expect(invoiceFlags(row, req, [paidBefore()])).toEqual([]);
    // One that was sent back doesn't make the vendor familiar.
    expect(invoiceFlags(row, req, [paidBefore({ status: "Returned", signers_step: "Sent back" })])).toEqual(["The PTA hasn't paid Bay Bus Co. through the portal before."]);
  });

  it("flags a changed address, the same invoice on another request, and a vendor that is the requester", () => {
    const moved = paidBefore({ address: "1 Drop Box Way", city_zip: "Oakland, CA 94601" });
    expect(invoiceFlags(row, req, [moved])).toEqual(["Bay Bus Co.'s address differs from its last invoice that went through (FY27-020)."]);
    const twice = paidBefore({ request_id: "FY27-031", invoice_number: "1042" });
    expect(invoiceFlags(row, req, [twice])).toEqual(["Invoice 1042 from Bay Bus Co. is also on FY27-031."]);
    expect(invoiceFlags(row, { ...req, vendorName: "Pat Teacher" }, [])).toContain("The vendor's name or email matches the requester's.");
    expect(invoiceFlags(row, { ...req, vendorEmail: ME.toUpperCase() }, [paidBefore()])).toEqual(["The vendor's name or email matches the requester's."]);
  });
});

describe("AP and invoices", () => {
  const packet = new TextEncoder().encode("the authorized packet");
  const stored: StoredRequest = {
    requestId: "FY27-001",
    version: 1,
    submittedAt: "2026-11-01T17:00:00.000Z",
    requesterEmail: ME,
    request: requestInputSchema.parse(invoice("invoice-file-1")),
    packet: { sha256: sha256(packet), pageCount: 2, chairLine: { page: 0, x: 0, y: 0, width: 1, height: 1 } },
  };

  it("the Paid email names the invoice and the vendor as signed, never the Sheet's", async () => {
    const w = world();
    w.log.rows.push(
      apRow({
        requester_email: ME,
        kind: "invoice",
        payee_name: "Bay Bus Company (edited)",
        requester_name: "Pat Teacher",
        reimbursement_claimed: "850.00",
        budget_category: "Field trips",
        request_file_id: "json-1",
        pdf_sha256: sha256(packet),
        signers_step: "Signed",
        invoice_number: "1042",
      }),
    );
    w.files.add("json-1", "app", new TextEncoder().encode(JSON.stringify(stored)));
    await recordPayment({ requestId: "FY27-001", by: "treasurer@example.org", now: new Date("2026-11-21T20:00:00.000Z"), checkNumber: "ACH-77", checkDate: "2026-11-20", sent: true }, w.adapters);
    const [paid] = w.mailer.sent;
    expect(paid.text).toContain("The PTA paid invoice 1042 from Bay Bus Co., $850.00");
    expect(paid.text).toContain("ACH-77");
    expect(paid.text).not.toContain("(edited)");
  });

  it("the CSV export has the invoice's columns", () => {
    const csv = requestsCsv([apRow({ kind: "invoice", payee_name: "Bay Bus Co.", requester_name: "Pat Teacher", invoice_number: "1042", due_date: "2026-12-18" })]);
    const [header, line] = csv.trim().split(/\r?\n/);
    for (const col of ["kind", "requester_name", "invoice_number", "due_date"]) expect(header).toContain(col);
    expect(line).toContain("invoice");
    expect(line).toContain("Pat Teacher");
    expect(line).toContain("2026-12-18");
  });
});
