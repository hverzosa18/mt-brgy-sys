import { writeAuditLog } from '../services/audit.service.js';
import * as certs from '../services/certificate.service.js';
import { renderCertificate } from '../services/certificate.pdf.js';
import { listTypes } from '../services/eligibility.service.js';
import * as exportsSvc from '../services/export.service.js';
import { chartData } from '../services/stats.service.js';
import { clientMeta } from '../utils/request.js';
import { notFound } from '../utils/httpError.js';
import {
  auditListQuery,
  certificateIssueSchema,
  eligibilityListQuery,
  householdListQuery,
  loginLogQuery,
  residentListQuery,
} from '../validators/index.js';

// ─── Certificates ───────────────────────────────────────────────────────

export const listCertificates = async (req, res) => res.json(await certs.listIssuances(req.valid.query, req.tenant));

export const getCertificate = async (req, res) => res.json({ data: await certs.getIssuance(req.valid.params.id, req.tenant) });

export async function issueCertificate(req, res) {
  const input = certificateIssueSchema.parse(req.body ?? {});
  res.status(201).json({ data: await certs.issueCertificate(input, req.tenant, req.user) });
}

/** Streams the PDF; every print or reprint is recorded in the audit log. */
export async function certificatePdf(req, res) {
  const doc = await certs.certificateDocument(req.valid.params.id, req.tenant);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.controlNo}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  renderCertificate(doc, res);
  writeAuditLog({
    module: 'certificate',
    action: 'export',
    userId: req.user.id,
    barangayId: req.tenant.barangayId,
    recordId: doc.id,
    newValues: { controlNo: doc.controlNo, type: doc.type, residentName: doc.resident.name, _meta: { printed: true } },
    ...clientMeta(req),
  });
}

// ─── CSV exports ────────────────────────────────────────────────────────

const DATASETS = {
  residents: { schema: residentListQuery, run: exportsSvc.exportResidents, module: 'resident', labels: true },
  households: { schema: householdListQuery, run: exportsSvc.exportHouseholds, module: 'household' },
  eligibilities: { schema: eligibilityListQuery, run: exportsSvc.exportEligibilities, module: 'eligibility', labels: true },
  'audit-logs': { schema: auditListQuery, run: exportsSvc.exportAuditLogs, module: 'report', admin: true },
  'login-logs': { schema: loginLogQuery, run: exportsSvc.exportLoginLogs, module: 'report', admin: true },
};

export const isAdminDataset = (name) => Boolean(DATASETS[name]?.admin);

export async function exportCsv(req, res) {
  const name = req.params.dataset;
  const ds = DATASETS[name];
  if (!ds) throw notFound('Unknown export');
  const q = ds.schema.parse(req.query ?? {});

  let labelOf;
  if (ds.labels) {
    const types = await listTypes({ includeInactive: true });
    const map = Object.fromEntries(types.map((t) => [t.code, t.label]));
    labelOf = (code) => map[code] ?? code;
  }

  const rows = await ds.run(res, q, req.tenant, { labelOf });

  // Exports of personal data are audited (who downloaded what, with which filters).
  const { page: _p, pageSize: _s, ...filters } = q;
  writeAuditLog({
    module: ds.module,
    action: 'export',
    userId: req.user.id,
    barangayId: req.tenant.barangayId,
    newValues: { _meta: { dataset: name, format: 'csv', rows, filters } },
    ...clientMeta(req),
  });
}

// ─── Dashboard charts ───────────────────────────────────────────────────

export const charts = async (req, res) => res.json({ data: await chartData(req.tenant) });
