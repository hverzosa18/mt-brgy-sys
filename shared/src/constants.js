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
export const AUDIT_MODULES = ['province', 'city', 'barangay', 'user', 'resident', 'household', 'eligibility', 'auth', 'certificate', 'report'];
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
  certificate: 'Certificate',
  report: 'Report / export',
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

// ─── Residents (Phase 3) ──────────────────────────────────────────────
export const SEX_OPTIONS = ['male', 'female'];
export const SEX_LABELS = Object.freeze({ male: 'Male', female: 'Female' });

export const RESIDENT_STATUSES = ['active', 'deceased', 'transferred'];
export const RESIDENT_STATUS_LABELS = Object.freeze({ active: 'Active', deceased: 'Deceased', transferred: 'Transferred' });

export const SECTORS = ['senior', 'pwd', 'solo_parent', 'four_ps', 'ip'];
export const SECTOR_LABELS = Object.freeze({
  senior: 'Senior Citizen',
  pwd: 'PWD',
  solo_parent: 'Solo Parent',
  four_ps: '4Ps',
  ip: 'Indigenous People',
});
/** Senior tagging is automatic (age ≥ 60, spec §10.1); the rest are set by staff. */
export const SENIOR_AGE = 60;
export const MANUAL_SECTORS = ['pwd', 'solo_parent', 'four_ps', 'ip'];

export const CIVIL_STATUSES = ['single', 'married', 'widowed', 'separated', 'annulled', 'live_in'];
export const CIVIL_STATUS_LABELS = Object.freeze({
  single: 'Single',
  married: 'Married',
  widowed: 'Widowed',
  separated: 'Separated',
  annulled: 'Annulled',
  live_in: 'Live-in',
});

export const EDUCATION_LEVELS = [
  'none',
  'elementary_undergrad',
  'elementary_grad',
  'high_school_undergrad',
  'high_school_grad',
  'senior_high_grad',
  'vocational',
  'college_undergrad',
  'college_grad',
  'post_grad',
];
export const EDUCATION_LABELS = Object.freeze({
  none: 'No formal education',
  elementary_undergrad: 'Elementary undergraduate',
  elementary_grad: 'Elementary graduate',
  high_school_undergrad: 'High school undergraduate',
  high_school_grad: 'High school graduate',
  senior_high_grad: 'Senior high graduate',
  vocational: 'Vocational / TESDA',
  college_undergrad: 'College undergraduate',
  college_grad: 'College graduate',
  post_grad: 'Post-graduate',
});

export const RELATIONSHIPS_TO_HEAD = ['head', 'spouse', 'child', 'parent', 'sibling', 'grandchild', 'grandparent', 'in_law', 'relative', 'non_relative'];
export const RELATIONSHIP_LABELS = Object.freeze({
  head: 'Head',
  spouse: 'Spouse',
  child: 'Child',
  parent: 'Parent',
  sibling: 'Sibling',
  grandchild: 'Grandchild',
  grandparent: 'Grandparent',
  in_law: 'In-law',
  relative: 'Other relative',
  non_relative: 'Non-relative',
});

export const EMPLOYMENT_STATUSES = ['employed', 'self_employed', 'unemployed', 'student', 'retired', 'homemaker', 'ofw'];
export const EMPLOYMENT_LABELS = Object.freeze({
  employed: 'Employed',
  self_employed: 'Self-employed',
  unemployed: 'Unemployed',
  student: 'Student',
  retired: 'Retired',
  homemaker: 'Homemaker',
  ofw: 'OFW',
});

/** Monthly household-member income brackets (PHP). */
export const INCOME_BRACKETS = ['none', 'below_10k', '10k_20k', '20k_40k', '40k_70k', '70k_140k', 'above_140k'];
export const INCOME_LABELS = Object.freeze({
  none: 'No income',
  below_10k: 'Below ₱10,000',
  '10k_20k': '₱10,000 – ₱19,999',
  '20k_40k': '₱20,000 – ₱39,999',
  '40k_70k': '₱40,000 – ₱69,999',
  '70k_140k': '₱70,000 – ₱139,999',
  above_140k: '₱140,000 and above',
});

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const VALID_ID_MIME_TYPES = [...PHOTO_MIME_TYPES, 'application/pdf'];

// ─── Households (Phase 4) ─────────────────────────────────────────────
export const DWELLING_TYPES = ['concrete', 'semi_concrete', 'light_materials', 'makeshift', 'mixed'];
export const DWELLING_LABELS = Object.freeze({
  concrete: 'Concrete',
  semi_concrete: 'Semi-concrete',
  light_materials: 'Wood / light materials',
  makeshift: 'Makeshift / salvaged',
  mixed: 'Mixed materials',
});

export const WATER_SOURCES = ['level_3', 'level_2', 'level_1', 'refilling_station', 'spring_river', 'other'];
export const WATER_LABELS = Object.freeze({
  level_3: 'Level III – piped into home',
  level_2: 'Level II – communal faucet',
  level_1: 'Level I – well / hand pump',
  refilling_station: 'Water refilling station',
  spring_river: 'Spring / river / rain',
  other: 'Other',
});

export const ELECTRICITY_SOURCES = ['utility', 'solar', 'generator', 'shared', 'none'];
export const ELECTRICITY_LABELS = Object.freeze({
  utility: 'Electric cooperative / utility',
  solar: 'Solar',
  generator: 'Generator',
  shared: 'Shared connection',
  none: 'No electricity',
});

// ─── Eligibility (Phase 5) ────────────────────────────────────────────
// Sector codes now come from the eligibility_types table; SECTORS / SECTOR_LABELS above are
// the seeded defaults, used only as fallbacks before the types have loaded.
export const ELIGIBILITY_STATES = ['active', 'expired', 'revoked'];
export const ELIGIBILITY_STATE_LABELS = Object.freeze({ active: 'Active', expired: 'Expired', revoked: 'Revoked' });

/** Records whose type still counts toward residents.sectors (expired = needs renewal, still in the sector). */
export const SECTOR_COUNTING_STATES = ['active', 'expired'];

/** Days before expiry that a record shows up as a renewal reminder. */
export const RENEWAL_WINDOW_DAYS = 30;
export const MAX_ELIGIBILITY_DOCUMENTS = 5;

export const AUTO_RULE_FIELDS = ['age', 'sex', 'civilStatus'];
export const AUTO_RULE_FIELD_LABELS = Object.freeze({ age: 'Age', sex: 'Sex', civilStatus: 'Civil status' });
export const AUTO_RULE_OPERATORS = ['>=', '>', '<=', '<', '='];
export const DETAIL_FIELD_TYPES = ['text', 'number', 'select'];

// ─── Reports (Phase 6) ────────────────────────────────────────────────
export const CERTIFICATE_TYPES = ['barangay_clearance', 'residency', 'indigency'];
export const CERTIFICATE_LABELS = Object.freeze({
  barangay_clearance: 'Barangay Clearance',
  residency: 'Certificate of Residency',
  indigency: 'Certificate of Indigency',
});
/** Short codes used in control numbers, e.g. CLR-2026-00042. */
export const CERTIFICATE_PREFIX = Object.freeze({ barangay_clearance: 'CLR', residency: 'RES', indigency: 'IND' });
/** Days a certificate stays valid (printed on the document). */
export const CERTIFICATE_VALIDITY_DAYS = Object.freeze({ barangay_clearance: 180, residency: 180, indigency: 90 });
export const CERTIFICATE_PURPOSES = [
  'Employment',
  'Local employment requirement',
  'Business permit',
  'Bank requirement',
  'Scholarship application',
  'Postal ID / government ID',
  'Medical / hospital assistance',
  'Burial assistance',
  'Educational assistance',
  'PhilHealth / SSS / Pag-IBIG requirement',
  'Court / legal requirement',
  'Travel requirement',
];

/** Datasets that can be downloaded as CSV. */
export const EXPORT_DATASETS = ['residents', 'households', 'eligibilities', 'audit-logs', 'login-logs'];
export const EXPORT_MAX_ROWS = 100_000;
