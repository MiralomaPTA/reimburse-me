"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LEGACY_DRAFT_KEY, readDraft, removeDraft, writeDraft } from "@/lib/draft";
import { afterSigning, chairRouting, findEvent, guessEvents, type FormEvent } from "@/lib/events";
import { ADDRESS_MAX, addressProblems, formatAddress } from "@/lib/mailing";
import { INVOICE_NUMBER_MAX, invoiceLine, REQUESTER_NOTE_MAX, sameInvoice, VENDOR_NAME_MAX, vendorProblems, type InvoiceRowCells } from "@/lib/invoice";
import { formatMoney, moneyPlain, parseMoney } from "@/lib/money";
import { DEFAULT_POSITION, GRADE_LABELS, otherPosition, parseTeacherPosition, teacherPosition } from "@/lib/pta-position";
import { DESCRIPTION_MAX, fundingSplit, type FundingShare, type RequestInput } from "@/lib/request-schema";
import { uploadReceipt } from "@/lib/upload-client";
import type { PacketRecipient } from "@/server/config";
import type { FundingOptions, StipendStatus } from "@/server/requests/stipends";
import type { Profile } from "@/server/requests/profile";
import { MailtoLink } from "@/components/MailtoLink";
import { PdfPreview } from "@/components/PdfPreview";
import { ReceiptUpload, type ReceiptState } from "@/components/ReceiptUpload";
import { SignaturePad, type SignaturePadHandle } from "@/components/SignaturePad";
import { stipendLeft } from "@/components/StipendSummary";

interface ItemState {
  key: string;
  description: string;
  amount: string;
  receipts: ReceiptState[];
  /** A choice's id ("classroom", "grade:2", "none"), or "" until the requester picks; only asked when they have stipends. */
  funding: string;
}

/** Who is filling the form in, as far as the "about you" fields care. */
export interface Requester {
  /** Teachers are asked for grade and room instead of a free-text position. */
  teacher: boolean;
  /** The grades on their Users row as the form shows them ("2nd", "1st/2nd"), or "" when it names none. */
  grade: string;
}

interface FormState {
  payeeName: string;
  /** Non-teachers only; teachers build theirs from `grade` and `room`. */
  ptaPosition: string;
  grade: string;
  room: string;
  phone: string;
  checkDelivery: "pickup" | "mailbox" | "mail";
  /** Kept while another choice is picked, so switching back to mail doesn't mean typing it again. */
  address: string;
  cityStateZip: string;
  purpose: string;
  /** The event picked by hand ("" for "Not for an event"), or null to go by the guess from the description. */
  event: string | null;
  items: ItemState[];
  donation: string;
  /**
   * Who the PTA pays: "me", a reimbursement, or "vendor", an invoice. Only
   * asked of accounts invoices are switched on for. Each answer keeps what was
   * typed for it while the other is picked: the vendor's fields and the
   * invoice's one line here, the receipts and check delivery above.
   */
  payee: "me" | "vendor";
  vendorName: string;
  vendorAddress: string;
  vendorCityStateZip: string;
  vendorPhone: string;
  vendorEmail: string;
  invoiceNumber: string;
  /** YYYY-MM-DD, or blank. */
  dueDate: string;
  /** For the check signers and AP; on neither form. */
  note: string;
  /** The invoice's one line: its amount, the invoice's files and the stipend it's paid from. Its description is filled in. */
  invoice: ItemState;
}

/** The fields only an invoice has, blank. */
const noInvoice = () => ({
  payee: "me" as const,
  vendorName: "",
  vendorAddress: "",
  vendorCityStateZip: "",
  vendorPhone: "",
  vendorEmail: "",
  invoiceNumber: "",
  dueDate: "",
  note: "",
  invoice: newItem(),
});

/**
 * Drafts saved before the stipend was chosen per line kept one choice for the whole request,
 * drafts from before pickup replaced mailing may still say "mail", and drafts from before
 * teachers were asked for grade and room have neither.
 */
type SavedForm = Omit<FormState, "checkDelivery" | "grade" | "room" | "event" | "address" | "cityStateZip" | keyof ReturnType<typeof noInvoice>> &
  Partial<Omit<ReturnType<typeof noInvoice>, "payee">> & {
  payee?: string;
  checkDelivery?: string;
  address?: string;
  cityStateZip?: string;
  event?: string | null;
  grade?: string;
  room?: string;
  funding?: string;
  items: (Omit<ItemState, "funding"> & { funding?: string })[];
};

const INVOICES_GONE = "Paying an invoice through the portal isn't available for your account right now.";
const CHOOSE_ME = 'Choose "Me, for something I bought" if you paid it yourself.';
const CONSENT_LABEL = "I agree to sign this reimbursement request electronically and certify the expenses and receipts are accurate.";
const INVOICE_CONSENT_LABEL = "I agree to sign this request for payment electronically and certify the invoice is for the PTA, hasn't been paid, and matches the vendor's details I entered.";

const newKey = () => Math.random().toString(36).slice(2, 10);
/** A new line takes the stipend of the line before it, so a request from one stipend is chosen once. */
const newItem = (funding = ""): ItemState => ({ key: newKey(), description: "", amount: "", receipts: [], funding });
/**
 * The "about you" fields from the last request. A teacher's grade and room come
 * back out of the position line they built last time, or start from their Users
 * row; a position that was only the default is left blank again.
 */
const emptyForm = (profile: Profile | null, requester: Requester, payee: FormState["payee"] = "me"): FormState => {
  const last = profile && requester.teacher ? parseTeacherPosition(profile.ptaPosition) : null;
  const position = profile?.ptaPosition ?? "";
  return {
    payeeName: profile?.payeeName ?? "",
    ptaPosition: requester.teacher || position === DEFAULT_POSITION ? "" : position,
    grade: last?.grade ?? requester.grade,
    room: last?.room ?? "",
    phone: profile?.phone ?? "",
    checkDelivery: profile?.checkDelivery ?? "mailbox",
    address: profile?.address ?? "",
    cityStateZip: profile?.cityStateZip ?? "",
    purpose: "",
    event: null,
    items: [newItem()],
    donation: "",
    ...noInvoice(),
    payee,
  };
};

/** A returned request being fixed and signed again: which version the form starts from, and why it came back. */
export interface FixInfo {
  requestId: string;
  /** The version the form is filled in from; signing makes the next one. */
  version: number;
  /** Who sent it back, in words ("the Fun Run Budget Steward (lillie@example.org)"), and their note. */
  by: string;
  note: string;
  /** The request as that version was signed. */
  request: RequestInput;
}

/**
 * The form filled in with a request exactly as it was signed, receipts
 * included (they're already in Drive, and its next version may use them
 * again). The event counts as picked by hand, so the guess from the
 * description doesn't change it.
 */
function formFromRequest(request: RequestInput, requester: Requester): FormState {
  const teacher = requester.teacher ? parseTeacherPosition(request.ptaPosition) : null;
  const lines = request.items.map((item) => ({
    key: newKey(),
    description: item.description,
    amount: moneyPlain(item.amountCents),
    receipts: item.receipts.map((r) => ({ key: newKey(), fileId: r.fileId, name: r.name, mimeType: r.mimeType, size: 0, status: "done" as const, progress: 1 })),
    funding: item.funding,
  }));
  if (request.kind === "invoice") {
    // The vendor's phone and address are the request's; the requester's own aren't on it.
    return {
      payeeName: request.payeeName,
      ptaPosition: requester.teacher || request.ptaPosition === DEFAULT_POSITION ? "" : request.ptaPosition,
      grade: teacher?.grade ?? requester.grade,
      room: teacher?.room ?? "",
      phone: "",
      checkDelivery: "mailbox",
      address: "",
      cityStateZip: "",
      purpose: request.purpose,
      event: request.event,
      items: [newItem()],
      donation: "",
      payee: "vendor",
      vendorName: request.vendorName,
      vendorAddress: request.address,
      vendorCityStateZip: request.cityStateZip,
      vendorPhone: request.phone,
      vendorEmail: request.vendorEmail,
      invoiceNumber: request.invoiceNumber,
      dueDate: request.dueDate,
      note: request.requesterNote,
      invoice: lines[0] ?? newItem(),
    };
  }
  return {
    payeeName: request.payeeName,
    ptaPosition: requester.teacher || request.ptaPosition === DEFAULT_POSITION ? "" : request.ptaPosition,
    grade: teacher?.grade ?? requester.grade,
    room: teacher?.room ?? "",
    phone: request.phone,
    checkDelivery: request.checkDelivery || "mailbox",
    address: request.address,
    cityStateZip: request.cityStateZip,
    purpose: request.purpose,
    event: request.event,
    items: lines,
    donation: request.donationCents > 0 ? moneyPlain(request.donationCents) : "",
    ...noInvoice(),
  };
}

/** Where a fix keeps its draft: the request and the version it was filled in from. */
const fixScope = (fix: FixInfo | undefined) => (fix ? `${fix.requestId}:v${fix.version}` : "");

function loadDraft(email: string, requester: Requester, scope = ""): FormState | null {
  try {
    // A pre-v2 draft can't be attributed to anyone, so it is dropped rather than resumed.
    localStorage.removeItem(LEGACY_DRAFT_KEY);
    const raw = readDraft(email, scope);
    if (!raw) return null;
    const { funding: legacyFunding, ...draft } = JSON.parse(raw) as SavedForm;
    // Only finished uploads survive a reload; anything mid-flight is dropped.
    const finished = (item: Omit<ItemState, "funding"> & { funding?: string }): ItemState => ({
      ...item,
      receipts: item.receipts.filter((r) => r.status === "done" && r.fileId),
      funding: item.funding ?? legacyFunding ?? "",
    });
    const items: ItemState[] = draft.items.map(finished);
    // Drafts from before invoices have none of an invoice's fields.
    const blank = noInvoice();
    return {
      ...blank,
      ...draft,
      payee: draft.payee === "vendor" ? "vendor" : "me",
      invoice: draft.invoice ? finished(draft.invoice) : blank.invoice,
      grade: draft.grade ?? requester.grade,
      room: draft.room ?? "",
      event: draft.event ?? null,
      // A draft from before pickup replaced mailing also says "mail"; either way, the form asks again if mailing isn't offered now.
      checkDelivery: draft.checkDelivery === "mailbox" ? "mailbox" : draft.checkDelivery === "mail" ? "mail" : "pickup",
      address: draft.address ?? "",
      cityStateZip: draft.cityStateZip ?? "",
      items: items.length > 0 ? items : [newItem()],
    };
  } catch {
    return null;
  }
}

/** `form` with `change` made to the line `key`: one of the receipts' lines, or the invoice's. */
const changeLine = (form: FormState, key: string, change: (item: ItemState) => ItemState): FormState =>
  form.invoice.key === key ? { ...form, invoice: change(form.invoice) } : { ...form, items: form.items.map((item) => (item.key === key ? change(item) : item)) };

/**
 * The texts the event is guessed from: the purpose and every line's
 * description, or for an invoice the purpose alone. The receipts' lines kept
 * while the vendor is chosen aren't part of the invoice.
 */
const describedIn = (form: FormState) => (form.payee === "vendor" ? [form.purpose] : [form.purpose, ...form.items.map((item) => item.description)]);

/**
 * The event the request is for: the one picked by hand, else the one event
 * the description names. Several named, or none: "Not for an event" until
 * the requester picks.
 */
function chosenEvent(form: FormState, events: FormEvent[]): { event: string; guessed: string[] } {
  const guessed = events.length > 0 ? guessEvents(describedIn(form), events) : [];
  if (form.event !== null) return { event: form.event, guessed };
  return { event: guessed.length === 1 ? guessed[0] : "", guessed };
}

/** "Bay Bus Co. $850.00": who an invoice pays, and how much. */
const payVendor = (input: RequestInput) => `${input.vendorName} ${formatMoney(input.items.reduce((sum, item) => sum + item.amountCents, 0))}`;

/** The preview step's line about what happens after signing; null when it's the same as always. */
function afterSigningPreview(input: RequestInput, events: FormEvent[], email: string): string | null {
  const invoice = input.kind === "invoice";
  if (input.checkDelivery !== "mail" && !invoice) return afterSigning(input.event, events, email);
  const event = findEvent(events, input.event);
  const routing = event ? chairRouting(event, email) : null;
  const mailTo = invoice ? `Then the PTA pays ${payVendor(input)}.` : `Then the PTA's bank mails your check to ${formatAddress(input)}.`;
  if (event && routing?.step === "Waiting") return `After you sign, this goes to the ${event.name} Budget Steward to sign, then to two of the PTA's check signers. ${mailTo}`;
  return `After you sign, two of the PTA's check signers approve the payment. ${mailTo}`;
}

/** Converts form state to the API payload, collecting user-facing problems. */
function toRequestInput(
  form: FormState,
  stipends: StipendStatus[],
  requester: Requester,
  events: FormEvent[],
  mailing: boolean,
  invoices: boolean,
  fixing: boolean,
): { input: RequestInput | null; problems: string[] } {
  if (form.payee === "vendor") return toInvoiceInput(form, stipends, requester, events, invoices, fixing);
  const problems: string[] = [];
  const items: RequestInput["items"] = [];
  form.items.forEach((item, i) => {
    const n = i + 1;
    const amountCents = parseMoney(item.amount);
    if (!item.description.trim()) problems.push(`Line ${n}: describe the purchase.`);
    if (item.description.trim().length > DESCRIPTION_MAX) problems.push(`Line ${n}: keep the description under ${DESCRIPTION_MAX} characters.`);
    if (amountCents === null || amountCents <= 0) problems.push(`Line ${n}: enter the amount, like 12.50.`);
    const uploading = item.receipts.some((r) => r.status === "uploading");
    const done = item.receipts.filter((r) => r.status === "done" && r.fileId && r.mimeType);
    if (uploading) problems.push(`Line ${n}: wait for the receipt to finish uploading.`);
    else if (done.length === 0) problems.push(`Line ${n}: add a photo or PDF of the receipt.`);
    // A draft may name a stipend the requester no longer has; make them choose again.
    const funding = item.funding === "none" || stipends.some((s) => s.id === item.funding) ? item.funding : "";
    if (stipends.length > 0 && !funding) problems.push(`Line ${n}: choose which stipend it comes from, or "Not from a stipend".`);
    items.push({
      description: item.description.trim(),
      amountCents: amountCents ?? 0,
      receipts: done.map((r) => ({ fileId: r.fileId!, name: r.name, mimeType: r.mimeType! })),
      funding: stipends.length > 0 ? funding : "none",
    });
  });
  const donationCents = form.donation.trim() ? parseMoney(form.donation) : 0;
  if (donationCents === null) problems.push("Enter the donation as an amount, like 5.00, or leave it blank.");
  const shared = sharedProblems(form, requester, events);
  problems.push(...shared.problems);
  if (form.phone.replace(/\D/g, "").length < 7) problems.push("Enter a phone number.");
  const mailed = form.checkDelivery === "mail";
  // A draft may have chosen mail before mailing was switched off for the account.
  if (mailed && !mailing) problems.push("Mailing the check isn't available for your account right now. Choose the staff mailbox or pickup.");
  if (mailed && mailing) {
    const found = addressProblems(form);
    if (found.address) problems.push(found.address);
    if (found.cityStateZip) problems.push(found.cityStateZip);
  }
  const { event } = shared;
  if (problems.length) return { input: null, problems };
  return {
    input: {
      kind: "reimbursement",
      payeeName: form.payeeName.trim(),
      ptaPosition: requester.teacher ? teacherPosition(form.grade, form.room) : otherPosition(form.ptaPosition),
      phone: form.phone.trim(),
      checkDelivery: form.checkDelivery,
      address: mailed ? form.address.trim() : "",
      cityStateZip: mailed ? form.cityStateZip.trim() : "",
      purpose: form.purpose.trim(),
      event,
      items,
      donationCents: donationCents ?? 0,
      vendorName: "",
      vendorEmail: "",
      invoiceNumber: "",
      dueDate: "",
      requesterNote: "",
    },
    problems,
  };
}

/** The name, position, purpose and event problems both answers share. */
function sharedProblems(form: FormState, requester: Requester, events: FormEvent[]): { problems: string[]; event: string } {
  const problems: string[] = [];
  if (!form.payeeName.trim()) problems.push("Enter your name.");
  if (requester.teacher) {
    if (!form.grade.trim()) problems.push("Enter the grade you teach.");
    if (!form.room.trim()) problems.push("Enter your room number.");
  }
  if (!form.purpose.trim()) problems.push("Say what the expenditure was for.");
  // A draft may name an event that has since come off the list.
  const { event } = chosenEvent(form, events);
  if (event && !findEvent(events, event)) problems.push(`"${event}" isn't on the list of PTA events any more. Choose another, or "Not for an event".`);
  return { problems, event };
}

/** An invoice: the vendor's fields and the invoice's one line, for the PTA to pay the vendor. */
function toInvoiceInput(
  form: FormState,
  stipends: StipendStatus[],
  requester: Requester,
  events: FormEvent[],
  invoices: boolean,
  fixing: boolean,
): { input: RequestInput | null; problems: string[] } {
  // A draft may have chosen the vendor before invoices were switched off for the account. A fix can't change who the PTA pays.
  if (!invoices) return { input: null, problems: [fixing ? INVOICES_GONE : `${INVOICES_GONE} ${CHOOSE_ME}`] };
  const { problems, event } = sharedProblems(form, requester, events);
  const vendor = {
    vendorName: form.vendorName,
    address: form.vendorAddress,
    cityStateZip: form.vendorCityStateZip,
    phone: form.vendorPhone,
    vendorEmail: form.vendorEmail,
    invoiceNumber: form.invoiceNumber,
    dueDate: form.dueDate,
    requesterNote: form.note,
  };
  problems.push(...Object.values(vendorProblems(vendor)));
  const { invoice } = form;
  const amountCents = parseMoney(invoice.amount);
  if (amountCents === null || amountCents <= 0) problems.push("Enter the amount to pay, like 850.00.");
  const done = invoice.receipts.filter((r) => r.status === "done" && r.fileId && r.mimeType);
  if (invoice.receipts.some((r) => r.status === "uploading")) problems.push("Wait for the invoice to finish uploading.");
  else if (done.length === 0) problems.push("Add a photo or PDF of the invoice.");
  const funding = invoice.funding === "none" || stipends.some((s) => s.id === invoice.funding) ? invoice.funding : "";
  if (stipends.length > 0 && !funding) problems.push(`Choose which stipend the invoice is paid from, or "Not from a stipend".`);
  if (problems.length) return { input: null, problems };
  return {
    input: {
      kind: "invoice",
      payeeName: form.payeeName.trim(),
      ptaPosition: requester.teacher ? teacherPosition(form.grade, form.room) : otherPosition(form.ptaPosition),
      phone: vendor.phone.trim(),
      checkDelivery: "",
      address: vendor.address.trim(),
      cityStateZip: vendor.cityStateZip.trim(),
      purpose: form.purpose.trim(),
      event,
      items: [
        {
          description: invoiceLine(vendor),
          amountCents: amountCents ?? 0,
          receipts: done.map((r) => ({ fileId: r.fileId!, name: r.name, mimeType: r.mimeType! })),
          funding: stipends.length > 0 ? funding : "none",
        },
      ],
      donationCents: 0,
      vendorName: vendor.vendorName.trim(),
      vendorEmail: vendor.vendorEmail.trim(),
      invoiceNumber: vendor.invoiceNumber.trim(),
      dueDate: vendor.dueDate.trim(),
      requesterNote: vendor.requesterNote.trim(),
    },
    problems,
  };
}

type Step = "form" | "preview" | "done";

interface Issue {
  path?: (string | number)[];
  message: string;
}

function issueText(issues: Issue[]): string[] {
  return issues.map((issue) => {
    const path = issue.path ?? [];
    if (path[0] === "items" && typeof path[1] === "number") return `Line ${path[1] + 1}: ${issue.message}`;
    return issue.message;
  });
}

const noop = () => () => {};

/**
 * Renders the form only on the client, so the saved draft can seed its initial
 * state without a hydration mismatch. A draft in progress wins; otherwise the
 * "about you" fields start from the requester's last request.
 */
export function NewRequestForm({
  email,
  apEmail,
  sendPacketsTo,
  mailing,
  profile,
  requester,
  funding,
  events,
  fix,
  invoices,
  startWith,
  ownInvoices,
}: {
  email: string;
  apEmail: string;
  sendPacketsTo: PacketRecipient;
  /** Whether "Mail it to me" is offered to this account. */
  mailing: boolean;
  /** Whether "A vendor, for an invoice" is offered to this account. */
  invoices: boolean;
  /** "vendor" when the form opens from "Pay an invoice". */
  startWith?: "vendor";
  /** The requester's own invoice requests, so the form can warn about paying one twice. */
  ownInvoices: InvoiceRowCells[];
  profile: Profile | null;
  requester: Requester;
  funding: FundingOptions;
  /** The active PTA events; none means the form doesn't ask. */
  events: FormEvent[];
  /** Set to fix a returned request and sign it again as its next version, instead of starting a new one. */
  fix?: FixInfo;
}) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <p className="text-neutral-500">Loading…</p>;
  const saved = loadDraft(email, requester, fixScope(fix));
  // "Pay an invoice" opens on the vendor, a draft included: it kept what was typed for both answers.
  const payee: FormState["payee"] | null = !fix && startWith === "vendor" && invoices ? "vendor" : null;
  const draft = saved && payee ? { ...saved, payee } : saved;
  return (
    <RequestForm
      email={email}
      apEmail={apEmail}
      sendPacketsTo={sendPacketsTo}
      mailing={mailing}
      invoices={invoices}
      ownInvoices={ownInvoices}
      profile={profile}
      requester={requester}
      funding={funding}
      events={events}
      fix={fix}
      initialForm={draft ?? (fix ? formFromRequest(fix.request, requester) : emptyForm(profile, requester, payee ?? "me"))}
      prefilled={!draft && !fix && profile !== null}
    />
  );
}

interface RequestFormProps {
  email: string;
  apEmail: string;
  /** Whether the signed packet went to AP, or only to the requester to forward by hand. */
  sendPacketsTo: PacketRecipient;
  mailing: boolean;
  invoices: boolean;
  ownInvoices: InvoiceRowCells[];
  profile: Profile | null;
  requester: Requester;
  /** The requester's stipends before this request; none means the form doesn't ask. */
  funding: FundingOptions;
  events: FormEvent[];
  fix?: FixInfo;
  initialForm: FormState;
  /** True when the "about you" fields came from the last request rather than a draft. */
  prefilled: boolean;
}

function RequestForm({
  email,
  apEmail,
  sendPacketsTo,
  mailing,
  invoices,
  ownInvoices,
  profile,
  requester,
  funding: initialFunding,
  events,
  fix,
  initialForm,
  prefilled,
}: RequestFormProps) {
  const scope = fixScope(fix);
  const [form, setForm] = useState<FormState>(initialForm);
  // After a submission, "Start another" prefills from what was just sent.
  const latestProfile = useRef<Profile | null>(profile);
  // ...and counts it against the stipend it came from.
  const [funding, setFunding] = useState<FundingOptions>(initialFunding);
  // ...and warns if the same invoice is entered again.
  const [knownInvoices, setKnownInvoices] = useState<InvoiceRowCells[]>(ownInvoices);
  const [step, setStep] = useState<Step>("form");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState<null | "preview" | "submit">(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [requestInput, setRequestInput] = useState<RequestInput | null>(null);
  const [consent, setConsent] = useState(false);
  const [signMode, setSignMode] = useState<"typed" | "drawn">("typed");
  const [typedName, setTypedName] = useState("");
  const [result, setResult] = useState<{
    requestId: string;
    version: number;
    emailed: boolean;
    shares: FundingShare[];
    chair: { event: string; sentTo: string[]; notReached: string[] } | null;
    signers: { reached: number; notReached: number } | null;
    /** Set for a mailed check: where it goes. */
    mailTo: string | null;
    /** Set for an invoice: who the PTA pays, and how much ("Bay Bus Co. $850.00"). */
    payTo: string | null;
  } | null>(null);
  const padRef = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    if (step !== "done") writeDraft(email, form, scope);
  }, [email, form, step, scope]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value })), []);

  const updateItem = useCallback((key: string, patch: Partial<ItemState>) => {
    setForm((f) => changeLine(f, key, (item) => ({ ...item, ...patch })));
  }, []);

  const updateReceipt = useCallback((itemKey: string, receiptKey: string, patch: Partial<ReceiptState>) => {
    setForm((f) => changeLine(f, itemKey, (item) => ({ ...item, receipts: item.receipts.map((r) => (r.key === receiptKey ? { ...r, ...patch } : r)) })));
  }, []);

  const addFiles = useCallback(
    (itemKey: string, files: File[]) => {
      for (const file of files) {
        const receiptKey = newKey();
        setForm((f) => changeLine(f, itemKey, (item) => ({ ...item, receipts: [...item.receipts, { key: receiptKey, name: file.name, size: file.size, status: "uploading", progress: 0 }] })));
        uploadReceipt(file, (fraction) => updateReceipt(itemKey, receiptKey, { progress: fraction }))
          .then((uploaded) =>
            updateReceipt(itemKey, receiptKey, { status: "done", progress: 1, fileId: uploaded.fileId, name: uploaded.name, mimeType: uploaded.mimeType, size: uploaded.size }),
          )
          .catch((error: unknown) =>
            updateReceipt(itemKey, receiptKey, { status: "error", error: error instanceof Error ? error.message : "Upload failed" }),
          );
      }
    },
    [updateReceipt],
  );

  const removeReceipt = useCallback((itemKey: string, receiptKey: string) => {
    setForm((f) => changeLine(f, itemKey, (item) => ({ ...item, receipts: item.receipts.filter((r) => r.key !== receiptKey) })));
  }, []);

  /** Puts a receipt already uploaded for another line on this one too: one receipt split between stipends. */
  const shareReceipt = useCallback((itemKey: string, receipt: ReceiptState) => {
    setForm((f) => ({
      ...f,
      items: f.items.map((item) => (item.key === itemKey ? { ...item, receipts: [...item.receipts, { ...receipt, key: newKey() }] } : item)),
    }));
  }, []);

  const vendor = form.payee === "vendor";
  // The lines this request claims, as the form stands: the receipts, or the invoice with no donation.
  const lines = useMemo(() => (vendor ? [form.invoice] : form.items), [vendor, form.invoice, form.items]);
  const donationField = vendor ? "" : form.donation;

  const totals = useMemo(() => {
    const total = lines.reduce((sum, item) => sum + (parseMoney(item.amount) ?? 0), 0);
    const donation = parseMoney(donationField) ?? 0;
    return { total, donation, claimed: Math.max(0, total - donation) };
  }, [lines, donationField]);

  // What this request takes from each stipend, as the form stands.
  const shares = useMemo(
    () =>
      fundingSplit({
        items: lines.map((item) => ({ amountCents: parseMoney(item.amount) ?? 0, funding: item.funding })),
        donationCents: parseMoney(donationField) ?? 0,
      }).filter((share) => share.funding),
    [lines, donationField],
  );

  // Another of the requester's own requests for this invoice; a warning, never a block.
  const already = vendor ? sameInvoice(knownInvoices, { vendorName: form.vendorName, invoiceNumber: form.invoiceNumber }, fix?.requestId ?? "") : [];

  async function preview() {
    const { input, problems: found } = toRequestInput(form, funding.stipends, requester, events, mailing, invoices, !!fix);
    setProblems(found);
    if (!input) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy("preview");
    try {
      // A fix may use the receipts already in its request's folder again.
      const response = await fetch(fix ? `/api/requests/preview?fix=${encodeURIComponent(fix.requestId)}` : "/api/requests/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setProblems(body.issues ? issueText(body.issues) : [body.error ?? "Could not build the preview."]);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const blob = await response.blob();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setRequestInput(input);
      setTypedName((name) => name || input.payeeName);
      setStep("preview");
      window.scrollTo({ top: 0 });
    } catch {
      setProblems(["Could not build the preview. Check your connection and try again."]);
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!requestInput) return;
    const signature =
      signMode === "typed" ? { type: "typed" as const, name: typedName.trim() } : { type: "drawn" as const, pngDataUrl: padRef.current?.toDataUrl() ?? "" };
    const found: string[] = [];
    if (!consent) found.push("Tick the box to sign electronically.");
    if (signature.type === "typed" && signature.name.length < 2) found.push("Type your full name as your signature.");
    if (signature.type === "drawn" && !signature.pngDataUrl) found.push("Draw your signature, or switch to typing your name.");
    setProblems(found);
    if (found.length) return;

    setBusy("submit");
    try {
      const response = await fetch(fix ? `/api/requests/${encodeURIComponent(fix.requestId)}/resubmit` : "/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: requestInput, signature, consent: true, ...(fix ? { version: fix.version } : {}) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProblems(body.issues ? issueText(body.issues) : [body.error ?? "Could not submit."]);
        return;
      }
      removeDraft(email, scope);
      const mailed = requestInput.checkDelivery === "mail";
      const invoice = requestInput.kind === "invoice";
      const last = latestProfile.current;
      latestProfile.current =
        invoice || !requestInput.checkDelivery
          ? // An invoice's phone and address are the vendor's: only the name and position carry over.
            {
              payeeName: requestInput.payeeName,
              ptaPosition: requestInput.ptaPosition,
              phone: last?.phone ?? "",
              checkDelivery: last?.checkDelivery ?? "mailbox",
              address: last?.address ?? "",
              cityStateZip: last?.cityStateZip ?? "",
            }
          : {
              payeeName: requestInput.payeeName,
              ptaPosition: requestInput.ptaPosition,
              phone: requestInput.phone,
              checkDelivery: requestInput.checkDelivery,
              // The address stays for next time even when this request wasn't mailed.
              address: mailed ? requestInput.address : form.address,
              cityStateZip: mailed ? requestInput.cityStateZip : form.cityStateZip,
            };
      if (body.funding) setFunding(body.funding);
      if (invoice && !fix) {
        const sent: InvoiceRowCells = { request_id: body.requestId, status: body.chair ? "Awaiting chair" : "Awaiting signers", kind: "invoice", payee_name: requestInput.vendorName, invoice_number: requestInput.invoiceNumber };
        setKnownInvoices((rows) => [...rows, sent]);
      }
      setResult({
        requestId: body.requestId,
        version: body.version ?? 1,
        emailed: body.emailed,
        shares: fundingSplit(requestInput),
        chair: body.chair ?? null,
        signers: body.signers ?? null,
        mailTo: mailed ? formatAddress(requestInput) : null,
        payTo: invoice ? payVendor(requestInput) : null,
      });
      setStep("done");
      window.scrollTo({ top: 0 });
    } catch {
      setProblems(["Could not submit. Check your connection and try again."]);
    } finally {
      setBusy(null);
    }
  }

  function startAnother() {
    setForm(emptyForm(latestProfile.current, requester));
    setRequestInput(null);
    setConsent(false);
    setTypedName("");
    setResult(null);
    setProblems([]);
    setStep("form");
  }

  /** Throws away the in-progress draft; the "about you" fields start over from the last request, or a fix from the version it was filled in from. */
  function discardDraft() {
    const question = fix
      ? `Undo your changes? The form goes back to ${fix.requestId} as you signed it.`
      : "Discard this draft? Anything you've entered, including uploaded receipts, will be removed from the form.";
    if (!window.confirm(question)) return;
    removeDraft(email, scope);
    // The answer to "Who is the PTA paying?" stays; everything typed for either goes.
    setForm(fix ? formFromRequest(fix.request, requester) : emptyForm(latestProfile.current, requester, invoices ? form.payee : "me"));
    setProblems([]);
    window.scrollTo({ top: 0 });
  }

  /** The stipends `shares` draws on, with each share, in the form's order. */
  const drawnOn = (from: FundingShare[]) =>
    from.flatMap((share) => {
      const stipend = funding.stipends.find((s) => s.id === share.funding);
      return stipend ? [{ stipend, share }] : [];
    });
  /** "Classroom stipend $40.00, Grade 2 stipend $50.00", or just the label when one choice covers the request. */
  const fundingSummary = (from: FundingShare[]) => {
    const label = (id: string) => (id === "none" ? "Not from a stipend" : (funding.stipends.find((s) => s.id === id)?.label ?? id));
    if (from.length === 1) return label(from[0].funding);
    return from.map((share) => `${label(share.funding)} ${formatMoney(share.claimedCents)}`).join(", ");
  };

  if (step === "done" && result) {
    const toAp = sendPacketsTo === "ap";
    const { chair, signers, mailTo, payTo } = result;
    const doneLabel = result.version > 1 ? `${result.requestId}, version ${result.version},` : result.requestId;
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-2xl font-semibold">
          {chair ? `Sent to the ${chair.event} Budget Steward` : signers ? "Sent to the PTA's check signers" : toAp ? "Sent to the PTA" : "Signed and ready to send"}
        </h1>
        {chair ? (
          <p className="text-neutral-700">
            Your request <strong>{doneLabel}</strong> is signed and{" "}
            {chair.sentTo.length > 0 ? `on its way to the ${chair.event} Budget Steward (${chair.sentTo.join(", ")})` : `waits for the ${chair.event} Budget Steward`} to sign on
            the form&apos;s VP/Chairman line.{" "}
            {mailTo
              ? `Once they sign, two of the PTA's check signers approve the payment. Then the PTA's bank mails your check to ${mailTo}.`
              : payTo
                ? `Once they sign, two of the PTA's check signers approve the payment. Then the PTA pays ${payTo}.`
                : toAp
                ? "Once they sign, it goes to the PTA's accounts payable team by itself."
                : "Once they sign, you'll get the co-signed PDF by email to forward to the PTA."}
            {result.emailed ? ` A copy of what you signed went to ${email}.` : ""}
          </p>
        ) : signers && payTo ? (
          <p className="text-neutral-700">
            Your request <strong>{doneLabel}</strong> is signed and on its way to the PTA&apos;s check signers. Two of them approve the payment, then it goes
            to the PTA by itself and the PTA pays {payTo}.
            {result.emailed ? ` A copy of what you signed went to ${email}.` : ""}
          </p>
        ) : signers && mailTo ? (
          <p className="text-neutral-700">
            Your request <strong>{doneLabel}</strong> is signed and on its way to the PTA&apos;s check signers. Two of them approve the payment, then it goes
            to the PTA by itself and the PTA&apos;s bank mails your check to {mailTo}. Mailed checks take a few extra days.
            {result.emailed ? ` A copy of what you signed went to ${email}.` : ""}
          </p>
        ) : toAp ? (
          <p className="text-neutral-700">
            Your request <strong>{doneLabel}</strong> is signed and on its way to the accounts payable team.
            {result.emailed ? ` A copy went to ${email}.` : ""}
          </p>
        ) : (
          <p className="text-neutral-700">
            Your request <strong>{doneLabel}</strong> is signed.
            {result.emailed ? ` The PDF was emailed to ${email}.` : ""} The portal hasn&apos;t sent it to the PTA: to be reimbursed, forward that email,
            with the PDF attached, to <MailtoLink email={apEmail} />.
          </p>
        )}
        {drawnOn(result.shares).map(({ stipend }) => {
          const left = stipendLeft(stipend);
          return left ? (
            <p key={stipend.id} className="text-neutral-700">
              {stipend.label}: {left}.
            </p>
          ) : null;
        })}
        {!result.emailed && chair && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {chair.notReached.length > 0 ? (
              <>
                The request was recorded, but the email to {chair.notReached.join(", ")} didn&apos;t go through. Open the request below and use &quot;Resend
                to the Budget Steward&quot; there.
              </>
            ) : (
              <>The request was recorded and sent to the Budget Steward, but the copy to you didn&apos;t go through. The signed PDF is on the request below.</>
            )}
          </p>
        )}
        {/* Once a signer has it, `emailed` is only about the copy to the requester; a missed signer is shown either way. */}
        {signers && (signers.reached === 0 || signers.notReached > 0 || !result.emailed) && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {signers.reached === 0 ? (
              <>
                The request was recorded, but the email to the check signers didn&apos;t go through. Open the request below and use &quot;Resend to the check
                signers&quot; there.
              </>
            ) : (
              <>
                {signers.notReached > 0
                  ? `The request was recorded and sent to the check signers, but ${signers.notReached === 1 ? "one email" : `${signers.notReached} emails`} didn't go through. That's fine as long as two of them sign, and you can resend to the others from the request below.`
                  : "The request was recorded and sent to the check signers."}
                {!result.emailed ? " The copy to you didn't go through. The signed PDF is on the request below." : ""}
              </>
            )}
          </p>
        )}
        {!result.emailed && !chair && !signers && toAp && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            The request was recorded, but the email to the AP team didn&apos;t go through. Please let <MailtoLink email={apEmail} /> know your
            request number so they can pick it up from the log.
          </p>
        )}
        {!result.emailed && !chair && !signers && !toAp && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            The request was recorded, but the email with your PDF didn&apos;t go through. Open the request below, download the signed PDF and
            email it to <MailtoLink email={apEmail} /> yourself.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Link href={`/requests/${result.requestId}`} className="btn-primary">
            View request
          </Link>
          {fix ? (
            <Link href="/requests" className="btn-secondary">
              My requests
            </Link>
          ) : (
            <button type="button" className="btn-secondary" onClick={startAnother}>
              Start another
            </button>
          )}
        </div>
      </div>
    );
  }

  const problemBox = problems.length > 0 && (
    <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
      <ul className="list-disc space-y-1 pl-5">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );

  if (step === "preview" && previewUrl && requestInput) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Check and sign</h1>
          <p className="text-neutral-600">
            {fix ? `This is version ${fix.version + 1} of ${fix.requestId}, the packet the PTA will receive.` : "This is the packet the PTA will receive."} If anything is
            wrong, go back and fix it.
          </p>
          {afterSigningPreview(requestInput, events, email) && <p className="mt-2 font-medium text-neutral-800">{afterSigningPreview(requestInput, events, email)}</p>}
        </div>
        {problemBox}
        <div className="card p-2">
          <PdfPreview src={previewUrl} title={requestInput.kind === "invoice" ? "Preview of your invoice payment packet" : "Preview of your reimbursement packet"} />
          <div className="flex items-center justify-between px-2 pt-2 text-sm">
            <a href={previewUrl} target="_blank" rel="noopener" className="underline">
              Open preview in a new tab
            </a>
            <span className="text-neutral-500">
              {requestInput.kind === "invoice" ? "Amount to pay" : "Reimbursement claimed"}: {formatMoney(totals.claimed)}
              {funding.stipends.length > 0 && shares.length > 0 ? ` · ${fundingSummary(shares)}` : ""}
            </span>
          </div>
        </div>

        <div className="card space-y-4">
          <h2 className="text-lg font-semibold">Sign</h2>
          <div className="flex gap-2">
            <button type="button" className={signMode === "typed" ? "btn-primary" : "btn-secondary"} onClick={() => setSignMode("typed")}>
              Type my name
            </button>
            <button type="button" className={signMode === "drawn" ? "btn-primary" : "btn-secondary"} onClick={() => setSignMode("drawn")}>
              Draw
            </button>
          </div>
          {signMode === "typed" ? (
            <div>
              <label htmlFor="typedName" className="label">
                Full name
              </label>
              <input id="typedName" className="field italic" value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="name" />
            </div>
          ) : (
            <SignaturePad ref={padRef} />
          )}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{requestInput.kind === "invoice" ? INVOICE_CONSENT_LABEL : CONSENT_LABEL}</span>
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={submit} disabled={!consent || busy === "submit"}>
              {busy === "submit" ? "Submitting…" : "Sign and submit"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setStep("form")} disabled={busy === "submit"}>
              Back to edit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void preview();
      }}
    >
      {fix ? (
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold">Fix and re-sign {fix.requestId}</h1>
          <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <div className="font-medium">Sent back by {fix.by}</div>
            {fix.note.trim() && <p className="mt-1 whitespace-pre-wrap text-sm">{fix.note}</p>}
          </div>
          <p className="text-neutral-600">
            The form is filled in as you signed it, receipts included. Change what the note asks for, then preview and sign again. It goes on as version{" "}
            {fix.version + 1}; the version you signed before is kept.
          </p>
        </div>
      ) : vendor ? (
        <div>
          <h1 className="text-2xl font-semibold">Pay an invoice</h1>
          <p className="text-neutral-600">
            The PTA pays the vendor by bill pay or ACH, once two of its check signers approve the payment. One request pays one invoice.
          </p>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl font-semibold">New reimbursement request</h1>
          <p className="text-neutral-600">
            One line per receipt. Photograph each receipt as you go.
            {funding.stipends.length > 0 ? " To split one receipt between stipends, add a line for each stipend's share and attach the receipt to both." : ""}
          </p>
        </div>
      )}
      {problemBox}

      {/* A fix can't change who the PTA pays. */}
      {!fix && (invoices || vendor) && <PayeeChoice form={form} invoices={invoices} update={update} />}

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold">About you</h2>
        {prefilled && <p className="text-sm text-neutral-500">Filled in from your last request. Change anything that&apos;s different this time.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="payeeName" className="label">
              Name
            </label>
            <input id="payeeName" className="field" autoComplete="name" value={form.payeeName} onChange={(e) => update("payeeName", e.target.value)} />
          </div>
          {requester.teacher ? (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="grade" className="label">
                  Grade
                </label>
                <input id="grade" className="field" list="grade-labels" placeholder="2nd" value={form.grade} onChange={(e) => update("grade", e.target.value)} />
                <datalist id="grade-labels">
                  {GRADE_LABELS.map((label) => (
                    <option key={label} value={label} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="room" className="label">
                  Room
                </label>
                <input id="room" className="field" placeholder="106" value={form.room} onChange={(e) => update("room", e.target.value)} />
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="ptaPosition" className="label">
                PTA position <span className="font-normal text-neutral-500">(optional)</span>
              </label>
              <input
                id="ptaPosition"
                className="field"
                placeholder={DEFAULT_POSITION}
                value={form.ptaPosition}
                onChange={(e) => update("ptaPosition", e.target.value)}
                aria-describedby="ptaPosition_help"
              />
              <p id="ptaPosition_help" className="mt-1 text-xs text-neutral-500">
                Leave it blank and the form will say &quot;{DEFAULT_POSITION}&quot;, or put your role, like &quot;Librarian&quot; or &quot;Fall Festival chair&quot;.
              </p>
            </div>
          )}
          {/* The phone on an invoice's form is the vendor's. */}
          {!vendor && (
            <div>
              <label htmlFor="phone" className="label">
                Phone
              </label>
              <input id="phone" className="field" type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="requesterEmail" className="label">Email</label>
            <input id="requesterEmail" className="field bg-neutral-100" value={email} readOnly />
          </div>
        </div>
        {!vendor && <CheckDelivery form={form} mailing={mailing} update={update} />}
      </section>

      {vendor && <VendorDetails form={form} update={update} />}

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold">What was it for?</h2>
        <div>
          <label htmlFor="purpose" className="label">
            Expenditure was for
          </label>
          <input id="purpose" className="field" placeholder={vendor ? "Field trip bus" : "2nd grade art supplies"} maxLength={60} value={form.purpose} onChange={(e) => update("purpose", e.target.value)} />
        </div>
        {/* Also shown with no events listed when a draft names one that has gone, so it can be cleared. */}
        {(events.length > 0 || form.event) && (
          <EventChoice
            form={form}
            events={events}
            email={email}
            mailed={vendor || (mailing && form.checkDelivery === "mail")}
            onChange={(event) => update("event", event)}
          />
        )}
      </section>

      {vendor ? (
        <section className="card space-y-4">
          <h2 className="text-lg font-semibold">The invoice</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="invoiceNumber" className="label">
                Invoice number <span className="font-normal text-neutral-500">(optional)</span>
              </label>
              <input
                id="invoiceNumber"
                className="field"
                placeholder="1042"
                maxLength={INVOICE_NUMBER_MAX}
                value={form.invoiceNumber}
                onChange={(e) => update("invoiceNumber", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="dueDate" className="label">
                Due date <span className="font-normal text-neutral-500">(optional)</span>
              </label>
              <input id="dueDate" className="field" type="date" value={form.dueDate} onChange={(e) => update("dueDate", e.target.value)} />
            </div>
            <div>
              <label htmlFor="invoiceAmount" className="label">
                Amount to pay
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-neutral-500">$</span>
                <input
                  id="invoiceAmount"
                  className="field pl-7"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={form.invoice.amount}
                  onChange={(e) => updateItem(form.invoice.key, { amount: e.target.value })}
                  aria-describedby="invoiceAmount_help"
                />
              </div>
              <p id="invoiceAmount_help" className="mt-1 text-xs text-neutral-500">
                Usually the invoice&apos;s total. Less for a deposit.
              </p>
            </div>
            {funding.stipends.length > 0 && (
              <div>
                <label htmlFor="invoiceFunding" className="label">
                  Paid from
                </label>
                <StipendSelect id="invoiceFunding" stipends={funding.stipends} value={form.invoice.funding} onChange={(value) => updateItem(form.invoice.key, { funding: value })} />
              </div>
            )}
          </div>
          <div>
            <div className="label">The invoice</div>
            <ReceiptUpload
              receipts={form.invoice.receipts}
              onFiles={(files) => addFiles(form.invoice.key, files)}
              onRemove={(key) => removeReceipt(form.invoice.key, key)}
            />
            <p className="mt-2 text-xs text-neutral-500">
              Add the vendor&apos;s quote or contract too, if there is one. Don&apos;t upload a W-9: it can hold a Social Security number, so the PTA collects
              W-9s separately.
            </p>
          </div>
          {form.vendorName.trim() && (
            <p className="text-sm text-neutral-600">
              On the form: <span className="font-medium text-neutral-800">{invoiceLine(form)}</span>, {formatMoney(totals.total)}
            </p>
          )}
          {already.length > 0 && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              You&apos;ve already asked the PTA to pay {invoiceLine(form).replace(/^Invoice/, "invoice")} ({already.map((r) => r.request_id).join(", ")}). You
              can still send this one if it&apos;s a second payment, like the rest after a deposit.
            </p>
          )}
          <div>
            <label htmlFor="note" className="label">
              Note for the PTA <span className="font-normal text-neutral-500">(optional, {form.note.length}/{REQUESTER_NOTE_MAX})</span>
            </label>
            <textarea
              id="note"
              className="field"
              rows={2}
              maxLength={REQUESTER_NOTE_MAX}
              placeholder="Vendor asked to be paid by ACH"
              value={form.note}
              onChange={(e) => update("note", e.target.value)}
              aria-describedby="note_help"
            />
            <p id="note_help" className="mt-1 text-xs text-neutral-500">
              For the check signers and the accounts payable team. It isn&apos;t printed on either form.
            </p>
          </div>
          {drawnOn(shares).map(({ stipend, share }) => stipend.remainingCents !== null && <StipendAfter key={stipend.id} stipend={stipend} claimedCents={share.claimedCents} />)}
        </section>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Receipts</h2>
            {form.items.map((item, index) => (
              <div key={item.key} className="card space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">Line {index + 1}</h3>
                  {form.items.length > 1 && (
                    <button type="button" className="text-sm text-neutral-500 hover:text-red-700" onClick={() => update("items", form.items.filter((i) => i.key !== item.key))}>
                      Remove line
                    </button>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                  <div>
                    <label htmlFor={`desc-${item.key}`} className="label">
                      Description <span className="font-normal text-neutral-500">({item.description.length}/{DESCRIPTION_MAX})</span>
                    </label>
                    <input
                      id={`desc-${item.key}`}
                      className="field"
                      placeholder="Target, markers and paper"
                      maxLength={DESCRIPTION_MAX}
                      value={item.description}
                      onChange={(e) => updateItem(item.key, { description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`amt-${item.key}`} className="label">
                      Amount
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-neutral-500">$</span>
                      <input
                        id={`amt-${item.key}`}
                        className="field pl-7"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={item.amount}
                        onChange={(e) => updateItem(item.key, { amount: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                {funding.stipends.length > 0 && (
                  <div>
                    <label htmlFor={`funding-${item.key}`} className="label">
                      Paid from
                    </label>
                    <StipendSelect id={`funding-${item.key}`} stipends={funding.stipends} value={item.funding} onChange={(value) => updateItem(item.key, { funding: value })} />
                  </div>
                )}
                <div>
                  <div className="label">Receipt</div>
                  <ReceiptUpload receipts={item.receipts} onFiles={(files) => addFiles(item.key, files)} onRemove={(key) => removeReceipt(item.key, key)} />
                  <ShareReceipt items={form.items} item={item} onShare={(receipt) => shareReceipt(item.key, receipt)} />
                  <p className="mt-2 text-xs text-neutral-500">
                    Tip: cover or crop card numbers and home addresses before you upload. A long receipt can be several photos.
                  </p>
                </div>
              </div>
            ))}
            <button type="button" className="btn-secondary" onClick={() => update("items", [...form.items, newItem(form.items[form.items.length - 1]?.funding ?? "")])}>
              + Add another receipt
            </button>
          </section>

          <section className="card space-y-4">
            <h2 className="text-lg font-semibold">Totals</h2>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-neutral-600">Total expense</dt>
              <dd className="text-right font-medium">{formatMoney(totals.total)}</dd>
              <dt className="text-neutral-600">
                <label htmlFor="donation">Not claimed, donate to PTA (optional)</label>
              </dt>
              <dd className="text-right">
                <input id="donation" className="field w-32 text-right" inputMode="decimal" placeholder="0.00" value={form.donation} onChange={(e) => update("donation", e.target.value)} />
              </dd>
              <dt className="font-medium">Reimbursement claimed</dt>
              <dd className="text-right text-lg font-semibold">{formatMoney(totals.claimed)}</dd>
            </dl>
            {drawnOn(shares).map(({ stipend, share }) => stipend.remainingCents !== null && <StipendAfter key={stipend.id} stipend={stipend} claimedCents={share.claimedCents} />)}
          </section>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={busy === "preview"}>
          {busy === "preview" ? "Building preview…" : "Preview and sign"}
        </button>
        <span className="text-sm text-neutral-500">{fix ? "Your changes are saved on this device." : "Your draft is saved on this device."}</span>
        <button type="button" onClick={discardDraft} className="text-sm text-neutral-500 underline hover:text-red-700">
          {fix ? "Undo my changes" : "Discard draft"}
        </button>
      </div>
    </form>
  );
}

/**
 * Which PTA event the request was for. Starts on "Not for an event", or on
 * the one event the description names; once the requester picks, the guess
 * stops changing it.
 */
function EventChoice({ form, events, email, mailed, onChange }: { form: FormState; events: FormEvent[]; email: string; mailed: boolean; onChange: (event: string) => void }) {
  const { event, guessed } = chosenEvent(form, events);
  const next = afterSigning(event, events, email, mailed);
  const list = new Intl.ListFormat("en", { type: "disjunction" });
  // A draft's event that has come off the list stays shown, so the select matches the form and choosing another changes it.
  const gone = event && !findEvent(events, event) ? event : null;
  return (
    <div>
      <label htmlFor="event" className="label">
        Which PTA event was this for?
      </label>
      <select id="event" className="field" value={event} onChange={(e) => onChange(e.target.value)} aria-describedby="event_help">
        <option value="">Not for an event</option>
        {gone && (
          <option value={gone} disabled>
            {gone} (no longer on the list)
          </option>
        )}
        {events.map((e) => (
          <option key={e.name} value={e.name}>
            {e.name}
          </option>
        ))}
      </select>
      <div id="event_help" className="mt-1 space-y-1 text-xs text-neutral-500">
        {gone && <p className="text-amber-800">&quot;{gone}&quot; isn&apos;t on the PTA&apos;s list of events any more. Choose another, or &quot;Not for an event&quot;.</p>}
        {form.event === null && guessed.length === 1 && <p>Picked from your description. Change it if that&apos;s wrong.</p>}
        {form.event === null && guessed.length > 1 && <p>Your description mentions {list.format(guessed)}. Pick the one this was for.</p>}
        <p>{next ?? "Classroom supplies and anything else not for a PTA event: leave it on \"Not for an event\"."}</p>
      </div>
    </div>
  );
}

/** Which of the requester's stipends a line is paid from, or "Not from a stipend". */
function StipendSelect({ id, stipends, value, onChange }: { id: string; stipends: StipendStatus[]; value: string; onChange: (value: string) => void }) {
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>
        Choose a stipend…
      </option>
      {stipends.map((stipend) => (
        <option key={stipend.id} value={stipend.id}>
          {stipend.label}
          {stipend.sharedWith ? ` (shared with ${stipend.sharedWith})` : ""}
          {stipendLeft(stipend) ? ` · ${stipendLeft(stipend)}` : ""}
        </option>
      ))}
      <option value="none">Not from a stipend</option>
    </select>
  );
}

/**
 * "Who is the PTA paying?": the requester, for something they bought, or a
 * vendor, for an invoice. Only asked of an account invoices are switched on
 * for. A draft that chose the vendor before invoices were switched off shows
 * no choice picked, and a note to choose again; what was typed is kept.
 */
function PayeeChoice({ form, invoices, update }: { form: FormState; invoices: boolean; update: <K extends keyof FormState>(key: K, value: FormState[K]) => void }) {
  const gone = form.payee === "vendor" && !invoices;
  const radio = (value: FormState["payee"], label: string) => (
    <label className="flex items-center gap-2">
      <input type="radio" name="payee" checked={form.payee === value && !gone} onChange={() => update("payee", value)} />
      {label}
    </label>
  );
  return (
    <fieldset className="card space-y-3">
      <legend className="sr-only">Who is the PTA paying?</legend>
      <h2 className="text-lg font-semibold" aria-hidden>
        Who is the PTA paying?
      </h2>
      <div className="flex flex-wrap gap-4 text-sm">
        {radio("me", "Me, for something I bought")}
        {invoices && radio("vendor", "A vendor, for an invoice")}
      </div>
      {gone && <p className="text-xs text-amber-800">{INVOICES_GONE} {CHOOSE_ME}</p>}
      {form.payee === "vendor" && invoices && (
        <p className="text-xs text-neutral-500">
          Already paid it yourself? Choose <em>Me</em> and you&apos;ll be paid back.
        </p>
      )}
    </fieldset>
  );
}

/** The vendor the PTA pays: on the PTA's form as the payee, and on the FO10. */
function VendorDetails({ form, update }: { form: FormState; update: <K extends keyof FormState>(key: K, value: FormState[K]) => void }) {
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold">The vendor</h2>
      <p className="text-sm text-neutral-500">As it&apos;s written on the invoice. The PTA pays exactly this name and address.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="vendorName" className="label">
            Vendor name
          </label>
          <input
            id="vendorName"
            className="field"
            autoComplete="off"
            placeholder="Bay Bus Co."
            maxLength={VENDOR_NAME_MAX}
            value={form.vendorName}
            onChange={(e) => update("vendorName", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vendorPhone" className="label">
            Vendor phone <span className="font-normal text-neutral-500">(optional)</span>
          </label>
          <input
            id="vendorPhone"
            className="field"
            type="tel"
            autoComplete="off"
            inputMode="tel"
            placeholder="(415) 555-0142"
            value={form.vendorPhone}
            onChange={(e) => update("vendorPhone", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vendorAddress" className="label">
            Street address
          </label>
          <input
            id="vendorAddress"
            className="field"
            autoComplete="off"
            placeholder="500 Market St Ste 200"
            maxLength={ADDRESS_MAX}
            value={form.vendorAddress}
            onChange={(e) => update("vendorAddress", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vendorCityStateZip" className="label">
            City, state and ZIP
          </label>
          <input
            id="vendorCityStateZip"
            className="field"
            autoComplete="off"
            placeholder="San Francisco, CA 94105"
            maxLength={ADDRESS_MAX}
            value={form.vendorCityStateZip}
            onChange={(e) => update("vendorCityStateZip", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vendorEmail" className="label">
            Vendor email <span className="font-normal text-neutral-500">(optional)</span>
          </label>
          <input
            id="vendorEmail"
            className="field"
            type="email"
            autoComplete="off"
            placeholder="billing@example.com"
            value={form.vendorEmail}
            onChange={(e) => update("vendorEmail", e.target.value)}
          />
        </div>
      </div>
    </section>
  );
}

/**
 * Offers the finished uploads of the other lines, so one receipt split between
 * stipends is uploaded once and attached to each line. Nothing is shown when
 * there is nothing to offer.
 */
function ShareReceipt({ items, item, onShare }: { items: ItemState[]; item: ItemState; onShare: (receipt: ReceiptState) => void }) {
  // Each file once, under the first line that has it, and never one this line already has.
  const seen = new Set(item.receipts.map((r) => r.fileId).filter(Boolean));
  const offered: { line: number; receipt: ReceiptState }[] = [];
  items.forEach((other, index) => {
    if (other.key === item.key) return;
    for (const receipt of other.receipts) {
      if (receipt.status !== "done" || !receipt.fileId || seen.has(receipt.fileId)) continue;
      seen.add(receipt.fileId);
      offered.push({ line: index + 1, receipt });
    }
  });
  if (offered.length === 0) return null;
  return (
    <select
      className="field mt-2 text-sm"
      value=""
      aria-label="Attach a receipt from another line"
      onChange={(e) => {
        const found = offered.find(({ receipt }) => receipt.key === e.target.value);
        if (found) onShare(found.receipt);
      }}
    >
      <option value="">Same receipt as another line…</option>
      {offered.map(({ line, receipt }) => (
        <option key={receipt.key} value={receipt.key}>
          Line {line}: {receipt.name}
        </option>
      ))}
    </select>
  );
}

/** What's left of the chosen stipend, before and after this request. A warning, never a block: AP decides. */
function StipendAfter({ stipend, claimedCents }: { stipend: StipendStatus; claimedCents: number }) {
  const before = stipend.remainingCents ?? 0;
  const afterCents = before - claimedCents;
  return (
    <div className="space-y-2 border-t border-neutral-200 pt-4">
      <dl className="grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-neutral-600">Left in {stipend.label.toLowerCase()}</dt>
        <dd className="text-right">{formatMoney(before)}</dd>
        <dt className="text-neutral-600">From it in this request</dt>
        <dd className="text-right">{formatMoney(claimedCents)}</dd>
        <dt className="text-neutral-600">Left after this request</dt>
        <dd className={`text-right font-medium ${afterCents < 0 ? "text-amber-800" : ""}`}>{formatMoney(afterCents)}</dd>
      </dl>
      {afterCents < 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This is {formatMoney(Math.min(-afterCents, claimedCents))} more than what&apos;s left in the {stipend.label.toLowerCase()}. You can still submit it;
          the AP team will decide what to reimburse.
        </p>
      )}
    </div>
  );
}

/**
 * How the check gets to the requester. "Mail it to me" appears only for an
 * account mailing is switched on for, with the address fields under it. A
 * draft that chose mail before mailing was switched off shows no choice
 * picked, and a note to choose again; its address is kept.
 */
function CheckDelivery({ form, mailing, update }: { form: FormState; mailing: boolean; update: <K extends keyof FormState>(key: K, value: FormState[K]) => void }) {
  const mailGone = form.checkDelivery === "mail" && !mailing;
  const radio = (value: FormState["checkDelivery"], label: string) => (
    <label className="flex items-center gap-2">
      <input type="radio" name="checkDelivery" checked={form.checkDelivery === value} onChange={() => update("checkDelivery", value)} />
      {label}
    </label>
  );
  return (
    <fieldset className="space-y-3">
      <legend className="label">How should you get the check?</legend>
      <div className="flex flex-wrap gap-4 text-sm">
        {radio("mailbox", "Leave it in my staff mailbox")}
        {radio("pickup", "Arrange pickup with the PTA")}
        {mailing && radio("mail", "Mail it to me")}
      </div>
      {mailGone && <p className="text-xs text-amber-800">Mailing the check isn&apos;t available for your account right now. Choose the staff mailbox or pickup.</p>}
      {form.checkDelivery === "mail" && mailing && (
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="address" className="label">
                Street address
              </label>
              <input
                id="address"
                className="field"
                autoComplete="address-line1"
                placeholder="123 Main St Apt 4"
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="cityStateZip" className="label">
                City, state and ZIP
              </label>
              <input
                id="cityStateZip"
                className="field"
                placeholder="San Francisco, CA 94127"
                value={form.cityStateZip}
                onChange={(e) => update("cityStateZip", e.target.value)}
              />
            </div>
          </div>
          <p className="text-xs text-neutral-500">Mailed checks take a few extra days. Two PTA check signers approve the payment first, then the PTA&apos;s bank mails it.</p>
        </div>
      )}
    </fieldset>
  );
}
