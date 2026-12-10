# Invoice Payment — Spec

Dec 9, 2026 · Draft v0.3 · Companion to the *Teacher Reimbursement Portal — Product Spec* (v0.8), the *Mailed Check — Spec* (v0.9), the *Event Chair Signature — Spec* (v0.4) and the *Phase 2 — AP Workflow Spec* (v0.6), which stay the source of truth for what they decide. Step 1 of the rollout (*Pay an invoice*) is built.

## Overview

The portal pays people back. It can't yet pay a vendor's bill. When a teacher books a field trip bus or a chair hires a DJ for the Fun Run, the vendor sends an invoice, and the PTA pays it from its bank by bill pay or ACH. CAPTA's rules for those payments are the ones the mailed check already follows. Every such payment needs an *Authorization for Payment via Electronic Services* form (FO10), signed by two authorized check signers before the payment is set up, with the invoices and the signed request for payment attached. Today those forms are printed, filled in by hand, signed, scanned and emailed around.

The signed request for payment is the PTA's *Payment Authorization / Request for Reimbursement* form, the one the portal already fills in for every reimbursement. Its title covers both uses. For an invoice, the vendor is the payee and the invoice is the receipt.

So this stage treats an invoice as a request whose payee is a vendor. For an account that can pay invoices, the request form opens with a new question, **Who is the PTA paying?** The answer is either the requester or a vendor. For a vendor, the requester types the vendor's details from the invoice, says what it's for and how much to pay, attaches the invoice, and signs. The app fills in the PTA's form for the vendor and builds the packet as it does for any request.

From there an invoice takes the mailed check's path, which is already built. For a request for an event, the event's chair signs the VP/Chairman line. The app then fills in the FO10 and emails each check signer a link of their own. Two different signers sign it, and the authorized packet goes straight to AP, who pays the vendor at the bank.

What's new is the vendor as payee, on the form and in the packet, and the checks that matter when the payee is a vendor rather than the requester. The chair step, the signer step, the Signatures tab, *Send back*, *Fix and re-sign*, the FO10, the authorized packet and AP's **Record bill pay** are all reused as they are.

Reimbursements, including mailed checks, work exactly as they do today.

Paying invoices is switched on one account at a time at first, through a new column in the Users tab, the same way mailing was.

**Defaults.** Choices marked *(default)* are proposals. Each is listed again under *Open questions*, and the build follows the default unless it is changed there.

## Decisions

| Topic | Decision |
| --- | --- |
| What it pays | An invoice the PTA owes a vendor and hasn't paid yet. Money the requester has already spent is a reimbursement, as today |
| How it's paid | Through the bank, by bill pay or ACH. AP chooses at the bank. The app doesn't connect to the bank |
| The forms | Both, as for a mailed check. The requester signs the PTA's *Payment Authorization / Request for Reimbursement* form, filled in for the vendor. The two check signers sign the FO10 *(decided Dec 9)* |
| Where it starts | On the request form, with a new first question, **Who is the PTA paying?** It shows only to accounts that can pay invoices |
| What's attached | The invoice, as the form's receipt |
| Who signs | The requester, then the event's chair for a request for an event, then two different check signers. This is the mailed check's path. Neither signer may be the requester |
| Where it goes | Straight to AP once both check signers have signed, with a copy to the requester, whatever `SEND_PACKETS_TO` says |
| Event chair | Signs the VP/Chairman line, as for any request for an event. It's skipped when the requester chairs the event *(default)* |
| Stipends and event budgets | An invoice counts against the stipend and the event it names, like a reimbursement |
| Budget Account and Payment Account | As for a mailed check: the app proposes the Budget Account, and the first signer confirms it and picks the Payment Account |
| The vendor's bank details | Never collected or stored by the app. AP gets them from the vendor and confirms them by phone (see *Paying the right vendor*) |
| Who can pay invoices | During the pilot, only requesters whose Users row has `invoice_payments` set to `yes`. Later everyone, once `INVOICE_PAYMENTS` is `everyone`, except accounts set to `no` |
| Statuses | No new ones. An invoice goes through the mailed check's statuses: *Awaiting chair* for an event, *Awaiting signers*, *Submitted*, *Check written* (shown as *Payment set up*) and *Paid* |
| Request IDs | The same sequence as reimbursements, in the same Requests tab, marked by a new `kind` column |

## What CAPTA requires

The rules are the ones listed in the *Mailed Check — Spec*, under *What CAPTA requires*. The copy of the FO10 sent for this stage is the July 2023 toolkit printing. Its title reads *Authorization for Payment via EFT/ACH/Bank Bill Pay Services*, and the November 2024 printing's reads *Authorization for Payment via Electronic Services (Debit/ACH/EFT/Bank Bill Pay)*. Both carry the 07/2022 revision and the same lines. The app's template is made from the newer printing, so no new template is needed.

| Rule | In the portal |
| --- | --- |
| An FO10 for every EFT, ACH or bill pay payment | The app fills one in for every invoice, as for every mailed check |
| Signed by two authorized check signers | Two different signers, each through a link sent to their own address |
| Signed before any transfer is initiated | AP gets the packet only after both have signed |
| Attach all invoices | The invoice is the form's receipt, behind it in every packet |
| Attach the original signed request for payment | The PTA's *Payment Authorization / Request for Reimbursement* form, filled in for the vendor and signed by the requester (and by the chair, for an event) *(decided Dec 9)* |
| Signatures by facsimile copy are accepted | Everyone signs electronically, as for a mailed check |

## Goals and non-goals

**Goals**

- A requester can ask the PTA to pay an invoice from a phone in under 5 minutes: type the vendor's details, attach the invoice and sign. It's the request form they already know, with the vendor in place of themselves.
- Every invoice reaches AP with the PTA's form signed by the requester (and the chair, for an event) and an FO10 signed by two check signers, with the invoice attached. Nobody prints, fills in, scans or forwards either form.
- The two check signatures come from two different check signers' own addresses, neither of them the requester's.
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
- The *For PTA treasurer use* blocks on both forms, which stay blank.
- Stopping two check signers who work together, as in the mailed check spec.

## Who is involved

| Role | How they get it | What they do |
| --- | --- | --- |
| Requester | The Users tab, as today | Answers **A vendor** when invoices are switched on for their account, enters the vendor's details, attaches the invoice and signs. Sees who the request is waiting for, and can resend the chair and signer emails |
| Event chair | The Events tab, as in the chair spec. Called the event's Budget Steward in everything people read | Signs the VP/Chairman line first when the invoice is for their event, as for any request |
| Check signer | Listed in `CHECK_SIGNERS`, as for mailed checks | Opens the request from their own emailed link, then signs an *Authorized By* line or sends it back with a note. The first to sign confirms the Budget Account and picks the Payment Account |
| AP | As today | Gets the packet once two signers have signed, confirms the vendor's bank details when that's needed, pays at the bank, and records the payment |
| Admin | Sets `INVOICE_PAYMENTS` and the `invoice_payments` column in the Users tab | During the pilot, switches invoices on one account at a time |

## The form

**The choice.** For an account that can pay invoices, the request form opens with **Who is the PTA paying?**

- **Me, for something I bought.** It starts selected, and the form is the one used today.
- **A vendor, for an invoice.** The form changes as below.

*My requests* also gets a **Pay an invoice** button, which opens the form with the vendor chosen. Accounts that can't pay invoices see neither the question nor the button. With the vendor chosen, a help line says "Already paid it yourself? Choose *Me* and you'll be paid back."

**What changes for a vendor**

| Part of the form | For an invoice |
| --- | --- |
| Your details | Your name and PTA position, as today. No phone: the phone on the form is the vendor's |
| How should you get the check? | Not asked. The vendor is paid by bill pay or ACH |
| The vendor | New: the vendor's name, address, phone and email (see below) |
| The invoice | New: the invoice number and the due date (see below) |
| Expenditure was for | As today |
| Which PTA event was this for? | As today, guessed from the purpose |
| Line items | One line, for the invoice. Its amount is the amount to pay, which may be less than the invoice's total for a deposit. Its receipt is the invoice: one or more files, so the vendor's quote or contract can go with it. It has the usual **Paid from** choice. Its description is filled in for the requester: "Invoice 1042 from Bay Bus Co." |
| Not claimed – donate to the PTA | Not asked |
| Note for the PTA | New, optional, up to 300 characters, such as "Vendor asked to be paid by ACH". Goes to the check signers and AP, not on either form |

**The new fields**

| Field | Example | Rules |
| --- | --- | --- |
| Vendor name | Bay Bus Co. | Required. Up to 60 characters: letters, numbers, spaces and `. , # - / ' & ( )` |
| Street address | 500 Market St Ste 200 | Required. The mailed check's rules: one line, up to 40 characters |
| City, state and ZIP | San Francisco, CA 94105 | Required. The mailed check's rules, ending in a ZIP |
| Vendor phone | (415) 555-0142 | Optional. At least 7 digits when given |
| Vendor email | billing@example.com | Optional |
| Invoice number | 1042 | Optional. Up to 20 characters: letters, numbers, spaces and `- / # .` |
| Due date | Dec 18, 2026 | Optional |

Too-long text in the vendor's name and address is refused rather than shrunk, for the reason the mailed check spec gives: the FO10 then prints exactly what the emails say.

**Filled in for next time.** The choice always starts on *Me*. Only the requester's name and position carry over, from their last request of either kind, and the vendor's details start blank every time. The prefill for *Me* skips invoice requests, so a vendor's name, phone or address never turns up as the payee on a reimbursement. The draft keeps what's been typed for both answers, so switching back and forth loses nothing.

**Before signing.** The preview shows the PTA's form filled in for the vendor, with the invoice behind it. It says what happens next:

- "After you sign, two of the PTA's check signers approve the payment. Then the PTA pays Bay Bus Co. $850.00."
- For an event: "After you sign, this goes to the Fun Run Budget Steward to sign, then to two of the PTA's check signers. Then the PTA pays Bay Bus Co. $850.00."

The requester signs it the same way as any request.

**Who is offered invoices.** The Users tab gains an `invoice_payments` column, which works like `mailed_checks`:

| `invoice_payments` | Invoices for that account |
| --- | --- |
| `yes` | Offered |
| `no` | Not offered |
| Blank, or anything else | Follows `INVOICE_PAYMENTS`. Not offered while it's `pilot`, which is the default, and offered once it's `everyone` |

`INVOICE_PAYMENTS` set to `off` hides invoices from every account. They're also hidden from everyone while `CHECK_SIGNERS` or `BILL_PAY_ACCOUNTS` isn't set. They're hidden from a requester who is a check signer when fewer than two other signers are listed. The server refuses an invoice in each of these cases. It reads the account's row when the form opens and again when the requester signs, as it does for mailing. A draft that chose the vendor, from an account invoices have since been switched off for, asks the requester to choose again and keeps what they typed.

## The PTA's form for a vendor

The app fills in its copy of the PTA's form the same way as for any request. For an invoice, these lines differ:

| Form line | For an invoice |
| --- | --- |
| Name of Payee | The vendor's name |
| PTA Position | "Vendor" |
| Address, City/Zip | The vendor's street address, and its city, state and ZIP. Shrunk to fit the boxes, as the form's other fields are |
| Telephone, Email | The vendor's phone and email, each blank when the requester gave none |
| The note in the margin | "Payment: invoice, by bill pay or ACH, with an FO10", in place of the check delivery note |
| List Expenditures | One row: "Invoice 1042 from Bay Bus Co.", $850.00 |
| The totals | The amount to pay, as the total expense, the total claimed and the reimbursement claimed. No donation |
| Signature, Date | The requester's signature, as today. Their name and position are printed small at the right end of the line: "Requested by Harvey Milk, Teacher - 2nd - Room 106". On every other request the payee and the signer are the same person, so the form needs no name there |
| Signature of VP/Chairman | The event's chair, for a request for an event, as today |

A reimbursement leaves Address and City/Zip blank, so the event chair never sees a requester's home address. A vendor's address belongs on its request for payment, and it's a business address, so for an invoice those boxes are filled.

## The FO10

The FO10 works exactly as for a mailed check. The app fills it in fresh from the request's JSON, checked against the packet's hash. It's unsigned for the first signer to review, and then each signature is stamped on its *Authorized By* line. Only what some lines say is different:

| FO10 line | For an invoice |
| --- | --- |
| Vendor Name | The vendor's name |
| Address, City/State/Zip | The vendor's address |
| Telephone, Email | The vendor's phone and email, each blank when the requester gave none |
| Reason for Payment | The request ID, the invoice number and what it's for: "FY27-043, invoice 1042: 2nd grade field trip bus". Without an invoice number: "FY27-043: 2nd grade field trip bus" |
| Payment Amount | The amount to pay: "$850.00" |
| Requested By | The requester's name and position: "Harvey Milk, Teacher - 2nd - Room 106". Printed, not signed, as on a mailed check's FO10. The requester's signature is on the PTA's form |

The Date line, the Budget Account, the Payment Account and the two *Authorized By* lines are filled in as for a mailed check.

## The packets

All of them are the mailed check's, with the vendor as payee:

1. **The requester-signed packet**, `FY27-043.pdf`. It holds the PTA's form filled in for the vendor, the invoice's pages labeled as a receipt's are, and the audit page.
2. **The co-signed packet**, `FY27-043-cosigned.pdf`, for a request for an event, once the chair signs.
3. **The first-signature FO10**, `FY27-043-fo10-1.pdf`.
4. **The authorized packet**, `FY27-043-authorized.pdf`. It holds the signed FO10, then every page of the co-signed or requester-signed packet unchanged, then the authorization page. The authorization page lists the vendor, its address, the invoice number and the amount where a mailed check's lists the payee and mailing address.

Each is checked against its recorded hash before it's used, and a later version is saved as `FY27-043-v2.pdf` and so on, all as today.

## The signer step

The mailed check spec's *When the signer step applies*, *The signers' email and page* and *How a signature is recorded* all apply to an invoice. Every invoice reaches the check signers, after the chair when there is one. These things differ:

- **The email's subject** is "Please authorize: invoice from Bay Bus Co., $850.00 (FY27-043)". After the first signature it's "One more signature: invoice from Bay Bus Co., $850.00 (FY27-043)".
- **The email's body** gives the requester's name and position, the vendor and its address, the invoice number, the due date and what it's for. It also gives the event, the amount, the Budget Account and Payment Account, the requester's note, and the flags below. For an event request, it names the chair who signed.
- **The page** at `/signers/FY27-043?t=…` shows the same summary and flags, the FO10 and the packet with the invoice.
- **Not signing for yourself.** The typed name mustn't match the vendor's name or the requester's name, ignoring case, spacing and punctuation: "You can't authorize a payment to yourself."
- **Due dates.** The email and the page show the due date when there is one, and say "Overdue" once it has passed. Nothing else depends on it.

**Worth a second look.** These flags replace the mailed check's. The signer page and every email to the signers and AP show each one that applies:

- The PTA hasn't paid this vendor through the portal before.
- The vendor's address differs from the last invoice from this vendor that went through.
- The invoice has a number, and another request has the same vendor and invoice number: "Invoice 1042 from Bay Bus Co. is also on FY27-031." Any other request that isn't *Returned* counts, whoever sent it and whether or not it's paid.
- The vendor's name or email matches the requester's.

Two vendors match when their names match, ignoring case, spacing and punctuation. Only invoices that went through count for the first two flags, using the mailed check's test. A fake invoice that was sent back therefore can't make the next one look familiar.

The flags are the PTA's checks for a fake invoice and for paying an invoice twice. As for a mailed check, they go to the signers and AP, and never on a PDF the requester receives. The chair doesn't see them either.

The requester sees the duplicate only when the other request is their own. The form then warns, "You've already asked the PTA to pay invoice 1042 from Bay Bus Co. (FY27-031)", and still lets them sign.

## Paying the right vendor

A fake invoice, or a change to a vendor's bank details, is the usual way a vendor payment is stolen. The rules:

- AP pays only the vendor and the amount on the signed FO10. A bill pay check goes to the address on the FO10.
- The app never asks for the vendor's bank account or routing number. When a vendor is paid by ACH, AP gets the details from the vendor. AP confirms them by phone the first time the PTA pays that vendor by ACH, and whenever the details change *(default)*. The number AP calls is one AP looks up, never one taken from the invoice or an email.
- A change to the vendor, its address or the amount is a new version: *Fix and re-sign*, and every signature again. AP doesn't act on a change sent by email.
- The packet email to AP says: "Pay only the vendor and amount on the signed FO10. Before paying a vendor by ACH for the first time, or to bank details that have changed, confirm them by phone at a number you look up yourself."
- The AP email, the dashboard and the Paid email take the vendor, its address and the amount from the request's JSON, not the row. The dashboard warns when the row differs, as it does for a mailed check's address.

## Status model

No new statuses. An invoice follows a mailed check's path:

| From | To | Who | Notes |
| --- | --- | --- | --- |
| (signing) | Awaiting chair | The requester, by signing an invoice for an event they don't chair | As in the chair spec |
| (signing) | Awaiting signers | The requester, by signing any other invoice | |
| Awaiting chair | Awaiting signers | The chair, by signing | Refused while the signer settings can't take it to the end, as for a mailed check |
| Awaiting chair | Returned | The chair, by sending it back | Note required |
| Awaiting signers | Awaiting signers | The first signer, by signing | `signers_step` becomes *1 of 2 signed* |
| Awaiting signers | Submitted | The second signer, by signing | The authorized packet goes to AP |
| Awaiting signers | Returned | Either signer, by sending it back | Note required |
| Submitted or Approved | Check written | AP, by **Record bill pay** | The date the payment was set up and the bank's confirmation number. The requester sees *Payment set up* |
| Check written | Paid | AP, by **Mark paid** once the bank has paid the vendor | **Record bill pay** has a box that does both steps at once, as it does for mailed checks |
| Submitted, Approved or Check written | Returned | AP, with a note | As today. Returning a request at *Check written* asks AP to confirm they've cancelled the payment at the bank |
| Returned | Awaiting chair or Awaiting signers | The requester, by *Fix and re-sign* | The new version needs every signature again |

An invoice awaiting the chair or the signers counts against its stipend and its event's budget, as a submitted request does. Like a mailed check, it never goes on without both check signatures, and it never times out.

## Notifications

The chair's emails are the chair spec's, with "Invoice from Bay Bus Co." in their summary. The rest:

| Event | To | Content |
| --- | --- | --- |
| The signer step starts | Each check signer except the requester | The email above, with their own link |
| | Requester, when there was no chair step | "Sent to the PTA's check signers", with their signed packet attached. It says the PTA gets the authorized packet directly, and the requester will get a copy |
| A signer signs | That signer | A receipt, as for a mailed check, naming the vendor and the amount |
| First signer signs | Every other check signer except the requester | "One more signature needed", with a fresh link |
| Second signer signs | AP, always | The usual packet email, with the authorized packet. It adds the vendor and its address, the invoice number and due date, and "Authorized by Lillie Coit (Dec 10) and Joshua Norton (Dec 11)". It also adds the two accounts, the flags, the requester's, chair's and signers' notes, and the line from *Paying the right vendor* |
| | Requester | A copy of the authorized packet |
| A signer sends it back | Requester and AP | The note, who sent it back, and how to fix it |
| AP marks it paid | Requester | "The PTA paid invoice 1042 from Bay Bus Co., $850.00, on Dec 14 (confirmation 4821)." |
| 3 and 7 days with no signature | Each check signer who hasn't signed | The mailed check's reminders cover invoices too, once they're built |

The vendor gets nothing from the portal.

## The requester's side

*My requests* and the request page show an invoice as "Invoice: Bay Bus Co.", with its amount and status. While it waits for the chair or the check signers, the page shows the same status lines and **Resend** buttons as a mailed check. Once both check signers have signed, it shows who signed and when, and says "The PTA will pay Bay Bus Co. $850.00." Once AP records the payment, it says *Payment set up*, and then *Paid on Dec 14*. If AP's email fails, the page offers **Send it to the PTA**, exactly as for a mailed check.

A returned invoice's **Fix and re-sign** opens the form with the vendor chosen, filled in from its JSON with the invoice files reused. The choice of payee can't change on a fix. Signing again makes the next version.

## Data changes

**Requests tab.** An invoice uses the existing columns this way:

| Column | On an invoice |
| --- | --- |
| `payee_name` | The vendor's name, as on the form. Phase 3's QuickBooks file takes the supplier from it |
| `pta_position` | The requester's position. The form prints "Vendor" |
| `phone` | The vendor's phone, if given |
| `address`, `city_zip` | The vendor's address, for display. The request's JSON is what the forms and AP use |
| `check_delivery` | Blank |
| `purpose`, `event`, `funding` | As on a reimbursement |
| `line_count` | 1 |
| `receipt_count` | The number of invoice files |
| `total_expense`, `reimbursement_claimed` | The amount to pay |
| `donation_to_pta` | 0 |
| The `chair_*`, `signers_*`, `signer_*`, account, `fo10_*` and `authorized_*` columns | As for a mailed check |

New columns are appended to the header on first use:

| Column | Meaning |
| --- | --- |
| `kind` | `invoice`, or blank for a reimbursement. Every earlier row is a reimbursement |
| `requester_name` | The requester's name, on an invoice. On a reimbursement the payee is the requester, so it stays blank |
| `vendor_email` | The vendor's email, if given |
| `invoice_number`, `due_date` | From the form, if given |
| `requester_note` | The requester's note for the PTA |

**Users tab.** One new column, `invoice_payments`: `yes`, `no` or blank.

**The request's JSON** records `kind`, the requester's name and the invoice's fields, besides what every request's JSON records.

**Environment variables.** One new one, read in `config.ts` and listed in `.env.example` and the README:

| Variable | Meaning |
| --- | --- |
| `INVOICE_PAYMENTS` | `off`, `pilot` or `everyone`, like `MAILED_CHECKS`. Unset means `pilot`. The app refuses to start with any other value |

Invoices use `CHECK_SIGNERS` and `BILL_PAY_ACCOUNTS` as they are.

**Drive.** Nothing new. A request's folder holds the invoice files where receipts go, and the same packets as a mailed check.

## How this fits with the rest

- **One test for the signer path.** Today the code decides whether a request goes to the check signers by asking whether its check is mailed (`check_delivery === "mail"`), in many places. Those become one test: does this request need the check signers? It's true for a mailed check or an invoice. That covers submitting and re-signing, the chair's signature handing on, the guard in `send-on.ts` that refuses to send AP a request without its authorized packet, and the dashboard. It also covers AP's **Record bill pay**, the flags, and what the requester's page says.
- **The packet.** The packet builder gains the vendor as payee: the lines in *The PTA's form for a vendor*, the margin note, and the requester's name at the end of the Signature line. Receipts, the audit page, the chair's co-signing and versions don't change.
- **The FO10.** `fo10Details` fills in the vendor's details, the invoice's reason and the requester's name for an invoice. `fillFo10`, `addSecondSignature` and the authorized packet are reused unchanged.
- **The form.** `NewRequestForm` gains the first question and the vendor's fields. The request schema gains `kind` and the invoice's fields, with the rules above, and hides the check delivery and donation for an invoice.
- **Prefill.** `profileFrom` takes the requester's name and position from their last request of either kind: `requester_name` on an invoice row, `payee_name` on a reimbursement. Their phone, check delivery and address come from reimbursements only, so a vendor's never turns up as theirs.
- **Stipends and event budgets.** No change. An invoice's row has the `funding`, `event` and `reimbursement_claimed` cells they already count.
- **The chair.** No change beyond the summary line. The chair's page and email already show the packet, which now names the vendor.
- **Dashboard.** An invoice shows *Invoice* where a mailed check shows *Mail*, with the vendor beside the requester, and the due date. The search covers the vendor's name and the invoice number. **Mark sent** reads **Mark paid** on an invoice. Everything else works as for a mailed check: **Record bill pay**, the warning when the row differs from the JSON, and leaving requests that await the chair or the signers out of the default view.
- **Budget category.** Phase 2's dropdown starts on the FO10's Budget Account when it names a category, as for a mailed check.
- **CSV.** Adds `kind`, `requester_name`, `invoice_number` and `due_date`.
- **Phase 3 QuickBooks bills.** For an invoice, *Supplier* is the vendor (`payee_name`). *Bill no.* is the vendor's invoice number when there is one, with the request ID in the memo.
- **Weekly digest (2c).** Invoices appear with the rest. An invoice past its due date that isn't Paid is listed first.
- **The guides.** The teacher and volunteer guides gain a section on paying an invoice, shown once `INVOICE_PAYMENTS` is `everyone`. The chairs' guide says a chair may be asked to sign an invoice for their event. The check signers' guide gains invoices and what their flags mean. The AP guide gains invoices and the rule about bank details.
- **Product spec.** Its v0.9 says the portal also pays vendors' invoices, in its *Overview* and *Non-goals*. *Users and roles*, the form's fields and its *Decisions* have the vendor choice and the Users tab's `invoice_payments`.

## Security and privacy

The mailed check spec's *Security and privacy* applies as written: the signer links, who signed, what signers see, IP addresses, referrers, and who gets links. So does the chair spec's for the chair. In addition:

- **The vendor's details** are business contact details, but a sole proprietor's address may be their home. They go in the Requests tab, the JSON, both forms and the packets. Those are shared only with the requester, the chair for an event request, the check signers, AP and the admin.
- **The invoice** may show the vendor's bank details. It goes only to the people who'd see a paper invoice: the requester, the chair for an event request, the check signers and AP.
- **No W-9s**, which hold Social Security numbers. The form says so beside the upload.
- **Who can switch invoices on.** Anyone who can edit the Users tab, as for mailing. A requester can't switch it on for themselves.

**Rules the server enforces**, whatever the form shows:

- It refuses an invoice while invoices are switched off for that requester. It also refuses one while the signer settings can't take it to the end. It reads the Users row when the requester signs, not the session.
- Every invoice goes to the check signers, after the chair when there is one. The guard that refuses to email AP a mailed request without an authorized packet for its current version covers invoices too.
- Each signature is made once, under the row lock.
- Every packet and FO10 that a chair or signer is shown, is emailed or signs is first checked against its recorded hash.

## Rollout

1. **Pay an invoice.** *Built Dec 9, 2026* (PR #11).
   - The `invoice_payments` column and the `INVOICE_PAYMENTS` setting.
   - **Who is the PTA paying?** on the request form, the vendor's fields, and the **Pay an invoice** button.
   - The PTA's form filled in for a vendor, and the FO10's lines for an invoice.
   - The one test for the signer path, so that the chair and signer steps, *Send back*, *Fix and re-sign*, the authorized packet and **Send it to the PTA** all take invoices.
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

To pause, set `INVOICE_PAYMENTS` to `off` and redeploy. Invoices already with the chair or the signers carry on to AP.

**Order.** Everything this stage builds on is built: the chair spec's steps 1 and 2, the mailed check's steps 1 and 2, and Phase 2b. It can be built before or after Phase 2c.

**Success measures.** The share of the PTA's vendor invoices paid through the portal, the number of days from the requester's signature to the second check signer's, and the number of days to Paid.

## Open questions

Each has a default. The build follows it unless it is changed here.

| # | Topic | Proposed default |
| --- | --- | --- |
| 1 | The "original signed request for payment" | **Answered Dec 9:** the requester signs the PTA's *Payment Authorization / Request for Reimbursement* form, filled in for the vendor (see *The PTA's form for a vendor*) |
| 2 | Which check signers sign | As for a mailed check: every check signer but the requester is emailed, any one of them signs first, and any other signs second. The alternative is a set order, with the first signer named in the settings |
| 3 | The event chair | Signs the VP/Chairman line, as for any request for an event, now that the PTA's form is in the packet. A requester who chairs the event skips it. The alternative is no chair step for invoices, so they go from the requester straight to the check signers |
| 4 | Confirming bank details | A line in AP's email asking for a phone check before a vendor's first ACH payment, and after its details change. The alternative is a required box on **Record bill pay** for a vendor the PTA hasn't paid before |
| 5 | A large invoice | No limit. The two check signers decide. The alternative is a third signature above a set amount |
| 6 | Several invoices from one vendor | One invoice per request. The alternative is several invoices paid as one payment, one line each on the PTA's form, with each invoice number on the FO10 |
| 7 | Offering invoices to everyone | `INVOICE_PAYMENTS=everyone`, as for mailing |
| 8 | The guides during the pilot | They leave invoices out, as for mailing |
| 9 | A signature on the FO10's *Requested By* line | No. The requester signs the PTA's form, and *Requested By* carries their name in print, as on a mailed check's FO10. With a signature there, the app could no longer fill the FO10 in fresh, and every later signature would have to be stamped on a copy of the requester's page instead |

## Changes since v0.2

- Quoted text calls the event chair the Budget Steward, the PTA's name for the role, as the *Event Chair Signature — Spec* now decides for everything people read.
- Step 1 is built (Dec 9, PR #11). The build settled what this spec left open:
  - The check signers' guide always describes invoices, as it does mailed checks. The AP guide describes them whenever `CHECK_SIGNERS` and `BILL_PAY_ACCOUNTS` are set, since AP pays the pilot's too, and the Budget Stewards' guide does unless `INVOICE_PAYMENTS` is `off`.
  - The form's draft keeps the answers for both payees, so switching between *Me* and a vendor loses nothing.
- The vendor's phone is optional, like its email (decided Dec 9, after step 1 was built). When there is none, both forms' Telephone lines are blank, and the emails and pages leave it out.

## Changes since v0.1

- The requester now signs the PTA's *Payment Authorization / Request for Reimbursement* form, filled in for the vendor, as the signed request for payment the FO10 asks for (open question 1, answered Dec 9).
- An invoice is now a request whose payee is a vendor. It starts from a new first question on the request form, **Who is the PTA paying?**, rather than a separate form at `/invoices/new`. The invoice is the form's one receipt.
- An invoice takes the mailed check's path unchanged: the chair for an event request, then the two check signers, then AP. The event chair now signs, because the PTA's form has the VP/Chairman line (open question 3's default changed).
- The FO10 goes back to the mailed check's: filled in fresh from the request's JSON, with *Requested By* printed rather than signed. v0.1's requester-signed FO10, its blank account boxes and its new stamping steps are gone. A new open question 9 asks whether *Requested By* should be signed too.
