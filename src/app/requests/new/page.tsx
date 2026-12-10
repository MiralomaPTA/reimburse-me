import { gradeLabel } from "@/lib/pta-position";
import { parseEvents, toFormEvent } from "@/lib/events";
import { invoiceRowCells } from "@/lib/invoice";
import { getAdapters } from "@/server/adapters";
import { requireApprovedSession } from "@/server/auth/session";
import { config } from "@/server/config";
import { invoicesOffered, mailingOffered } from "@/server/requests/mailing";
import { currentFunding, parseGrades } from "@/server/requests/stipends";
import { profileFrom } from "@/server/requests/profile";
import { NewRequestForm, type Requester } from "@/components/NewRequestForm";

/** The request form. `?pay=invoice`, from "Pay an invoice", opens it with the vendor chosen. */
export default async function NewRequestPage(props: PageProps<"/requests/new">) {
  const { pay } = await props.searchParams;
  const session = await requireApprovedSession(pay === "invoice" ? "/requests/new?pay=invoice" : "/requests/new");
  const { events, log } = await getAdapters();
  // Read from the account's Users row now; the server checks them again when the requester signs.
  const mailing = mailingOffered(session.user);
  const invoices = invoicesOffered(session.user);
  const [rows, funding, eventRows] = await Promise.all([log.listByEmail(session.email), currentFunding(session.user), events.list()]);
  const requester: Requester = { teacher: session.user.role === "teacher", grade: gradeLabel(parseGrades(session.user.grade)) };
  return (
    <NewRequestForm
      email={session.email}
      apEmail={config.apEmail}
      sendPacketsTo={config.sendPacketsTo}
      mailing={mailing}
      invoices={invoices}
      startWith={pay === "invoice" ? "vendor" : undefined}
      ownInvoices={invoices ? invoiceRowCells(rows) : []}
      profile={profileFrom(rows, mailing)}
      requester={requester}
      funding={funding}
      // Only what the form needs: the budgets stay on the server.
      events={parseEvents(eventRows)
        .filter((e) => e.active)
        .map(toFormEvent)}
    />
  );
}
