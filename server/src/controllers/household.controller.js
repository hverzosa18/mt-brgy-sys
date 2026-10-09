import * as households from '../services/household.service.js';
import {
  householdCreateSchema,
  householdHeadSchema,
  householdMemberSchema,
  householdMemberUpdateSchema,
  householdUpdateSchema,
} from '../validators/index.js';

const nameOf = (household, residentId) => household?.members?.find((m) => m.id === residentId)?.fullName ?? residentId;

export const list = async (req, res) => res.json(await households.listHouseholds(req.valid.query, req.tenant));
export const puroks = async (req, res) => res.json({ data: await households.listPuroks(req.tenant) });
export const nextNumber = async (req, res) => res.json({ data: await households.nextHouseholdNo(req.tenant) });
export const get = async (req, res) => res.json({ data: await households.getHousehold(req.valid.params.id, req.tenant) });

export async function create(req, res) {
  const input = householdCreateSchema.parse(req.body ?? {});
  res.status(201).json({ data: await households.createHousehold(input, req.tenant) });
}

export async function update(req, res) {
  const input = householdUpdateSchema.parse(req.body ?? {});
  req.auditOld = await households.getHousehold(req.valid.params.id, req.tenant);
  res.json({ data: await households.updateHousehold(req.valid.params.id, input, req.tenant) });
}

export async function remove(req, res) {
  req.auditOld = await households.getHousehold(req.valid.params.id, req.tenant);
  await households.deleteHousehold(req.valid.params.id, req.tenant);
  res.status(204).end();
}

// ─── Members (linked via residents.household_id) ───────────────────────

export async function addMember(req, res) {
  const input = householdMemberSchema.parse(req.body ?? {});
  req.auditOld = await households.getHousehold(req.valid.params.id, req.tenant);
  const data = await households.addMember(req.valid.params.id, input, req.tenant);
  req.auditMeta = { memberAdded: nameOf(data, input.residentId), ...(input.move && { movedFromAnotherHousehold: true }) };
  res.json({ data });
}

export async function updateMember(req, res) {
  const input = householdMemberUpdateSchema.parse(req.body ?? {});
  const { id, residentId } = req.valid.params;
  req.auditOld = await households.getHousehold(id, req.tenant);
  const data = await households.updateMember(id, residentId, input, req.tenant);
  req.auditMeta = { memberUpdated: nameOf(data, residentId), relationshipToHead: input.relationshipToHead };
  res.json({ data });
}

export async function removeMember(req, res) {
  const { id, residentId } = req.valid.params;
  req.auditOld = await households.getHousehold(id, req.tenant);
  req.auditMeta = { memberRemoved: nameOf(req.auditOld, residentId) };
  res.json({ data: await households.removeMember(id, residentId, req.tenant) });
}

export async function setHead(req, res) {
  const { residentId } = householdHeadSchema.parse(req.body ?? {});
  req.auditOld = await households.getHousehold(req.valid.params.id, req.tenant);
  const data = await households.setHead(req.valid.params.id, residentId, req.tenant);
  req.auditMeta = { newHead: nameOf(data, residentId) };
  res.json({ data });
}
