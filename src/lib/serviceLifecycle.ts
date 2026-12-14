export const DEFAULT_DELAY_MULTIPLIER = 1.15;

export function canStartService(status: string, scheduledStart: string, nowMs: number): boolean {
  const startMs = Date.parse(scheduledStart);
  return (status === "accepted" || status === "scheduled") &&
    Number.isFinite(startMs) && nowMs >= startMs - 30 * 60 * 1000;
}

export function canMemberStartService(
  role: string,
  status: string,
  scheduledStart: string,
  nowMs: number,
): boolean {
  return role === "service_member" && canStartService(status, scheduledStart, nowMs);
}

/** Client preview only; stop_booking_service computes and stores the final bill. */
export function calculateServiceBill(
  hourlyRate: number,
  actualDurationSeconds: number,
  delaySeconds: number,
  delayMultiplier = DEFAULT_DELAY_MULTIPLIER,
) {
  const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  const firstHourFee = round(hourlyRate);
  const additionalDurationFee = round(hourlyRate * Math.max(0, actualDurationSeconds - 3600) / 3600);
  // Additional time already includes the standard rate for overstay minutes.
  // Charge only the premium here, so a 1.15 multiplier means 15% extra.
  const delayFee = round(hourlyRate * Math.max(0, delayMultiplier - 1) * Math.max(0, delaySeconds) / 3600);
  return {
    firstHourFee,
    additionalDurationFee,
    delayFee,
    total: round(firstHourFee + additionalDurationFee + delayFee),
  };
}

export function delaySurchargePercent(multiplier: number | null | undefined): number {
  const value = Number(multiplier ?? DEFAULT_DELAY_MULTIPLIER);
  // Old completed receipts stored the premium as 0.50; new bookings store 1.15.
  return Math.round((value < 1 ? value : value - 1) * 100);
}

export function visibleGroupMessages<T extends { visible_to?: string[] | null }>(
  messages: T[],
  viewerId: string | undefined,
): T[] {
  return messages.filter((message) =>
    message.visible_to === null ||
    (Array.isArray(message.visible_to) && Boolean(viewerId && message.visible_to.includes(viewerId))),
  );
}

export function formatServiceDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}
