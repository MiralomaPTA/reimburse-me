# Teacher Reimbursement Portal — Product Spec

Dec 9, 2026 · @Russ · Draft v0.9

## Overview

A web form on miralomasf.com where a teacher uploads receipts, fills in a few details, and gets back one signed PDF (reimbursement form + receipts) emailed to ap@miralomasf.com (which includes the treasurer). It replaces today's paper form, separate receipt copies, and hand-delivery to the treasurer.

**Problem today:** teachers fill out a paper or emailed form, photocopy or photograph receipts, sign by hand, and get it to the treasurer. Packets arrive incomplete (missing receipts, budget line, or signature), the treasurer chases details, and there is no single place to see what is pending or paid.

**What the portal does:** collects the request in a structured form, assembles a standard PDF with the receipts attached, captures the teacher's signature electronically, gets the event chair's signature when the money was spent on a PTA event, notifies the treasurer, and tracks the request through approval and payment. Each request also says which stipend it comes from, and teachers and staff can see how much of each stipend is left. For accounts it's switched on for, a request can also pay a vendor's invoice, with the vendor as the payee and the invoice as the receipt (see *Invoice Payment — Spec*).

## Goals and non-goals

**Goals**

- A teacher can submit a complete request from a phone in under 5 minutes, including photographing receipts.
- Every submission produces one PDF: the PTA reimbursement form on page 1, receipts on the following pages.
- The teacher signs electronically; no printing or scanning.
- The treasurer gets a complete, consistent packet every time and can see all open requests in one list.
- Teachers and staff with a stipend can see how much is left before they spend, and the treasurer sees which stipend every request comes from.
- Zero added running cost: no paid services or subscriptions (hard requirement). Sized for about 50 requests a month.

**Non-goals (for now)**

- Issuing payment. Teachers stay on paper checks, and AP pays vendors' invoices from the bank by bill pay or ACH; the portal only records the check number and date, or the bank's confirmation.
- Replacing the PTA's bookkeeping software. The portal shows where each stipend stands so requesters can plan, but it never blocks a request for going over; the treasurer's books stay the record.
- Purchase pre-approval or purchase orders.
- Checking who a requester is beyond the one-time approval of their email address. The PTA still only reimburses staff and approved volunteers, and AP confirms that at review.

## Users and roles

| Role | Who | What they do in the portal |
| --- | --- | --- |
| Teacher | Classroom teachers, each approved once by email address; `role` = teacher in the Users tab | Submit requests, choose which stipend each comes from, sign, see their own requests and their stipends |
| Staff or volunteer | Other staff and approved volunteers, approved the same way; `role` = requester | Submit requests, sign, see their own requests. Staff with their own stipend also choose whether each request comes from it |
| AP team | Everyone on ap@miralomasf.com, including the treasurer | Approve new requester addresses and mark each as teacher or staff, receive every signed packet, review, assign the budget category, return with a note, mark paid with check number. The treasurer keeps the Stipends tab's amounts current each fiscal year |
| Event chair | The chair of a PTA event, listed in the Events tab; no Users row or sign-in | Opens a request for their event from an emailed link, sees what's left of the event's budget, and signs the form's VP/Chairman line |
| Admin | PTA tech volunteer | Maintain the Users, Stipends and Events tabs of the request-log Sheet: pre-approve addresses, set roles, grades and stipends, list events and their chairs, fix mistakes |

The requester signs every request. A request for a PTA event is also signed by that event's chair, on the form's *Signature of VP/Chairman for Program/Event* line, before it goes on to AP; see *Event Chair Signature — Spec* (same folder). For any other request, and when the requester chairs the event, that line stays blank. An account invoices are switched on for can also ask the PTA to pay a vendor's invoice: the vendor is the payee, and the requester signs as the one who asked (see *Invoice Payment — Spec*). The *For PTA treasurer use* block always stays blank for AP to handle outside the portal.

Sign-in uses one-time links emailed to the requester: no passwords and no Google account. Links expire after 15 minutes and work once. Who may sign in is the *Users* tab of the request-log Sheet:

- An approved address gets a sign-in link, at most one a minute.
- An unknown address gets nothing. It is added to the tab as pending, and one email goes to the approver address (ap@miralomasf.com by default) with an approve/deny link that works for 7 days. On the approval page the approver says whether they are a teacher (and which grades) or staff, and can enter a staff stipend. Approving flips the row and emails the teacher a sign-in link right away; denying is silent. Repeat requests from a pending or denied address send nothing.
- The admin can paste staff addresses into the tab as approved ahead of time, with their role, grade and stipend, so most teachers never wait.

Because nothing is ever emailed to an unknown address, the form can't be used to spam strangers; the worst case is a bounded trickle of approval requests to ap@, capped at 20 new pending addresses a day. The tab's *role* column (requester, teacher, ap, admin) marks who gets the teacher stipends and is also the AP list that unlocks the dashboard in Phase 2. The approval page only chooses between teacher and requester; ap and admin are set in the Sheet, and approving never changes them.

The reply to a sign-in request says whether a link was sent or the address was queued for approval, so it reveals whether an address is on the list. Accepted: the list is school staff and approved volunteers, nothing is emailed to the address either way, and one vague reply would leave a new teacher unsure whether to wait for approval or check spam. Every page and API call re-reads the Users row, so a denied or deleted address loses access at once, not when its 30-day session runs out.

## User flow

&#91;embedded content: request flow · teacher and treasurer, 1 decision\]

The teacher's whole job ends at signing; the PDF is built and sent automatically. A request for a PTA event goes to the event's chair to sign first (not shown in the diagram). A returned request, sent back by AP, the event chair or a check signer, reopens in the form with the note, and the teacher signs it again as a new version.

## Functional requirements

### 1. Request form

Fields map one-to-one to the PTA's *Payment Authorization / Request for Reimbursement* form (Revised July 2022), which is a fillable PDF. The portal fills the requester's half through the form's own fields. The *Signature of VP/Chairman* line is signed by the event's chair for a request for a PTA event and left blank otherwise; the *For PTA treasurer use* block is left blank for AP to complete outside the portal. The *Template field* column is the field name in the app's copy of the form (see *PDF generation*).

| Form field | Template field | Portal input | Notes |
| --- | --- | --- | --- |
| Who is the PTA paying? | — | Choice: *Me, for something I bought* or *A vendor, for an invoice*, asked only of accounts invoices are switched on for | Not on the form. For a vendor, the vendor is the payee, with "Vendor" as the position, and the form asks for the vendor's details and the invoice in place of the line items. The phone, check delivery and donation aren't asked. See *Invoice Payment — Spec* |
| Name of Payee | payee_name | Text | |
| PTA Position | pta_position | Teachers: grade and room, written as "Teacher - 2nd - Room 106". Everyone else: free text, optional; blank becomes "Volunteer" | The grade starts from the Users row |
| Check delivery | — | Choice: pickup from the PTA, staff mailbox, or mailed, for accounts mailing is switched on for | Not on the form; printed in the form's margin and in the email to AP. A mailed check's address goes on the FO10 (see the *Mailed Check — Spec*), never on this form |
| Address, City/Zip | address, city_zip | — | No longer collected; the template fields stay blank |
| Telephone | phone_area_code, phone_number | Text, required (a vendor's, on an invoice, is optional) | |
| Email | email | Prefilled | From the sign-in link |
| Expenditure was for | — (drawn; the template's purpose field stays empty) | Text | Purpose, e.g. "2nd grade art supplies" |
| PTA event | — (drawn) | Choice: the active events in the Events tab, or "Not for an event" | Not a form field. Pre-selected when the description names one event. Printed in small type at the right end of the VP/Chairman line; its chair signs that line. Not asked when the tab lists no events |
| List Expenditures | — (drawn by the app; the template's item and total fields stay empty) | Repeating line items: description, amount, receipt, paid from | One line item per receipt. Description up to 200 characters; it wraps onto as many lines as it needs on the form. Amount may be less than the receipt total (partial reimbursement is allowed). Any number of lines → see *PDF generation* |
| Paid from | — | Choice per line item, required when shown | Which stipend the line comes from. Not on the form; recorded in the Sheet and in both emails. A new line starts with the previous line's choice. The choices depend on the requester; see *Stipends* |
| TOTAL EXPENSE | — (drawn) | Calculated | Sum of line items |
| Total Amount Claimed From Above | — (drawn) | Calculated | Equals total expense |
| Minus Advance Received | — (drawn) | Hidden, always $0 | Teachers don't receive advances |
| Reimbursement Claimed | — (drawn) | Calculated | Total minus any amount donated |
| Not claimed – donate to PTA | — (drawn) | Number, default $0 | Lets a teacher donate part of the total |
| Refund to PTA (Enclose Check) | — (drawn) | Hidden, always $0 | Only applies to advances |
| Signature, Date | requester_signature, requester_signature_date | Built-in signature step | Date filled automatically |
| Budget category | treasurer_category | Not collected | AP assigns the budget line at review and records it in the Sheet; the form's Category box is in the treasurer block and stays blank |

Name, PTA position, phone, check delivery and address start filled in from the requester's most recent request, so a repeat request only needs the purpose and the receipts. An invoice passes on only the requester's name and position; the rest comes from their last reimbursement. There is no separate profile store; the request log is the source.

### 2. Receipt upload

- One receipt per line item. A receipt that needs more than one photo (a long receipt, front and back) can have several images under the same line. A receipt split between stipends gets one line per stipend, each with that stipend's share, and the form attaches the uploaded receipt to the other line without a second upload; the packet then shows it under each line.
- Accept JPG, PNG, HEIC (iPhone default) and PDF, up to \~10 MB each.
- Take a photo directly from the phone camera.
- An uploaded receipt can be opened from the form (new tab) to check it is legible before signing. Only the sign-in that uploaded it can open it.
- HEIC is converted to JPEG in the browser before upload; the server never handles HEIC.
- Files upload from the browser straight to the Drive folder through a resumable upload session the app creates, so receipts never pass through the app server (Vercel caps request bodies at 4.5 MB).
- When the packet is built, images become PDF pages, auto-rotated and downscaled so the packet stays under \~10 MB.
- Optional later: read vendor, date and total from the receipt (OCR) to prefill the line item.
- Validation: every line item must have a receipt. No receipt-age cutoff. The claimed amount is not checked against the receipt total.

### 3. PDF generation

- The form comes first: the official PTA form (Revised July 2022), with the payee details and signature filled through its fillable fields and flattened. The page is then reassembled from two pieces of the filled template (the header through the Telephone/Email line, and the signature and treasurer block) with the purpose line, the expenditures and the totals drawn by the app between them, so the list can be any length. The *Revised July 2022* note moves to the centre of the page-1 footer.
- The app's template is `PaymentAuthorizationRequestforReimbursement-template.pdf` (currently in `specs/`): the official PDF with its 34 fields renamed to the names in the table above. The original had names like `undefined_7`, `Text208` and `Signature203_es_:signer:signature`; nothing else was changed, and the PTA's original file is kept alongside.
- Three things are stamped outside the fields: the check-delivery note in the margin, the request ID and timestamp in the footer, and a drawn signature image placed on the signature line. A typed signature fills the box as italic text.
- The payee boxes fit about 20 characters at a readable size; the font auto-shrinks for longer values.
- *Expenditure was for* and *List Expenditures* start at the left margin like the payee lines, and *List Expenditures* has a line of its own, so the rows below it run from the left margin to the amount column at the right edge. One row per item, with the description wrapped over as many lines as it needs (up to 200 characters) and a single amount. At least four rows are always drawn, as on the paper form. The check-delivery note sits to the right of the purpose line as before. When the rows run past the bottom of the page they continue on further form pages headed "(continued)", the totals stay together on one page, and the signature and treasurer block follows directly below them, on a new page if it has to.
- Receipt page labels shorten a long description with an ellipsis rather than dropping the line number or amount.
- Following pages: each receipt, labeled with its line number and amount.
- Teacher's signature and date go in the signature fields. The event chair's signature is stamped on the vp_chair_signature line later, on a copy of the packet, at the position recorded when the packet was built (see *Event Chair Signature — Spec*). Fields the portal never fills: treasurer_check_number, treasurer_category, treasurer_amount_advanced, treasurer_expenses, treasurer_amount_owed_or_due, president_signature, president_signature_date, minutes_approval_date, secretary_signature. The three treasurer checkboxes are printed, not fields.
- Request ID and submission timestamp in the footer of every page; an audit page at the end, which says how many pages the form took.
- If the PTA issues a new form revision, the field names and positions must be re-checked and the template replaced by a developer; it is not an admin setting.

### 4. Signing

- Decided: built-in signature, no third-party service.
- Last step of the form: the teacher previews the full PDF, ticks "I agree to sign electronically," then types their name or draws a signature with a finger or mouse.
- The app stamps the signature, name and date onto the form and appends an audit page: signer name and email, sign-in method and time, signature method (typed or drawn), timestamp, IP address, browser, and the consent text. The SHA-256 hash of the finished file is recorded in the request log and in both submission emails (it cannot be printed inside the file it describes).
- The signed PDF is locked; any change after signing requires a new signature.

### 5. Review and tracking

- AP dashboard: list of requests with status, amount, category, age; filter by status.
- AP assigns the budget category at review. It lives in the Sheet and the CSV export, not on the teacher's form.
- Statuses: Draft → (Awaiting chair, for a request for a PTA event) → (Awaiting signers, for a mailed check or an invoice) → Submitted → Approved / Returned → Check written → Paid. *Check written* covers the gap while a check waits for the PTA's required second signature; the teacher is emailed only at Paid, when it has gone out.
- Returned requests go back to the teacher with a note; they edit and re-sign. The event chair and the check signers can send a request back too. **Fix and re-sign** opens the form filled in as the request was signed, receipts included, and signing again makes a new version (`FY27-042-v2.pdf`) under the same ID, which goes the way a new request does. Built with the event chair step; see *Event Chair Signature — Spec*, *Fixing a returned request*.
- AP records the check number and date when the check is written, and marks it Paid once both signatures are on it and it has gone out.
- The request-log Sheet may be edited directly. The app finds rows by request ID and columns by header name, so sorting, filtering and adding columns are safe; renaming a header breaks it. Status changes should still be made in the dashboard, because that is what sends the teacher's email and writes the audit trail; a status typed into the Sheet sends nothing.
- CSV export for bookkeeping. A file QuickBooks can import comes later, in Phase 3.

### 6. Notifications

- Every completed request: signed PDF emailed to ap@miralomasf.com, with a copy to the requester. Both say which stipend the request comes from and where that stipend stands after it, e.g. "Paid from: Grade 2 stipend (shared by grade 2 teachers): $1,200.00, $529.15 claimed including this request, $670.85 left".
- A request for a PTA event goes first to the event's chairs, each with their own signing link; the requester's copy says it's with the chair. Once a chair signs, the co-signed packet goes on as above and the chair gets a copy. A chair can send it back with a note instead, which the requester gets by email. See *Event Chair Signature — Spec*.
- A mailed check or an invoice goes to the PTA's check signers, each with their own link, and reaches AP once two have signed its FO10. Either can send it back with a note, which the requester and AP get by email. See *Mailed Check — Spec*.
- Requester emailed when a request is returned (with the note) and when it is paid (check number and date).
- Weekly digest to ap@miralomasf.com of anything not marked paid after 7 days.

### 7. Stipends

Some requesters spend against PTA stipends that reset each fiscal year (July to June). Every line of a request records which stipend it comes from, so one request (or one receipt) can be split between stipends, and the portal shows how much of each is left.

| Stipend | Who can choose it | Amount comes from | Shared |
| --- | --- | --- | --- |
| Classroom stipend | Teachers | The *Classroom* row of the Stipends tab, the same for every teacher. A teacher's own *stipend* in the Users tab replaces it (a job share, say) | No: each teacher's own |
| Grade *N* stipend | Teachers of grade *N*; a teacher of several grades (a combination class) gets one choice per grade | The *Grade N* row of the Stipends tab | Yes: by that grade's teachers |
| Field trip | Teachers | The *Field trip* row of the Stipends tab | Yes: by all teachers, school-wide |
| Stipend | Anyone else with their own stipend (staff) | Their *stipend* in the Users tab | No |
| Not from a stipend | Everyone who is asked | — | — |

- **Who is asked.** Teachers (`role` = teacher) choose among their classroom stipend, the stipend of each grade they teach (one per grade for a combination class, none if their row has no grade), the field-trip fund, or not from a stipend. Anyone else with their own stipend chooses it or not. Everyone else is not asked, and the request's *funding* cell stays blank.
- **Required.** When the choice is shown, every line must have one. The server rejects a stipend the requester doesn't have.
- **What counts.** Each stipend's share of the reimbursement claimed on this fiscal year's requests, by everyone who shares it. A request charged to one stipend counts whole; a request split between stipends counts each stipend's lines, with any donation to the PTA taken off every share in proportion to its lines, rounded so the shares add up to the claim. A request belongs to the fiscal year in its ID, the year it was first submitted. Returned requests don't count until they are re-signed. Paid and unpaid requests both count; the portal says how much is not paid yet.
- **Where it shows.** *My requests*: a bar for each stipend with what has been claimed and what is left, and the stipend beside each request. The form: what is left on each choice, then, for each stipend the request draws on, its share and what will be left after. The confirmation screen, the request's page, and both submission emails.
- **Going over.** A warning, never a block. The requester can still submit; AP decides what to reimburse.
- **Where amounts live.** A Stipends tab in the request-log Sheet with columns *name*, *amount* and *note*, and rows *Classroom*, *Field trip*, *Grade TK* (transitional kindergarten), *Grade K*, *Grade 1*, and so on. The treasurer updates it each fiscal year; the amounts always apply to the current year. A stipend with no amount is still offered and recorded, and shows "No amount set".
- **In the Sheet.** The choice is stored as a readable label in the Requests tab's *funding* column ("Grade 2 stipend", "Field trip", "Not from a stipend"). A request split between stipends lists each with its share of the claim: "Classroom stipend: 40.00; Grade 2 stipend: 50.00". AP may correct the cell there, and the totals follow; in a split cell, a part written without an amount takes whatever the other amounts leave of the claim.
- **Not the budget category.** AP's budget category stays separate and is still assigned at review. The stipend is not printed on the signed PDF.

## E-signature options

Decided: a built-in signature step, no third-party e-signature service. Any added cost is a non-starter, and a teacher signing their own expense claim after signing in with their own account is a valid electronic signature under the US ESIGN Act and California UETA. The audit page (see *Signing*) records who signed and when.

Why paid services were ruled out at \~50 requests a month, even with DocuSign nonprofit pricing available:

| Service | Cost at \~50 requests/month |
| --- | --- |
| [DocuSign API](https://signeasy.com/blog/business/docusign-api-pricing) | Starter ($50/mo billed yearly) caps at 40 envelopes/mo, so the next tier (Intermediate, $300/mo yearly) before any nonprofit discount |
| [Anvil Etch](https://www.useanvil.com/ask-anvil/e-signatures/cheapest-way-add-e-signatures-pdf-forms/) | $1.50 per packet after 25 free: about $37.50/mo |
| [Dropbox Sign API](https://help.dropbox.com/plans/how-much-does-the-dropbox-sign-api-cost) | Paid plan required for embedded signing |
| Documenso self-hosted | Free software, but another server to run and maintain |

## Technical architecture

Recommendation: a small custom web app (option C) that keeps all data in the PTA's existing Google Workspace, so the only new piece is the app itself on Vercel's free (Hobby) tier. At \~50 requests a month (about 600 a year), a Google Sheet is enough as the request log, which also gives AP a familiar view and removes the need for a database server.

| Option | How it works | Pros | Cons |
| --- | --- | --- | --- |
| A. Google Form + Apps Script | Form collects details and uploads to Drive; script fills a Docs template, merges receipts into a PDF, emails it | Free if we have Workspace; no hosting | Clunky receipt-to-PDF merging; weak signing; hard to show status |
| B. Form-builder SaaS (e.g. Jotform) | Off-the-shelf form with file upload, PDF output and built-in e-sign | Fastest to launch; no code | Monthly fee; PDF layout and receipt pages harder to control; data in a third party |
| C. Custom web app | Next.js app on Vercel's free tier; Workspace Drive, Sheet and Gmail for storage and email; PDF built in code | Exact PDF layout, built-in signing, treasurer dashboard, $0 on free hosting | Needs a volunteer developer to build and maintain |

&#91;embedded content: recommended architecture · 1 app on the PTA's Google Workspace\]

The app holds no data of its own: receipts and signed PDFs go to a Workspace Drive folder (the backup and the archive are the same place), each request is a row in a Sheet, and sign-in links and packets go out through Gmail. The fs@miralomasf.com account owns the folder and Sheet and sends all email.

**The Sheet.** Four tabs: *Requests* (one row per request), *Users* (who may sign in, their role, grade and stipend), *Stipends* (the year's amounts) and *Events* (each PTA event, its chairs and optional budget). The app writes each header row on first use and creates a tab that is missing. When the app gains a column, it adds the header to the end of the existing row, widening the tab first if needed, so the Sheet never needs rebuilding.

**Workspace access.** The PTA is on Google Workspace for Nonprofits. The app acts as fs@miralomasf.com through a service account with domain-wide delegation for the Drive, Sheets and Gmail scopes, which the super admin authorizes once in the Admin console. Service accounts no longer have Drive storage of their own, so everything is written into fs@'s Drive.

**Uploads.** Receipts go from the browser straight to Drive through resumable upload sessions the app creates; HEIC is converted in the browser. The app server only reads files back from Drive to build the packet.

**Ownership.** The code lives in a PTA-owned GitHub organization and the Vercel project in an account under fs@miralomasf.com, not in a volunteer's personal accounts, so nothing is lost when a volunteer moves on.

**Environments.** One. There is no separate pilot or staging environment; the pilot runs on the live app with real submissions to ap@miralomasf.com.

## Data, privacy and retention

- **What we store:** name, PTA position, mailing address (only if the check is mailed), a vendor's name, address, phone and email (only for an invoice), phone, email, purchase details, receipt images, signed PDFs, audit log, each requester's role, grade and stipend amount, which stipend each request comes from, and for event requests the event, the chair addresses asked, and who signed as chair and when. No bank or card numbers are asked for, though a vendor's invoice may show its own.
- **Where:** a Google Workspace Drive folder and Sheet owned by fs@miralomasf.com, shared only with the AP team and the admin. The app keeps nothing after it writes there.
- **Receipts can contain personal data** (partial card numbers, home addresses on online orders). Show a tip to crop or cover these before upload.
- **Access:** requesters see only their own requests in the app; files are never public links. A shared stipend shows only the total claimed by everyone sharing it, never who claimed what.
- **Retention:** keep all signed packets and request records indefinitely; nothing is deleted automatically.

## Rollout plan

1. **Phase 0 — Setup.** The Workspace super admin creates a Google Cloud project under the miralomasf.com organization, enables the Drive, Sheets and Gmail APIs, creates the service account and authorizes its domain-wide delegation. Under fs@miralomasf.com: create the Drive folder and the request-log Sheet with Requests, Users and Stipends tabs (the app creates any that are missing), have the treasurer enter the year's stipend amounts, create the Vercel project, and point the hostname at it. Create the PTA GitHub organization.
2. **Phase 1 — MVP.** Sign in, form matching the PTA form, receipt upload with camera, PDF packet, built-in signature, email to ap@miralomasf.com, row in the Sheet, and the stipend choice with what's left in each stipend. Pilot with 3–5 teachers on the live app.
3. **Phase 1b — Event chair signature.** The Events tab, the event question on the form, and the chair's signature on the VP/Chairman line, with the event's budget shown to the chair. Detailed in *Event Chair Signature — Spec* (same folder). Its first two steps are built: the chair signs or sends the request back, and a returned request is fixed and re-signed as a new version. Its third, reminders and a time-out, won't be built; the requester's Resend and the Events tab chase a slow chair instead.
4. **Phase 1c — Mailed checks.** *Mail it to me*, paid by the bank's bill pay once two check signers sign an FO10. Detailed in *Mailed Check — Spec* (same folder). Its first two steps are built, and its pilot starts with one board member. Reminders are not.
5. **Phase 2 — AP workflow.** Return with a note, mark paid with check number, paid/returned emails to teachers, weekly digest. Detailed in *Phase 2 — AP Workflow Spec* (same folder). Fixing and re-signing a returned request is already built, with Phase 1b. 2a and 2b are built; 2c, the weekly digest, is not.
6. **Invoice payment.** A request whose payee is a vendor: **Who is the PTA paying?** on the form, then the mailed check's path. Detailed in *Invoice Payment — Spec* (same folder). Its first step is built, and its pilot starts with one board member. Its reminders come with the mailed check's.
7. **Phase 3 — Nice to have.** A bills file QuickBooks can import, sketched in *Phase 2 — AP Workflow Spec* under *CSV export*. Receipt OCR to prefill line items.

Success measures: share of requests submitted online, requests returned for missing info, and days from submission to payment.

## Decisions

| Topic | Decision |
| --- | --- |
| Form | The PTA's Payment Authorization / Request for Reimbursement form, Revised July 2022 (fillable PDF); the app fills a copy with renamed fields |
| Signatures | Requester on every request; the event's chair too, on the VP/Chairman line, for a request for a PTA event. The treasurer block stays blank |
| Events | An Events tab lists each PTA event, its chairs (comma-separated for co-chairs, any one signs), aliases and an optional budget. Chairs need no Users row |
| Signing method | Built-in electronic signature; no DocuSign or other paid service |
| Routing | Every completed request goes to ap@miralomasf.com (includes the treasurer) |
| Payment | Paper check. Mailed checks go through the bank's bill pay, with an FO10 signed by two check signers. So do vendors' invoices, paid by bill pay or ACH |
| Invoices | A request can pay a vendor's invoice, with the vendor as payee. Offered account by account through the Users tab's `invoice_payments` column, and to everyone once `INVOICE_PAYMENTS` is `everyone` |
| Budget category | Assigned by AP at review, not collected from the teacher |
| Teachers | Marked by `role` = teacher in the Users tab, set on the approval page or in the Sheet |
| Stipends | Classroom (one standard amount per teacher), grade-level (one shared fund per grade), field trip (one fund for the whole school, not per grade), and staff stipends (per person). Each request names one, or "Not from a stipend" |
| Grades | TK (transitional kindergarten), K and 1–5, plus any other grade the Stipends tab names. A teacher may teach several (a combination class): ticked on the approval page, or listed with commas in the Users tab's *grade* cell, like "1, 2" (not "1/2", which the Sheet turns into a date) |
| A teacher's own stipend | Overrides the standard classroom amount for that teacher |
| AP and teacher roles | No AP member is also a teacher, so the role column's single value is enough |
| Stipend on the PDF | Not printed; it is recorded in the Sheet and both emails |
| Stipend limits | Shown, never enforced; AP decides |
| Stipend year | PTA fiscal year (July to June), by request ID |
| Line items | One line item per receipt |
| Partial receipts | Allowed; the claimed amount may be less than the receipt total |
| Phone number | Required from the requester. A vendor's, on an invoice, is optional |
| Remembered details | Name, position, phone, check delivery and address prefill from the requester's last request (after an invoice, only the name and position); no separate profile store |
| Receipt age | No cutoff |
| Storage / backup | Google Workspace folder |
| Budget | Zero added cost |
| Volume | About 50 requests a month |
| Sign-in | One-time email links; addresses are approved once via an approval email to ap@, recorded in the Users tab of the Sheet |
| Hosting | Vercel free (Hobby) tier, in an account under fs@miralomasf.com |
| Code | PTA-owned GitHub organization |
| Workspace | Google Workspace for Nonprofits; fs@miralomasf.com sends email and owns the Drive folder and Sheet; the app acts as fs@ through a service account with domain-wide delegation |
| Uploads | Browser to Drive directly; HEIC converted in the browser |
| Request-log Sheet | AP may edit it directly; status changes go through the dashboard |
| Environments | No separate pilot environment |
| Check delivery | Teacher chooses: picked up from the PTA, left in the staff mailbox, or mailed. Mailing is offered account by account through the Users tab's `mailed_checks` column, and to everyone once `MAILED_CHECKS` is `everyone` |
| Treasurer-use block | Left blank on the PDF for AP |
| Advances | None; advance and refund fields hidden and set to $0 |
| Retention | Keep records forever |

## Open questions

Each has a proposed default. The build follows the default unless it is changed here.

| Topic | Proposed default |
| --- | --- |
| Hostname | reimburse.miralomasf.com. Who can add the DNS record? |
| Admin screens | None in the MVP; the Users tab in the Sheet is the allow-list, the teacher list and the AP list, and the Stipends tab holds the amounts |
| Approved step | Optional; AP can go from Submitted straight to Paid. No email to the teacher on Approved |
| Resubmission after Return | Built: keeps the request ID and makes a new version (`FY27-042-v2.pdf` and its JSON) beside the earlier files, which stay in Drive. The new version goes the way a new request does: to the event's chairs, the check signers, or AP, marked with its version and the note it answers |
| Drafts | Built: form state lives in the browser until signing; receipts upload to a pending folder as they are added; signed packets are kept forever. Not built yet: deleting pending uploads with no signed packet after 30 days |
| What "locked" means | Built: SHA-256 hash of the signed file in the Sheet and both emails; the app never rewrites the file. Not built yet: marking the file read-only in Drive. No certificate-based PDF signature |
| CSV export | One row per request with the Sheet's columns. The PTA uses QuickBooks (answered Nov 19); a file it can import comes in Phase 3. Still open, for Phase 3: Online or Desktop, and how the treasurer records checks in it. See *Phase 2 — AP Workflow Spec*, question 6 |
| Emails | PDF attached to both the AP email and the requester's copy; the body summarizes name, total, line items, check delivery and the stipend |
| Weekly digest | Monday morning; lists anything not Paid seven days after submission |
| Request ID | Sequential per PTA fiscal year, e.g. FY27-042 |
| Signatures | Drawn or typed fresh each time; never stored for reuse |

## Changes since v0.8

- Invoices: a request can pay a vendor's invoice. The form opens with **Who is the PTA paying?** for accounts invoices are switched on for (the Users tab gains `invoice_payments`), names the vendor as payee, and takes the invoice as the receipt. The request then takes the mailed check's path to AP. Detailed in the new *Invoice Payment — Spec*; its first step is built (Dec 9, PR #11).
- Rollout: Phase 2's 2a and 2b are marked built (Nov 21 and 22).

## Changes since v0.7

- The PTA uses QuickBooks. A bills file QuickBooks can import joins Phase 3; Phase 2 keeps the generic CSV. The open question narrows to which edition, and how the treasurer records checks.

## Changes since v0.6

- Sending back and fixing: the event chair and the check signers can send a request back with a note, and the teacher's **Fix and re-sign** makes a new version under the same ID. The open question on resubmission is now marked built.
- Rollout: mailed checks added as Phase 1c; Phase 1b and 1c each have their first two steps built. Phase 1b's third step, chair reminders and a time-out, won't be built.

## Changes since v0.5

- Mailed checks come back, through the bank's bill pay: the form offers *Mail it to me* to accounts mailing is switched on for (the Users tab gains `mailed_checks`), and two of the PTA's check signers sign an FO10 before the packet goes straight to AP, as *Awaiting signers*. Detailed in the new *Mailed Check — Spec*.

## Changes since v0.4

- Event chairs: a request for a PTA event goes to the event's chair to sign the form's VP/Chairman line before it goes to AP, as *Awaiting chair*. New *Events* tab (name, chairs, aliases, optional budget, active). The form asks which event a request was for and guesses it from the description. The chair signs from an emailed link with no account, and sees what's left of the event's budget. The signature goes on a co-signed copy of the packet; the requester's file is never changed. A requester who chairs the event skips the step. Detailed in the new *Event Chair Signature — Spec*.
- Every request's content is now saved as JSON beside its PDF (`FY27-042.json`), which Phase 2's resubmission will also use.
- Open questions: the VP/Chairman line is answered for event requests and removed.

## Changes since v0.3

- Stipends: the stipend is chosen per line item rather than per request, so one request, or one receipt, can be split between stipends. A new line starts with the previous line's choice, and a receipt uploaded for one line can be attached to another without a second upload. A split request's *funding* cell lists each stipend with its share of the claim, a donation coming off each share in proportion; a single-stipend request's cell is unchanged, so existing rows still count. The emails name the stipend beside each line of a split request and give each stipend's standing.

## Changes since v0.2

- Stipends: each request records which stipend it comes from (classroom, grade-level, field trip, a staff member's own stipend, or none), and the portal shows what is left in each, with a warning but no block when a request goes over. New *Stipends* tab; new *grade* and *stipend* columns in Users; new *funding* column in Requests. Added *Stipends* under Functional requirements.
- Roles: a *teacher* role marks teachers. The approval page now sets teacher or staff, the grades (TK, K or 1–5, several for a combination class) and a staff stipend; ap and admin are still set only in the Sheet.
- Sign-in: links work once (a `signed_in_at` column in Users records their use); every page and API call re-checks the Users row, so a denied or deleted address loses access at once; an approval link does nothing once a decision is on the row. The sign-in reply's sent-or-pending distinction is an accepted disclosure (see *Users and roles*).
- Receipts: a receipt belongs to one request. A file already moved into a request's folder is refused with the request it belongs to; the Phase 2 re-sign of a returned request is the one case to allow.
- Non-goals: budget tracking reworded. Balances are shown, not enforced.
- Sheet: the app creates a missing tab and appends columns it gains to the end of the header row.
- Open questions: the Drafts and "locked" rows now say what is built and what isn't.
- Decided: the field-trip fund is one for the whole school; a teacher's own stipend overrides the classroom amount; no AP member is also a teacher; the stipend is not printed on the PDF.
- Statuses: added *Check written* between Approved and Paid, for checks waiting on the second signature (detailed in the Phase 2 spec).

## Changes since v0.1

- Form: the Revised July 2022 fillable PDF replaces the 03/2009 reference. Added the renamed template, the field mapping, the VP/Chairman line, and the box-width limits.
- Sign-in: a fixed staff allow-list is replaced by a Users tab with one-time approval by email. Unknown addresses are never emailed; the approver is. Non-goals and roles reworded to match.
- Form content: budget category is assigned by AP; one line item per receipt; partial receipts allowed; phone required; requester details prefill from the last request.
- Architecture: Workspace for Nonprofits; service account with domain-wide delegation; uploads straight to Drive; HEIC converted in the browser; PTA-owned GitHub and Vercel under fs@; no pilot environment.
- Review: AP may edit the Sheet directly, with status changes through the dashboard.
- Added the Open questions section with proposed defaults.
