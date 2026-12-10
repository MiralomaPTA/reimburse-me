# Invoice Payment — Spec

Dec 9, 2026 · Draft v0.1 · Companion to the *Teacher Reimbursement Portal — Product Spec* (v0.8), the *Mailed Check — Spec* (v0.9) and the *Phase 2 — AP Workflow Spec* (v0.6), which stay the source of truth for what they decide.

## Overview

The portal pays people back. It can't yet pay a vendor's bill. When a teacher books a field trip bus or a chair hires a DJ for the Fun Run, the vendor sends an invoice, and the PTA pays it from its bank by bill pay or ACH. CAPTA's rules for those payments are the ones the mailed check already follows. Every such payment needs an *Authorization for Payment via Electronic Services* form (FO10), signed by two authorized check signers before the payment is set up, with the invoices and the signed request for payment attached. Today that form is printed, filled in by hand, signed, scanned and emailed around.

This stage adds a second kind of request: **Pay an invoice**. The requester types the vendor's details from the invoice, says what it's for and how much to pay, attaches the invoice, and signs the FO10's *Requested By* line. The app then does what it already does for a mailed check. It emails each of the PTA's check signers a link of their own, and two different signers sign the *Authorized By* lines. The authorized packet then goes straight to AP, who pays the vendor at the bank.

Almost everything after the requester's signature already exists. The signer step, the Signatures tab, *Send back*, *Fix and re-sign*, the authorized packet and AP's **Record bill pay** were built for mailed checks, and this stage reuses them. What's new is the invoice form, an FO10 the requester signs, and the checks that matter when the payee is a vendor rather than the requester.

Reimbursements, including mailed checks, work exactly as they do today.

Paying invoices is switched on one account at a time at first, through a new column in the Users tab, the same way mailing was.

**Defaults.** Choices marked *(default)* are proposals. Each is listed again under *Open questions*, and the build follows the default unless it is changed there.

## Decisions

| Topic | Decision |
| --- | --- |
| What it pays | An invoice the PTA owes a vendor and hasn't paid yet. Money the requester has already spent is a reimbursement, as today |
| How it's paid | Through the bank, by bill pay or ACH. AP chooses at the bank. The app doesn't connect to the bank |
| The form | The FO10 itself. The app fills it in from a short form, and the requester signs its *Requested By* line. The app uses the template it already has, `assets/fo10-template.pdf` |
| What's attached | The invoice, behind the FO10, then the requester's audit page |
| Who signs | The requester, then two different check signers, as for a mailed check. Neither signer may be the requester |
| Where it goes | Straight to AP once both check signers have signed, with a copy to the requester, whatever `SEND_PACKETS_TO` says |
| Event chair | Not asked to sign. The FO10 has no line for the chair *(default)* |
| Stipends and event budgets | An invoice counts against the stipend and the event it names, like a reimbursement |
| Budget Account and Payment Account | As for a mailed check: the app proposes the Budget Account, and the first signer confirms it and picks the Payment Account |
| The vendor's bank details | Never collected or stored by the app. AP gets them from the vendor and confirms them by phone (see *Paying the right vendor*) |
| Who can pay invoices | During the pilot, only requesters whose Users row has `invoice_payments` set to `yes`. Later everyone, once `INVOICE_PAYMENTS` is `everyone`, except accounts set to `no` |
| Statuses | No new ones. An invoice goes through *Awaiting signers*, *Submitted*, *Check written* (shown as *Payment set up*) and *Paid*, as a mailed check does |
| Request IDs | The same sequence as reimbursements, in the same Requests tab, marked by a new `kind` column |

## What CAPTA requires

The rules are the ones listed in the *Mailed Check — Spec*, under *What CAPTA requires*. The copy of the form sent for this stage is the July 2023 toolkit printing of the FO10. Its title reads *Authorization for Payment via EFT/ACH/Bank Bill Pay Services*, and the November 2024 printing's reads *Authorization for Payment via Electronic Services (Debit/ACH/EFT/Bank Bill Pay)*. Both carry the 07/2022 revision and the same lines. The app's template is made from the newer printing, so no new template is needed.

| Rule | In the portal |
| --- | --- |
| An FO10 for every EFT, ACH or bill pay payment | Every invoice request is an FO10 |
| Signed by two authorized check signers | Two different signers, each through a link sent to their own address |
| Signed before any transfer is initiated | AP gets the packet only after both have signed |
| Attach all invoices | The invoice follows the FO10 in every packet |
| Attach the original signed request for payment | The requester's signature on *Requested By*, with the audit page *(default; see Open questions)* |
| Signatures by facsimile copy are accepted | The requester and the signers sign electronically, as for a mailed check |

## Goals and non-goals

**Goals**

- A requester can ask the PTA to pay an invoice from a phone in under 5 minutes: type the vendor's details, attach the invoice and sign. Nobody prints, fills in, scans or forwards the FO10.
- Every invoice reaches AP with an FO10 signed by the requester and two check signers, with the invoice behind it.
- The two signatures come from two different check signers' own addresses, neither of them the requester's.
- AP pays only the vendor and amount the signers saw.
- The signers and AP see the signs of a fake or duplicate invoice before anyone pays it.
- The requester can always see whose signature the request is waiting for, and when it's paid.
- An invoice counts against the stipend or event budget it's paid from, so those totals stay right.
- The PTA can offer invoices to a few accounts first and to everyone later, without a code change.

**Non-goals**

- Paying through the bank from the app. AP still sets up each payment at the bank.
- Vendor bank or routing numbers. The app still stores no bank or card numbers.
- Emailing the vendor. The requester tells the vendor, if the vendor needs to know.
- W-9s and 1099s. A sole proprietor's W-9 carries their Social Security number, so it never goes through the portal. The treasurer collects W-9s as today.
- Purchase orders, or approving spending before it's committed. The board and membership approve budgets outside the portal, as today.
- Recurring payments. Each invoice is its own request.
- Several vendors, or several invoices, on one request. One request pays one invoice from one vendor. The vendor's quote or contract can be attached with it.
- The FO10's *For PTA treasurer use* block, which stays blank.
- Stopping two check signers who work together, as in the mailed check spec.

## Who is involved

| Role | How they get it | What they do |
| --- | --- | --- |
| Requester | The Users tab, as today | Chooses **Pay an invoice** when it's switched on for their account, enters the vendor's details, attaches the invoice and signs. Sees who the request is waiting for, and can resend the signer emails |
| Check signer | Listed in `CHECK_SIGNERS`, as for mailed checks | Opens the request from their own emailed link, then signs an *Authorized By* line or sends it back with a note. The first to sign confirms the Budget Account and picks the Payment Account |
| AP | As today | Gets the packet once two signers have signed, confirms the vendor's bank details when that's needed, pays at the bank, and records the payment |
| Admin | Sets `INVOICE_PAYMENTS` and the `invoice_payments` column in the Users tab | During the pilot, switches invoices on one account at a time |

Event chairs aren't involved *(default)*. Many invoices come from the chairs themselves, and the check signers review every invoice.

## The form

**Where it starts.** When invoices are switched on for the account, *My requests* shows two buttons, **New reimbursement** and **Pay an invoice**. The header's **New** link still opens the reimbursement form. The invoice form is at `/invoices/new`.

Each form points to the other. The reimbursement form says "Paying a vendor's bill the PTA hasn't paid yet? Pay an invoice instead.", and the invoice form says "Already paid it yourself? Ask to be reimbursed instead." The first line shows only to accounts that can pay invoices.

**The fields**

| Field | Example | Rules |
| --- | --- | --- |
| Vendor name | Bay Bus Co. | Required. Up to 60 characters: letters, numbers, spaces and `. , # - / ' & ( )` |
| Street address | 500 Market St Ste 200 | Required. The mailed check's rules: one line, up to 40 characters |
| City, state and ZIP | San Francisco, CA 94105 | Required. The mailed check's rules, ending in a ZIP |
| Vendor phone | (415) 555-0142 | Required |
| Vendor email | billing@example.com | Optional |
| Invoice number | 1042 | Optional. Up to 20 characters: letters, numbers, spaces and `- / # .` |
| Due date | Dec 18, 2026 | Optional |
| What it's for | 2nd grade field trip bus | Required. Up to 60 characters, like a reimbursement's purpose |
| Which PTA event was this for? | Not for an event | As on the reimbursement form, guessed from *What it's for* |
| Paid from | Field trip | One choice for the whole invoice, from the stipends the reimbursement form offers this requester. Required when shown |
| Amount to pay | $850.00 | Required, and more than zero. It may be less than the invoice's total, for a deposit. The help line asks the requester to say so in *What it's for* |
| The invoice | invoice-1042.pdf | Required. One or more files (JPG, PNG, HEIC or PDF, up to 10 MB each), uploaded and checked the way receipts are. Extra files can hold the vendor's quote or contract |
| Your name, Your PTA position | Harvey Milk, Teacher - 2nd - Room 106 | As on the reimbursement form, filled in from the requester's last request |
| Note for the PTA | Vendor asked to be paid by ACH | Optional, up to 300 characters. Goes to the check signers and AP, not on the FO10 |

Too-long text in the vendor's name and address is refused rather than shrunk, for the reason the mailed check spec gives: the FO10 then prints exactly what the emails say.

**Filled in for next time.** Only the requester's name and position carry over, from their last request of either kind. The vendor's details start blank every time. The reimbursement form's prefill skips invoice requests, so a vendor's name, phone or address never turns up as the payee on a reimbursement. The invoice form keeps its own draft, so starting one doesn't lose a half-finished reimbursement.

**Before signing.** The preview shows the FO10 as it will be signed, with the invoice behind it. It says what happens next: "After you sign, two of the PTA's check signers approve the payment. Then the PTA pays Bay Bus Co. $850.00." The requester ticks "I agree to sign electronically", then types or draws a signature. This is the same signing step as on the reimbursement form.

**Who is offered invoices.** The Users tab gains an `invoice_payments` column, which works like `mailed_checks`:

| `invoice_payments` | Invoices for that account |
| --- | --- |
| `yes` | Offered |
| `no` | Not offered |
| Blank, or anything else | Follows `INVOICE_PAYMENTS`. Not offered while it's `pilot`, which is the default, and offered once it's `everyone` |

`INVOICE_PAYMENTS` set to `off` hides invoices from every account. The **Pay an invoice** button is also hidden from everyone while `CHECK_SIGNERS` or `BILL_PAY_ACCOUNTS` isn't set. It's hidden from a requester who is a check signer when fewer than two other signers are listed. The server refuses an invoice in each of these cases. It reads the account's row when the form opens and again when the requester signs, as it does for mailing.

## The FO10

The app fills its existing template, `assets/fo10-template.pdf`. Unlike a mailed check's FO10, this one carries the requester's signature, and the app never stores a signature. So the app can't fill the form in fresh later. Each later step stamps a copy, the way the chair's signature is stamped on a copy of the packet.

| FO10 line | Field | Filled with |
| --- | --- | --- |
| Date | `date` | The date the requester signed |
| Vendor Name | `vendor_name` | The vendor's name |
| Address | `address` | The vendor's street address |
| City/State/Zip | `city_state_zip` | The vendor's city, state and ZIP |
| Telephone | `phone_area_code`, `phone_number` | The vendor's phone, split as on the reimbursement form |
| Email | `email` | The vendor's email, or blank |
| Budget Account | `budget_account` | Blank when the requester signs. Written in when the first signer signs |
| Reason for Payment | `reason` | The request ID, the invoice number and what it's for: "FY27-043, invoice 1042: 2nd grade field trip bus". Without an invoice number: "FY27-043: 2nd grade field trip bus" |
| Payment Account | `payment_account` | Blank when the requester signs. Written in when the first signer signs |
| Payment Amount | `payment_amount` | The amount to pay: "$850.00" |
| Requested By | `requested_by` | The requester's signature, typed or drawn, stamped on the line. Their name and position are printed small at the right end ("Harvey Milk, Teacher - 2nd - Room 106"), as on the *Authorized By* lines |
| Authorized By and Date, twice | `signer_1_…`, `signer_2_…` | Stamped as for a mailed check |
| *For PTA treasurer use* | `treasurer_…` | Never filled |

**Budget Account** starts on the stipend the invoice is paid from, then the event, then blank, as a mailed check's does. The first signer can change it. **Payment Account** is picked from `BILL_PAY_ACCOUNTS`.

Both boxes are blank on the page the requester signs. They record how the PTA pays, which is for the signers to decide. A value printed before the requester signed also couldn't be changed later without covering it up. The first signer's values are written into the two boxes, in the same type as the rest of the form. After that they're locked, as for a mailed check.

## The packets

**The requester-signed packet**, `FY27-043.pdf`, holds:

1. The FO10, filled in and signed on *Requested By*.
2. Every page of the invoice files, in the order attached. Each page is labeled with the request ID and "Invoice, file 1 of 2", the way receipts are labeled.
3. The audit page, as on a reimbursement: who signed, how they signed in, the signature method, when, the IP address and browser, and the consent text.

Its SHA-256 goes in the Sheet and in the emails, as for every packet, and the file is never changed. The request's JSON file is saved beside it, as for every request.

**After the first signature**, the app checks the packet against `pdf_sha256` and copies its first page. It writes in the two accounts, stamps the first signature, and saves the page as `FY27-043-fo10-1.pdf`, with its hash in `fo10_sha256`.

**After the second signature**, the app checks `FY27-043-fo10-1.pdf` and the packet against their hashes. It stamps the second signature on a copy of the FO10, then makes `FY27-043-authorized.pdf`, which holds:

1. The FO10, signed by the requester and both check signers.
2. Every page of the requester-signed packet after its FO10, unchanged: the invoice and the audit page.
3. The authorization page, as for a mailed check. It lists the vendor, its address, the invoice number and the amount where a mailed check's lists the payee and mailing address. It records the SHA-256 of the requester-signed packet and of the first-signature FO10.

The requester-signed FO10 page isn't repeated. The signed FO10 is that page with the accounts and signatures added, and the hash on the authorization page ties it to the original.

**Where the signatures go.** The FO10 is one page whose lines never move. Every signature on it, the requester's included, goes where the template's field is.

A later version is saved as `FY27-043-v2.pdf`, `FY27-043-v2-fo10-1.pdf` and `FY27-043-v2-authorized.pdf`.

## The signer step

The mailed check spec's *When the signer step applies*, *The signers' email and page* and *How a signature is recorded* all apply to an invoice, with these differences:

- **It always applies.** Every invoice goes to the check signers as soon as the requester signs. There's no chair step before it.
- **The email's subject** is "Please authorize: invoice from Bay Bus Co., $850.00 (FY27-043)". After the first signature it's "One more signature: invoice from Bay Bus Co., $850.00 (FY27-043)".
- **The email's body** gives the requester's name and position, the vendor and its address, the invoice number, the due date and what it's for. It also gives the event, the amount, the Budget Account and Payment Account, the requester's note, and the flags below. The requester-signed packet is attached. After the first signature, the FO10 that carries it is attached too.
- **The page** at `/signers/FY27-043?t=…` shows the same summary and flags, the FO10 and the invoice.
- **Not signing for yourself.** The typed name mustn't match the vendor's name or the requester's name, ignoring case, spacing and punctuation: "You can't authorize a payment to yourself."
- **Due dates.** The email and the page show the due date when there is one, and say "Overdue" once it has passed. Nothing else depends on it.

**Worth a second look.** These flags replace the mailed check's. The signer page and every email to the signers and AP show each one that applies:

- The PTA hasn't paid this vendor through the portal before.
- The vendor's address differs from the last invoice from this vendor that went through.
- The invoice has a number, and another request has the same vendor and invoice number: "Invoice 1042 from Bay Bus Co. is also on FY27-031." Any other request that isn't *Returned* counts, whoever sent it and whether or not it's paid.
- The vendor's name or email matches the requester's.

Two vendors match when their names match, ignoring case, spacing and punctuation. Only invoices that went through count for the first two flags, using the mailed check's test. A fake invoice that was sent back therefore can't make the next one look familiar.

The flags are the PTA's checks for a fake invoice and for paying an invoice twice. As for a mailed check, they go to the signers and AP, and never on a PDF the requester receives.

The requester sees the duplicate only when the other request is their own. The form then warns, "You've already asked the PTA to pay invoice 1042 from Bay Bus Co. (FY27-031)", and still lets them sign.

## Paying the right vendor

A fake invoice, or a change to a vendor's bank details, is the usual way a vendor payment is stolen. The rules:

- AP pays only the vendor and the amount on the signed FO10. A bill pay check goes to the address on the FO10.
- The app never asks for the vendor's bank account or routing number. When a vendor is paid by ACH, AP gets the details from the vendor. AP confirms them by phone the first time the PTA pays that vendor by ACH, and whenever the details change *(default)*. The number AP calls is one AP looks up, never one taken from the invoice or an email.
- A change to the vendor, its address or the amount is a new version: *Fix and re-sign*, and both signatures again. AP doesn't act on a change sent by email.
- The packet email to AP says: "Pay only the vendor and amount on the signed FO10. Before paying a vendor by ACH for the first time, or to bank details that have changed, confirm them by phone at a number you look up yourself."
- The AP email, the dashboard and the Paid email take the vendor, its address and the amount from the request's JSON, not the row. The dashboard warns when the row differs, as it does for a mailed check's address.

## Status model

No new statuses. An invoice follows a mailed check's path:

| From | To | Who | Notes |
| --- | --- | --- | --- |
| (signing) | Awaiting signers | The requester, by signing | |
| Awaiting signers | Awaiting signers | The first signer, by signing | `signers_step` becomes *1 of 2 signed* |
| Awaiting signers | Submitted | The second signer, by signing | The authorized packet goes to AP |
| Awaiting signers | Returned | Either signer, by sending it back | Note required |
| Submitted or Approved | Check written | AP, by **Record bill pay** | The date the payment was set up and the bank's confirmation number. The requester sees *Payment set up* |
| Check written | Paid | AP, by **Mark paid** once the bank has paid the vendor | **Record bill pay** has a box that does both steps at once, as it does for mailed checks |
| Submitted, Approved or Check written | Returned | AP, with a note | As today. Returning a request at *Check written* asks AP to confirm they've cancelled the payment at the bank |
| Returned | Awaiting signers | The requester, by *Fix and re-sign* | The new version needs both signatures again |

An invoice awaiting the signers counts against its stipend and its event's budget, as a submitted request does. Like a mailed check, it never goes on without both signatures, and it never times out.

## Notifications

| Event | To | Content |
| --- | --- | --- |
| The requester signs | Each check signer except the requester | The email above, with their own link |
| | Requester | "Sent to the PTA's check signers", with their signed packet attached. It says the PTA gets the authorized packet directly, and the requester will get a copy |
| A signer signs | That signer | A receipt, as for a mailed check, naming the vendor and the amount |
| First signer signs | Every other check signer except the requester | "One more signature needed", with a fresh link |
| Second signer signs | AP, always | The usual packet email, with the authorized packet. It adds the vendor and its address, the invoice number and due date, and "Authorized by Lillie Coit (Dec 10) and Joshua Norton (Dec 11)". It also adds the two accounts, the flags, the requester's and signers' notes, and the line from *Paying the right vendor* |
| | Requester | A copy of the authorized packet |
| A signer sends it back | Requester and AP | The note, who sent it back, and how to fix it |
| AP marks it paid | Requester | "The PTA paid invoice 1042 from Bay Bus Co., $850.00, on Dec 14 (confirmation 4821)." |
| 3 and 7 days with no signature | Each check signer who hasn't signed | The mailed check's reminders cover invoices too, once they're built |

The vendor gets nothing from the portal.

## The requester's side

*My requests* and the request page show an invoice as "Invoice: Bay Bus Co.", with its amount and status. While it waits for the check signers, the page shows the same status lines as a mailed check, and the same **Resend to the check signers** button. Once both have signed, it shows who signed and when, and says "The PTA will pay Bay Bus Co. $850.00." Once AP records the payment, it says *Payment set up*, and then *Paid on Dec 14*. If AP's email fails, the page offers **Send it to the PTA**, exactly as for a mailed check.

A returned invoice's **Fix and re-sign** opens the invoice form, filled in from its JSON with the invoice files reused. Signing again makes the next version.

## Data changes

**Requests tab.** An invoice uses the existing columns this way:

| Column | On an invoice |
| --- | --- |
| `payee_name` | The vendor's name, since the vendor is who gets paid. Phase 3's QuickBooks file takes the supplier from it |
| `pta_position` | The requester's position |
| `phone` | The vendor's phone |
| `address`, `city_zip` | The vendor's address, for display. The request's JSON is what the FO10 and AP use |
| `check_delivery` | Blank |
| `purpose`, `event`, `funding` | As on a reimbursement |
| `line_count` | 1 |
| `receipt_count` | The number of invoice files |
| `total_expense`, `reimbursement_claimed` | The amount to pay |
| `donation_to_pta` | 0 |
| The `signers_*`, `signer_*`, account, `fo10_*` and `authorized_*` columns | As for a mailed check |

New columns are appended to the header on first use:

| Column | Meaning |
| --- | --- |
| `kind` | `invoice`, or blank for a reimbursement. Every earlier row is a reimbursement |
| `requester_name` | The requester's name, on an invoice. On a reimbursement the payee is the requester, so it stays blank |
| `vendor_email` | The vendor's email, if given |
| `invoice_number`, `due_date` | From the form, if given |
| `requester_note` | The requester's note for the PTA |

**Users tab.** One new column, `invoice_payments`: `yes`, `no` or blank.

**The request's JSON** records `kind` and the invoice's fields, and the SHA-256 of the packet it was signed into, as every request's JSON does.

**Environment variables.** One new one, read in `config.ts` and listed in `.env.example` and the README:

| Variable | Meaning |
| --- | --- |
| `INVOICE_PAYMENTS` | `off`, `pilot` or `everyone`, like `MAILED_CHECKS`. Unset means `pilot`. The app refuses to start with any other value |

Invoices use `CHECK_SIGNERS` and `BILL_PAY_ACCOUNTS` as they are.

**Drive.** A request's folder holds the invoice files and the packet, and later the FO10 and the authorized packet. Nothing is deleted.

## How this fits with the rest

- **One test for the signer path.** Today the code decides whether a request goes to the check signers by asking whether its check is mailed (`check_delivery === "mail"`), in many places. Those become one test: does this request need the check signers? It's true for a mailed check or an invoice. That covers submitting and re-signing, the guard in `send-on.ts` that refuses to send AP a request without its authorized packet, and the dashboard. It also covers AP's **Record bill pay**, the flags, and what the requester's page says.
- **The FO10.** `fillFo10` keeps filling a mailed check's FO10. An invoice needs two new steps. The first fills the requester's page, with the accounts left blank and the requester's signature stamped. The second writes in the accounts and stamps the first signature on a copy. `addSecondSignature` and the authorized packet are reused, but the packet's pages are added from its second page on.
- **Prefill.** The reimbursement form's prefill (`lastProfile`) skips invoice rows. The invoice form takes only the requester's name and position, from `requester_name` on an invoice row or `payee_name` on a reimbursement.
- **Stipends and event budgets.** No change. An invoice's row has the `funding`, `event` and `reimbursement_claimed` cells they already count.
- **Dashboard.** An invoice shows *Invoice* where a mailed check shows *Mail*, with the vendor beside the requester, and the due date. The search covers the vendor's name and the invoice number. **Mark sent** reads **Mark paid** on an invoice. Everything else works as for a mailed check: **Record bill pay**, the warning when the row differs from the JSON, and leaving requests that await the signers out of the default view.
- **Budget category.** Phase 2's dropdown starts on the FO10's Budget Account when it names a category, as for a mailed check.
- **CSV.** Adds `kind`, `requester_name`, `invoice_number` and `due_date`.
- **Phase 3 QuickBooks bills.** For an invoice, *Supplier* is the vendor (`payee_name`). *Bill no.* is the vendor's invoice number when there is one, with the request ID in the memo.
- **Weekly digest (2c).** Invoices appear with the rest. An invoice past its due date that isn't Paid is listed first.
- **The guides.** The teacher and volunteer guides gain a section on paying an invoice, shown once `INVOICE_PAYMENTS` is `everyone`. The check signers' guide gains invoices and what their flags mean. The AP guide gains invoices and the rule about bank details.
- **Product spec.** When this is built, its *Overview* and *Non-goals* say the portal also pays vendors' invoices. *Users and roles* gains the invoice option, and the Users tab gains `invoice_payments`.

## Security and privacy

The mailed check spec's *Security and privacy* applies as written: the signer links, who signed, what signers see, IP addresses, referrers, and who gets links. In addition:

- **The vendor's details** are business contact details, but a sole proprietor's address may be their home. They're stored and shared the way a mailed check's address is. They go in the Requests tab, the JSON, the FO10 and the packets, which only the check signers, AP and the admin see.
- **The invoice** may show the vendor's bank details. It goes only to the requester, the check signers and AP, the same people who would see a paper invoice.
- **No W-9s**, which hold Social Security numbers. The form says so beside the upload.
- **Who can switch invoices on.** Anyone who can edit the Users tab, as for mailing. A requester can't switch it on for themselves.

**Rules the server enforces**, whatever the form shows:

- It refuses an invoice while invoices are switched off for that requester. It also refuses one while the signer settings can't take it to the end. It reads the Users row when the requester signs, not the session.
- Every invoice goes to the check signers. The guard that refuses to email AP a mailed request without an authorized packet for its current version covers invoices too.
- Each signature is made once, under the row lock.
- Every FO10 and packet that a signer is shown, is emailed or signs is first checked against its recorded hash.

## Rollout

1. **Pay an invoice.**
   - The `invoice_payments` column and the `INVOICE_PAYMENTS` setting.
   - The **Pay an invoice** button, and the invoice form with its own draft, the event question and the stipend choice.
   - The requester-signed FO10 and packet.
   - The one test for the signer path, so that the signer step, *Send back*, *Fix and re-sign*, the authorized packet and **Send it to the PTA** all take invoices.
   - The invoice flags.
   - The dashboard, **Record bill pay**, **Mark paid** and the Paid email for invoices.
   - Updated help guides. While `INVOICE_PAYMENTS` is `pilot`, the teacher and volunteer guides leave invoices out, and the PTA tells the people trying it what to expect, as for mailing *(default)*.

   Invoices stay hidden until an account is set to `yes`.
2. **Nudge.** Nothing of its own. The mailed check's step 3, the daily reminders to the check signers, covers every request awaiting the signers, invoices included.

**Pilot.**

1. Leave `INVOICE_PAYMENTS` unset. Nobody is offered invoices yet.
2. Set `invoice_payments` to `yes` for one board member. Have them send a small real invoice through, have two other signers sign it, and have AP pay it from the authorized packet.
3. Set `yes` for a few more accounts at a time. Chairs of upcoming events are a good next group, because they handle the most invoices.
4. When it's ready for everyone, set `INVOICE_PAYMENTS` to `everyone` and redeploy.

To pause, set `INVOICE_PAYMENTS` to `off` and redeploy. Invoices already with the signers carry on to AP.

**Order.** Everything this stage builds on is built: the mailed check's steps 1 and 2, and Phase 2b. It can be built before or after Phase 2c.

**Success measures.** The share of the PTA's vendor invoices paid through the portal, the number of days from the requester's signature to the second check signer's, and the number of days to Paid.

## Open questions

Each has a default. The build follows it unless it is changed here.

| # | Topic | Proposed default |
| --- | --- | --- |
| 1 | The "original signed request for payment" | The requester's signature on the FO10's *Requested By* line, with the audit page, is the signed request the FO10 asks for. The alternative is to also fill in the PTA's *Payment Authorization / Request for Reimbursement* form, which the app already builds, with the vendor as payee, and have the requester sign that too. The treasurer should confirm which one the PTA's audit expects |
| 2 | Which check signers sign | As for a mailed check: every check signer but the requester is emailed, any one of them signs first, and any other signs second. The alternative is a set order, with the first signer named in the settings |
| 3 | The event chair | Not asked, since the FO10 has no line for a chair and the requester is often the chair. The alternative is the chair's step before the signers, as for a reimbursement, with the chair's signature on an extra page |
| 4 | Confirming bank details | A line in AP's email asking for a phone check before a vendor's first ACH payment, and after its details change. The alternative is a required box on **Record bill pay** for a vendor the PTA hasn't paid before |
| 5 | A large invoice | No limit. The two check signers decide. The alternative is a third signature above a set amount |
| 6 | Several invoices from one vendor | One invoice per request. The alternative is several invoices paid as one payment, with each invoice number on the FO10 |
| 7 | Offering invoices to everyone | `INVOICE_PAYMENTS=everyone`, as for mailing |
| 8 | The guides during the pilot | They leave invoices out, as for mailing |
