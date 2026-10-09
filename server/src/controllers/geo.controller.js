import * as geo from '../services/geo.service.js';

// Update/delete handlers load the current record into req.auditOld first so the
// audit middleware can store before/after values.

// Provinces
export const listProvinces = async (req, res) => res.json(await geo.listProvinces(req.valid.query));
export const listRegions = async (_req, res) => res.json({ data: await geo.listRegions() });
export const getProvince = async (req, res) => res.json({ data: await geo.getProvince(req.valid.params.id) });
export const createProvince = async (req, res) => res.status(201).json({ data: await geo.createProvince(req.valid.body) });
export async function updateProvince(req, res) {
  req.auditOld = await geo.getProvince(req.valid.params.id);
  res.json({ data: await geo.updateProvince(req.valid.params.id, req.valid.body) });
}
export async function deleteProvince(req, res) {
  req.auditOld = await geo.getProvince(req.valid.params.id);
  await geo.deleteProvince(req.valid.params.id);
  res.status(204).end();
}

// Cities / Municipalities
export const listCities = async (req, res) => res.json(await geo.listCities(req.valid.query));
export const getCity = async (req, res) => res.json({ data: await geo.getCity(req.valid.params.id) });
export const createCity = async (req, res) => res.status(201).json({ data: await geo.createCity(req.valid.body) });
export async function updateCity(req, res) {
  req.auditOld = await geo.getCity(req.valid.params.id);
  res.json({ data: await geo.updateCity(req.valid.params.id, req.valid.body) });
}
export async function deleteCity(req, res) {
  req.auditOld = await geo.getCity(req.valid.params.id);
  await geo.deleteCity(req.valid.params.id);
  res.status(204).end();
}

// Barangays (tenant-scoped via req.tenant)
export const listBarangays = async (req, res) => res.json(await geo.listBarangays(req.valid.query, req.tenant));
export const getBarangay = async (req, res) => res.json({ data: await geo.getBarangay(req.valid.params.id, req.tenant) });
export const createBarangay = async (req, res) => res.status(201).json({ data: await geo.createBarangay(req.valid.body) });
export async function updateBarangay(req, res) {
  req.auditOld = await geo.getBarangay(req.valid.params.id, req.tenant);
  res.json({ data: await geo.updateBarangay(req.valid.params.id, req.valid.body, req.tenant) });
}
export async function deleteBarangay(req, res) {
  req.auditOld = await geo.getBarangay(req.valid.params.id, req.tenant);
  await geo.deleteBarangay(req.valid.params.id, req.tenant);
  res.status(204).end();
}
