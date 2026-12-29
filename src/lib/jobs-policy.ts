import type { HealthThreshold, Vehicle } from "@prisma/client";

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const WIB = 420 * MINUTE;
const ESTIMATE_TIME = 30 * MINUTE;

// @db.Date values are date labels stored as UTC midnights. Only instants
// (e.g. loggedAt) need the additional conversion back to UTC from WIB.
export function schedule(now: Date) {
  const local = +now + WIB;
  const label = Math.floor(local / DAY) * DAY;
  return {
    estimate: new Date(local - label < ESTIMATE_TIME ? label - DAY : label),
    // Never send yesterday's catch-up digest in the middle of the night.
    reminders: local - label >= 480 * MINUTE ? new Date(label) : null,
    cleanup: new Date(Math.floor(+now / (5 * MINUTE)) * (5 * MINUTE)),
  };
}

type Estimator = Pick<Vehicle, "autoEstimateThrough" | "autoEstimateDays" | "autoEstimateEnabled">;
export function estimateWindow(vehicle: Estimator, target: Date) {
  const start = +vehicle.autoEstimateThrough;
  // Bound individual transactions. The following batch resumes from through.
  const end = vehicle.autoEstimateEnabled ? Math.min(start + 366 * DAY, +target) : start;
  const dates: Date[] = [];
  for (let day = start + DAY; day <= end; day += DAY) {
    if (vehicle.autoEstimateDays.includes(new Date(day).getUTCDay() || 7)) {
      dates.push(new Date(day + ESTIMATE_TIME - WIB));
    }
  }
  return { dates, through: new Date(Math.max(start, end)) };
}

type Maintenance = {status: string; effectiveLifePct: number | null};
export function threshold(value: Maintenance): HealthThreshold | null {
  if (value.status === "overdue" || value.status === "due") return "overdue";
  if (value.status !== "soon" || value.effectiveLifePct === null) return null;
  return value.effectiveLifePct <= 10 ? "critical_10" : "warning_30";
}

export const MAX_ATTEMPTS = 8;
export function retryAfter(attempts: number, now: Date) {
  if (attempts >= MAX_ATTEMPTS) return null;
  return new Date(+now + Math.min(60, 2 ** (attempts - 1)) * MINUTE);
}
