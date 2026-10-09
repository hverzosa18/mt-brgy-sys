import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { badRequest } from '../utils/httpError.js';

/**
 * Local-disk storage for resident photos and valid IDs (spec §2: "Multer + local disk").
 * Files are NOT served statically — they contain personal data, so they are streamed through
 * authenticated, tenant-checked endpoints. Swap this module for S3 later without touching callers.
 */
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const UPLOAD_ROOT = path.resolve(serverRoot, env.UPLOAD_DIR);

const EXT_BY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const MIME_BY_EXT = Object.fromEntries(Object.entries(EXT_BY_MIME).map(([m, e]) => [e, m]));

/** Identify the real file type from its magic bytes (never trust the client's mimetype/filename). */
export function sniffMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

function resolveKey(key) {
  const full = path.resolve(UPLOAD_ROOT, key);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) throw badRequest('Invalid file key');
  return full;
}

/** Validates and stores an uploaded buffer. Returns the storage key. */
export async function saveUpload(file, { folder, allowed }) {
  if (!file?.buffer?.length) throw badRequest('No file uploaded');
  const mime = sniffMime(file.buffer);
  if (!mime || !allowed.includes(mime)) {
    throw badRequest(`Unsupported file type. Allowed: ${allowed.map((m) => EXT_BY_MIME[m].toUpperCase()).join(', ')}`);
  }
  const key = `${folder}/${randomUUID()}.${EXT_BY_MIME[mime]}`;
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, file.buffer, { flag: 'wx' });
  return key;
}

export async function removeUpload(key) {
  if (!key) return;
  try {
    await rm(resolveKey(key), { force: true });
  } catch (err) {
    console.error('[storage] failed to remove', key, err);
  }
}

export function fileInfo(key) {
  const ext = path.extname(key).slice(1).toLowerCase();
  return { path: resolveKey(key), mime: MIME_BY_EXT[ext] ?? 'application/octet-stream', ext };
}
