import * as audit from '../services/audit.service.js';

export const list = async (req, res) => res.json(await audit.listAuditLogs(req.valid.query, req.tenant));

export const get = async (req, res) => res.json({ data: await audit.getAuditLog(req.valid.params.id, req.tenant) });

export const login = async (req, res) => res.json(await audit.listLoginLogs(req.valid.query, req.tenant));

/** User-management entries only (spec §7.4 /audit-logs/users). */
export const users = async (req, res) =>
  res.json(await audit.listAuditLogs({ ...req.valid.query, module: ['user'] }, req.tenant));

export const activity = async (req, res) => res.json(await audit.listActivity(req.valid.query, req.tenant));
