import * as stats from '../services/stats.service.js';

export async function summary(req, res) {
  const data = req.tenant.isSuperAdmin
    ? await stats.adminSummary()
    : await stats.barangaySummary(req.tenant.barangayId);
  res.json({ data });
}
