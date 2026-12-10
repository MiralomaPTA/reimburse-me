import type { Metadata } from "next";
import { config } from "@/server/config";
import { MailtoLink } from "@/components/MailtoLink";
import { Guide, Questions, Section, Shot } from "@/components/help/Guide";
import { invoicesInUse } from "@/components/help/Shared";
import page from "@/images/help/chair/page.png";
import sign from "@/images/help/chair/sign.png";
import signedAp from "@/images/help/chair/signed-ap.png";
import signedRequester from "@/images/help/chair/signed-requester.png";

const title = "Signing reimbursements: a guide for Budget Stewards";

export const metadata: Metadata = { title };

/** Linked from the email that asks an event's Budget Steward (its chair, in the Events tab) to sign. They have no account, so this is all they see of the portal besides their link. */
export default function ChairGuidePage() {
  const ap = <MailtoLink email={config.apEmail} />;
  const toAp = config.sendPacketsTo === "ap";
  return (
    <Guide
      title={title}
      lead={
        <>
          <p>
            As an event&apos;s Budget Steward, you look after its budget. When someone asks the PTA to pay them back for money spent on your event, the request
            comes to you first. You check it and sign the PTA form&apos;s &quot;Signature of VP/Chairman for Program/Event&quot; line. Then it goes on to the PTA for payment.
          </p>
          <p>It takes a minute or two, straight from the email, on your phone or a computer. There&apos;s no account or password.</p>
        </>
      }
    >
      <Section title="The email">
        <p>
          It comes from {config.fromName}, with a subject like &quot;Please sign: Fall Festival reimbursement for Lillie Coit, $57.94&quot;. It lists what was
          bought and has the signed request attached, receipts included. Tap the <strong>Review and sign</strong> link in it.
        </p>
        <p>
          The link works for {config.chairLinkDays} days and only for you, so please don&apos;t forward it. If your event has more than one Budget Steward, each of
          you gets your own email; one signature is enough.
        </p>
      </Section>

      <Section title="Step 1: Check the request">
        <p>
          The page shows who&apos;s asking, what it was for, each item and amount, and the PTA form with the receipts on the pages after it. Make sure the
          spending was for your event and the amounts look right.
        </p>
        <p>
          If the PTA has set a budget for your event, it&apos;s at the top: what other requests have claimed this school year, what&apos;s left before this
          one, and what will be left after it. Going over doesn&apos;t stop you from signing; the PTA decides what to reimburse.
        </p>
        <Shot src={page} alt="The top of the signing page: the event's budget before and after this request, then the request's details" />
      </Section>

      <Section title="Step 2: Sign">
        <p>
          Type your full name. It&apos;s printed beside your signature with today&apos;s date. Sign by keeping your name typed, or tap <strong>Draw</strong> and
          sign with your finger. Add a note for the PTA if it helps, like what the purchase was for at the event. Tick the box and tap{" "}
          <strong>Sign</strong>.
        </p>
        <Shot src={sign} alt="The Sign as the Fall Festival Budget Steward box, with a name, a note to the PTA and the consent box" />
      </Section>

      <Section title="What happens next">
        <p>
          {toAp
            ? "The request goes to the PTA's accounts payable team with your signature on it. You get a copy of the signed form by email for your records."
            : "The person who asked gets the request with your signature on it, to send to the PTA's accounts payable team. You get a copy of the signed form by email for your records."}
        </p>
        <Shot src={toAp ? signedAp : signedRequester} alt="The Signed, thank you message" />
      </Section>

      <Section title="Something not right? Send it back">
        <p>
          Don&apos;t sign. Open <strong>Something not right? Send it back</strong> at the bottom of the page, say what needs to change, and tap{" "}
          <strong>Send back</strong>. The person who asked gets your note by email, and nobody can sign that version any more. They fix it and sign it
          again, and the new version comes back to you, with a fresh email and link.
        </p>
      </Section>

      <Section title="Common questions">
        <Questions
          items={[
            {
              q: "This wasn't for my event, or something looks wrong.",
              a: (
                <>
                  Send it back with a note saying what&apos;s wrong, as above. To ask the person who asked about it first, write to them using the link at the
                  bottom of the signing page. Please don&apos;t forward the email or reply to them from it: it holds your signing link. A reply to the email goes
                  to the PTA.
                </>
              ),
            },
            {
              q: "I got an email to sign a request I sent back.",
              a: "That's the fixed version. It says what changed in the note it answers. Check it over and sign it, or send it back again. Links from the earlier email no longer work.",
            },
            {
              q: "The link says it isn't valid or has expired.",
              a: (
                <>
                  Links work for {config.chairLinkDays} days. Ask the person who sent the request to tap <strong>Resend to the Budget Steward</strong> on their request
                  page, and you&apos;ll get a fresh link.
                </>
              ),
            },
            { q: "Another Budget Steward for my event already signed.", a: "Then there's nothing more to do. Your link will say who signed and when." },
            ...(invoicesInUse()
              ? [
                  {
                    q: "It's a vendor's invoice, not a reimbursement.",
                    a: "Some requests ask the PTA to pay a vendor directly, like a bus company for a field trip. The page shows the vendor and the invoice, and the invoice is in the attached request where the receipts would be. Check that it's for your event and the amount looks right, and sign the same way. Once you sign, two of the PTA's check signers approve the payment, then the PTA pays the vendor.",
                  },
                ]
              : []),
            {
              q: "Why me?",
              a: <>The PTA keeps a list of events and their Budget Stewards. If you&apos;re no longer the Budget Steward, or someone else should sign, email {ap}.</>,
            },
            { q: "Who do I ask for help?", a: <>Email {ap}.</> },
          ]}
        />
      </Section>
    </Guide>
  );
}
