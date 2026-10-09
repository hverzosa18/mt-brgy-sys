export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  BRGY_ADMIN: 'brgy_admin',
  BRGY_STAFF: 'brgy_staff',
  VIEWER: 'viewer',
});

export const ROLE_VALUES = Object.values(ROLES);

export const BARANGAY_ROLES = [ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF, ROLES.VIEWER];

export const ROLE_LABELS = Object.freeze({
  super_admin: 'Super Admin',
  brgy_admin: 'Barangay Admin',
  brgy_staff: 'Barangay Staff',
  viewer: 'Viewer',
});

export const RECORD_STATUS = Object.freeze({ ACTIVE: 'active', INACTIVE: 'inactive' });
export const RECORD_STATUS_VALUES = Object.values(RECORD_STATUS);

export const CITY_TYPES = Object.freeze({ CITY: 'city', MUNICIPALITY: 'municipality' });
export const CITY_TYPE_VALUES = Object.values(CITY_TYPES);

export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

// ─── Audit (Phase 2) ──────────────────────────────────────────────────
export const AUDIT_MODULES = ['province', 'city', 'barangay', 'user', 'resident', 'household', 'eligibility', 'auth'];
export const AUDIT_ACTIONS = ['create', 'update', 'delete', 'login', 'logout', 'login_failed', 'export'];
export const LOGIN_STATUSES = ['success', 'failed'];

/** Modules shown on the "Admin Panel Logs" tab (geography + barangay settings). */
export const ADMIN_PANEL_MODULES = ['province', 'city', 'barangay'];

export const AUDIT_MODULE_LABELS = Object.freeze({
  province: 'Province',
  city: 'City / Municipality',
  barangay: 'Barangay',
  user: 'User',
  resident: 'Resident',
  household: 'Household',
  eligibility: 'Eligibility',
  auth: 'Authentication',
});

export const AUDIT_ACTION_LABELS = Object.freeze({
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  login: 'Signed in',
  logout: 'Signed out',
  login_failed: 'Failed sign-in',
  export: 'Exported',
});
