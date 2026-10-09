import { snapshot, writeAuditLog } from '../services/audit.service.js';
import { clientMeta } from '../utils/request.js';

/**
 * Audit middleware (spec §6.3). Writes one audit_logs row after a successful
 * response (status < 400).
 *
 *  - newValues: the record the handler responded with (`{ data }`), sanitized —
 *    not req.body, so passwords never reach the log and server-side defaults are captured.
 *  - oldValues: whatever the handler put on `req.auditOld` before changing the record.
 *  - req.auditMeta (optional): extra facts merged into newValues as `_meta`
 *    (e.g. { passwordChanged: true }), since secrets themselves are never logged.
 *
 * Options:
 *   module, action            AuditModule / AuditAction values
 *   recordId(req, data, old)  defaults to data.id → old.id → req.params.id
 *   barangayId(req, data, old) defaults to data.barangayId → old.barangayId → tenant barangay
 */
export function audit({ module, action, recordId, barangayId }) {
  return (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      res.locals.auditBody = body;
      return json(body);
    };

    res.on('finish', () => {
      if (res.statusCode >= 400) return;
      const data = res.locals.auditBody?.data ?? null;
      const old = req.auditOld ?? null;

      let newValues = action === 'delete' ? null : snapshot(data);
      if (req.auditMeta) newValues = { ...(newValues ?? {}), _meta: req.auditMeta };

      writeAuditLog({
        module,
        action,
        userId: req.user?.id,
        recordId: recordId ? recordId(req, data, old) : (data?.id ?? old?.id ?? req.params?.id),
        barangayId: barangayId
          ? barangayId(req, data, old)
          : (data?.barangayId ?? old?.barangayId ?? req.tenant?.barangayId ?? null),
        oldValues: snapshot(old),
        newValues,
        ...clientMeta(req),
      });
    });

    next();
  };
}

/** Barangay rows are their own tenant. */
export const barangayOwnId = (req, data, old) => data?.id ?? old?.id ?? req.params?.id;

/** Geography above barangay level is platform-wide. */
export const noBarangay = () => null;
