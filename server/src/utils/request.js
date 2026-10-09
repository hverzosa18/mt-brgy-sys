export const clientMeta = (req) => ({
  ipAddress: req.ip ?? null,
  userAgent: req.headers['user-agent']?.slice(0, 500) ?? null,
});
