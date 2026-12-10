import type { RequestStatus } from "@/server/adapters/types";
import { statusLabel } from "@/lib/status-label";

const styles: Record<RequestStatus, string> = {
  "Awaiting chair": "bg-violet-50 text-violet-800 border-violet-200",
  "Awaiting signers": "bg-teal-50 text-teal-800 border-teal-200",
  Submitted: "bg-blue-50 text-blue-800 border-blue-200",
  Approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Check written": "bg-sky-50 text-sky-800 border-sky-200",
  Returned: "bg-amber-50 text-amber-900 border-amber-200",
  Paid: "bg-neutral-100 text-neutral-700 border-neutral-200",
};

/** `label` replaces the status's own words, keeping its color: the requester's "Payment set up" for a bill pay Check written. */
export function StatusBadge({ status, label }: { status: RequestStatus; label?: string }) {
  const style = styles[status] ?? styles.Submitted;
  return <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${style}`}>{label ?? statusLabel(status)}</span>;
}
