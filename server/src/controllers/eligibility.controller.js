import { runEligibilityJob } from '../jobs/eligibility.job.js';
import * as elig from '../services/eligibility.service.js';
import { notFound } from '../utils/httpError.js';
import {
  eligibilityCreateSchema,
  eligibilityTypeCreateSchema,
  eligibilityTypeUpdateSchema,
  eligibilityUpdateSchema,
} from '../validators/index.js';

// ─── Types (configurable sectors) ──────────────────────────────────────

export const listTypes = async (req, res) =>
  res.json({ data: await elig.listTypes({ includeInactive: req.query.includeInactive === 'true' }) });

export async function createType(req, res) {
  const input = eligibilityTypeCreateSchema.parse(req.body ?? {});
  res.status(201).json({ data: await elig.createType(input) });
}

export async function updateType(req, res) {
  const input = eligibilityTypeUpdateSchema.parse(req.body ?? {});
  req.auditOld = await elig.getType(req.valid.params.code);
  res.json({ data: await elig.updateType(req.valid.params.code, input) });
}

export const runJob = async (req, res) =>
  res.json({ data: await runEligibilityJob({ trigger: 'manual', userId: req.user.id }) });

// ─── Records ────────────────────────────────────────────────────────────

export const list = async (req, res) => res.json(await elig.listEligibilities(req.valid.query, req.tenant));

export const summary = async (req, res) =>
  res.json({ data: await elig.eligibilitySummary(req.tenant, { barangayId: req.query.barangayId }) });

export const get = async (req, res) => res.json({ data: await elig.getEligibility(req.valid.params.id, req.tenant) });

export async function create(req, res) {
  const input = eligibilityCreateSchema.parse(req.body ?? {});
  res.status(201).json({ data: await elig.createEligibility(input, req.tenant) });
}

export async function update(req, res) {
  const input = eligibilityUpdateSchema.parse(req.body ?? {});
  req.auditOld = await elig.getEligibility(req.valid.params.id, req.tenant);
  res.json({ data: await elig.updateEligibility(req.valid.params.id, input, req.tenant) });
}

export async function remove(req, res) {
  req.auditOld = await elig.getEligibility(req.valid.params.id, req.tenant);
  await elig.deleteEligibility(req.valid.params.id, req.tenant);
  res.status(204).end();
}

export async function addDocument(req, res) {
  req.auditOld = await elig.getEligibility(req.valid.params.id, req.tenant);
  req.auditMeta = { documentAdded: true };
  res.json({ data: await elig.addDocument(req.valid.params.id, req.file, req.tenant) });
}

export async function removeDocument(req, res) {
  const { id, docId } = req.valid.params;
  req.auditOld = await elig.getEligibility(id, req.tenant);
  req.auditMeta = { documentRemoved: true };
  res.json({ data: await elig.removeDocument(id, docId, req.tenant) });
}

export async function downloadDocument(req, res) {
  const { id, docId } = req.valid.params;
  const file = await elig.getDocument(id, docId, req.tenant);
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
}
