import * as residents from '../services/resident.service.js';
import { residentCreateSchema, residentUpdateSchema } from '../validators/index.js';
import { notFound } from '../utils/httpError.js';

// ?allowDuplicate=true lets staff save after confirming a same-name/same-birthday warning.
const options = (req) => ({ allowDuplicate: req.query.allowDuplicate === 'true' });

export const list = async (req, res) => res.json(await residents.listResidents(req.valid.query, req.tenant));

export const get = async (req, res) => res.json({ data: await residents.getResident(req.valid.params.id, req.tenant) });

export async function create(req, res) {
  const input = residentCreateSchema.parse(req.body ?? {});
  res.status(201).json({ data: await residents.createResident(input, req.tenant, options(req)) });
}

export async function update(req, res) {
  const input = residentUpdateSchema.parse(req.body ?? {});
  req.auditOld = await residents.getResident(req.valid.params.id, req.tenant);
  res.json({ data: await residents.updateResident(req.valid.params.id, input, req.tenant, options(req)) });
}

export async function remove(req, res) {
  req.auditOld = await residents.getResident(req.valid.params.id, req.tenant);
  await residents.deleteResident(req.valid.params.id, req.tenant);
  res.status(204).end();
}

// Files — :kind is "photo" or "valid-id" (fixed by the route)
export const uploadFile = (kind) => async (req, res) => {
  req.auditOld = await residents.getResident(req.valid.params.id, req.tenant);
  req.auditMeta = { [kind === 'photo' ? 'photoUploaded' : 'validIdUploaded']: true };
  res.json({ data: await residents.setResidentFile(req.valid.params.id, kind, req.file, req.tenant) });
};

export const removeFile = (kind) => async (req, res) => {
  req.auditOld = await residents.getResident(req.valid.params.id, req.tenant);
  req.auditMeta = { [kind === 'photo' ? 'photoRemoved' : 'validIdRemoved']: true };
  res.json({ data: await residents.clearResidentFile(req.valid.params.id, kind, req.tenant) });
};

/** Streams a resident file after the auth + tenant checks. Never cached by shared caches. */
export const downloadFile = (kind) => async (req, res) => {
  const file = await residents.getResidentFile(req.valid.params.id, kind, req.tenant);
  res.setHeader('Content-Type', file.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${file.name}.${file.ext}"`);
  await new Promise((resolve, reject) => {
    res.sendFile(file.path, (err) => {
      if (!err) return resolve();
      if (err.code === 'ENOENT') return reject(notFound('File is missing from storage'));
      return reject(err);
    });
  });
};
