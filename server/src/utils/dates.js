import { env } from '../config/env.js';

/** Today's calendar date (YYYY-MM-DD) in the barangays' timezone, not the server's. */
export const todayISO = (tz = env.JOB_TIMEZONE) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** YYYY-MM-DD ↔ Date at UTC midnight (how @db.Date columns round-trip through Prisma). */
export const isoToDate = (iso) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);
export const dateToISO = (d) => (d ? d.toISOString().slice(0, 10) : null);

export function addDaysISO(iso, days) {
  const d = isoToDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return dateToISO(d);
}

export const daysBetween = (fromISO, toISO) => Math.round((isoToDate(toISO) - isoToDate(fromISO)) / 86_400_000);

/** A Date whose local Y/M/D equal `iso` — for helpers like ageFrom() that read local components. */
export const localDate = (iso) => new Date(`${iso}T00:00:00`);
