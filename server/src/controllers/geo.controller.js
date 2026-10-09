import * as geo from '../services/geo.service.js';

// Provinces
export const listProvinces = async (req, res) => res.json(await geo.listProvinces(req.valid.query));
export const listRegions = async (_req, res) => res.json({ data: await geo.listRegions() });
export const getProvince = async (req, res) => res.json({ data: await geo.getProvince(req.valid.params.id) });
export const createProvince = async (req, res) => res.status(201).json({ data: await geo.createProvince(req.valid.body) });
export const updateProvince = async (req, res) =>
  res.json({ data: await geo.updateProvince(req.valid.params.id, req.valid.body) });
export const deleteProvince = async (req, res) => {
  await geo.deleteProvince(req.valid.params.id);
  res.status(204).end();
};

// Cities / Municipalities
export const listCities = async (req, res) => res.json(await geo.listCities(req.valid.query));
export const getCity = async (req, res) => res.json({ data: await geo.getCity(req.valid.params.id) });
export const createCity = async (req, res) => res.status(201).json({ data: await geo.createCity(req.valid.body) });
export const updateCity = async (req, res) => res.json({ data: await geo.updateCity(req.valid.params.id, req.valid.body) });
export const deleteCity = async (req, res) => {
  await geo.deleteCity(req.valid.params.id);
  res.status(204).end();
};

// Barangays (tenant-scoped via req.tenant)
export const listBarangays = async (req, res) => res.json(await geo.listBarangays(req.valid.query, req.tenant));
export const getBarangay = async (req, res) => res.json({ data: await geo.getBarangay(req.valid.params.id, req.tenant) });
export const createBarangay = async (req, res) => res.status(201).json({ data: await geo.createBarangay(req.valid.body) });
export const updateBarangay = async (req, res) =>
  res.json({ data: await geo.updateBarangay(req.valid.params.id, req.valid.body, req.tenant) });
export const deleteBarangay = async (req, res) => {
  await geo.deleteBarangay(req.valid.params.id, req.tenant);
  res.status(204).end();
};
