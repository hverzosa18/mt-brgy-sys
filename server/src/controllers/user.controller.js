import * as users from '../services/user.service.js';
import { userCreateSchema, userUpdateSchema } from '../validators/index.js';

export const list = async (req, res) => res.json(await users.listUsers(req.valid.query, req.tenant));

export const get = async (req, res) => res.json({ data: await users.getUser(req.valid.params.id, req.tenant) });

export async function create(req, res) {
  // Barangay admins always create users inside their own barangay; inject before validating.
  const body = req.tenant.isSuperAdmin ? req.body : { ...req.body, barangayId: req.tenant.barangayId };
  const input = userCreateSchema.parse(body);
  res.status(201).json({ data: await users.createUser(input, req.tenant) });
}

export async function update(req, res) {
  const input = userUpdateSchema.parse(req.body ?? {});
  req.auditOld = await users.getUser(req.valid.params.id, req.tenant);
  if (input.password) req.auditMeta = { passwordChanged: true };
  res.json({ data: await users.updateUser(req.valid.params.id, input, req.tenant, req.user) });
}

export async function remove(req, res) {
  req.auditOld = await users.getUser(req.valid.params.id, req.tenant);
  await users.deleteUser(req.valid.params.id, req.tenant, req.user);
  res.status(204).end();
}

export async function unlock(req, res) {
  req.auditOld = await users.getUser(req.valid.params.id, req.tenant);
  req.auditMeta = { loginLockCleared: true };
  res.json({ data: await users.unlockUser(req.valid.params.id, req.tenant) });
}
