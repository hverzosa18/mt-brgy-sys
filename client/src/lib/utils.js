import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function formatDateTime(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function formatNumber(n) {
  return new Intl.NumberFormat('en-PH').format(n ?? 0);
}

/** Rough "Chrome on Windows" label from a user-agent string. */
export function describeUserAgent(ua) {
  if (!ua) return '—';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : /curl|PostmanRuntime|axios|node/i.test(ua)
              ? 'API client'
              : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  return os ? `${browser} on ${os}` : browser;
}

/** yyyy-mm-dd (from an <input type="date">) → ISO at local start / end of that day. */
export const startOfDayISO = (d) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
export const endOfDayISO = (d) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

/**
 * Opens an authenticated file in a new tab. Call it directly from a click handler: the tab is
 * opened *before* the download starts, because popup blockers reject window.open after an await.
 * Pass `win` if you opened the tab yourself earlier in the same click.
 */
export async function openFetchedFile(fetchBlob, { filename = 'document', win } = {}) {
  const tab = win ?? window.open('', '_blank');
  try {
    const blob = await fetchBlob();
    const url = URL.createObjectURL(blob);
    if (tab && !tab.closed) tab.location.href = url;
    else saveBlob(blob, filename); // popup blocked anyway: fall back to a download
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

/** YYYY-MM-DD → "Oct 9, 2026" without timezone drift. */
export function formatDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}

/** Adds whole years to a YYYY-MM-DD date. */
export function addYearsISO(iso, years) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

/** Saves a Blob as a download. */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** API errors on blob requests arrive as a Blob; turn them back into a message. */
export async function blobErrorMessage(error, fallback = 'Download failed') {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      return JSON.parse(await data.text()).message ?? fallback;
    } catch {
      return fallback;
    }
  }
  return error?.response?.data?.message ?? error?.message ?? fallback;
}

export function formatPeso(n) {
  if (n === null || n === undefined) return 'Free';
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(n);
}
