/** Current hour (0-23) in Delhi (Asia/Kolkata). */
export function delhiHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now)) % 24;
}

/** Winter nights are when shelters matter: dusk to dawn, Delhi time (18:00-06:59). */
export function delhiNight(now: Date = new Date(), overrideHour?: number): boolean {
  const hour = overrideHour !== undefined && Number.isFinite(overrideHour) ? ((Math.floor(overrideHour) % 24) + 24) % 24 : delhiHour(now);
  return hour >= 18 || hour < 7;
}
