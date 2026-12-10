import type { RequestStatus } from "@/server/adapters/types";

/**
 * How a status is shown to people. The Sheet keeps the stored value: the PTA
 * calls an event's chair its Budget Steward, so "Awaiting chair" reads
 * "Awaiting Budget Steward" everywhere it's shown.
 */
export const statusLabel = (status: RequestStatus): string => (status === "Awaiting chair" ? "Awaiting Budget Steward" : status);
