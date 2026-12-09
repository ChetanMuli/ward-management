const PERMISSIONS = Object.freeze([
  'VIEW_DASHBOARD',
  'VIEW_WARD_INFORMATION', 'VIEW_ELECTION_DATA', 'VIEW_WARD_UPDATES', 'VIEW_NOTIFICATIONS',
  'VIEW_HOUSES', 'CREATE_HOUSES', 'EDIT_HOUSES', 'DELETE_HOUSES',
  'VIEW_FAMILIES', 'CREATE_FAMILIES', 'EDIT_FAMILIES', 'DELETE_FAMILIES',
  'VIEW_CITIZENS', 'CREATE_CITIZENS', 'EDIT_CITIZENS', 'DELETE_CITIZENS',
  'VIEW_VOTERS', 'EDIT_VOTERS',
  'VIEW_COMPLAINTS', 'CREATE_COMPLAINTS', 'EDIT_COMPLAINTS', 'DELETE_COMPLAINTS', 'ASSIGN_COMPLAINTS',
  'VIEW_SCHEDULES', 'CREATE_SCHEDULES', 'EDIT_SCHEDULES', 'DELETE_SCHEDULES',
  'VIEW_18PLUS', 'EDIT_18PLUS',
  'VIEW_BIRTHDAYS',
  'EXPORT_DATA',
  'VIEW_SCHEMES', 'CREATE_SCHEMES', 'EDIT_SCHEMES', 'DELETE_SCHEMES',
  'VIEW_HOSPITALS', 'CREATE_HOSPITALS', 'EDIT_HOSPITALS', 'DELETE_HOSPITALS',
  'VIEW_MEDICALS', 'CREATE_MEDICALS', 'EDIT_MEDICALS', 'DELETE_MEDICALS',
  'VIEW_DEATH_RECORDS', 'CREATE_DEATH_RECORDS',
  'VIEW_GOVERNMENT_VOTER_LISTS', 'CREATE_GOVERNMENT_VOTER_LISTS',
  'VIEW_STAFF', 'CREATE_STAFF', 'EDIT_STAFF', 'DELETE_STAFF',
  'VIEW_USERS', 'EDIT_USERS', 'DELETE_USERS',
  'VIEW_WARDS', 'CREATE_WARDS', 'EDIT_WARDS', 'DELETE_WARDS',
  'VIEW_AUDIT', 'VIEW_RECYCLE_BIN', 'RESTORE_RECYCLE_BIN',
  'VIEW_CHAT', 'SEND_CHAT', 'CREATE_CHAT_GROUP', 'MANAGE_CHAT_GROUP', 'CREATE_STAKEHOLDERS', 'EDIT_STAKEHOLDERS', 'DELETE_STAKEHOLDERS',
]);

const ALL_PERMISSIONS = [...PERMISSIONS];

const NAGARSEVAK_CORE = Object.freeze([
  'VIEW_DASHBOARD','VIEW_WARD_INFORMATION','VIEW_WARD_UPDATES','VIEW_NOTIFICATIONS',
  'VIEW_HOUSES','CREATE_HOUSES','EDIT_HOUSES','VIEW_FAMILIES','CREATE_FAMILIES','EDIT_FAMILIES',
  'VIEW_CITIZENS','CREATE_CITIZENS','EDIT_CITIZENS','VIEW_VOTERS','VIEW_COMPLAINTS','ASSIGN_COMPLAINTS','EDIT_COMPLAINTS','DELETE_COMPLAINTS',
  'VIEW_SCHEDULES','CREATE_SCHEDULES','EDIT_SCHEDULES','DELETE_SCHEDULES',
  'VIEW_18PLUS','VIEW_BIRTHDAYS','EXPORT_DATA','VIEW_SCHEMES','VIEW_DEATH_RECORDS','CREATE_DEATH_RECORDS',
  'VIEW_HOSPITALS','CREATE_HOSPITALS','EDIT_HOSPITALS','DELETE_HOSPITALS',
  'VIEW_MEDICALS','CREATE_MEDICALS','EDIT_MEDICALS','DELETE_MEDICALS',
  'VIEW_CHAT','SEND_CHAT','VIEW_RECYCLE_BIN','RESTORE_RECYCLE_BIN','VIEW_USERS','VIEW_WARDS',
  'VIEW_ELECTION_DATA','VIEW_GOVERNMENT_VOTER_LISTS','CREATE_GOVERNMENT_VOTER_LISTS',
  'VIEW_STAFF','CREATE_STAFF','EDIT_STAFF','DELETE_STAFF'
]);

const EMPLOYEE_CORE = Object.freeze([
  'VIEW_DASHBOARD','VIEW_WARD_INFORMATION','VIEW_WARD_UPDATES','VIEW_NOTIFICATIONS',
  'VIEW_HOUSES','CREATE_HOUSES','EDIT_HOUSES','VIEW_FAMILIES','CREATE_FAMILIES','EDIT_FAMILIES',
  'VIEW_CITIZENS','CREATE_CITIZENS','EDIT_CITIZENS','VIEW_VOTERS','VIEW_COMPLAINTS','EDIT_COMPLAINTS',
  'VIEW_SCHEDULES','CREATE_SCHEDULES','EDIT_SCHEDULES',
  'VIEW_18PLUS','VIEW_BIRTHDAYS','EXPORT_DATA','VIEW_SCHEMES','VIEW_DEATH_RECORDS','CREATE_DEATH_RECORDS',
  'VIEW_HOSPITALS','CREATE_HOSPITALS','EDIT_HOSPITALS','DELETE_HOSPITALS',
  'VIEW_MEDICALS','CREATE_MEDICALS','EDIT_MEDICALS','DELETE_MEDICALS',
  'VIEW_CHAT','SEND_CHAT','VIEW_RECYCLE_BIN','RESTORE_RECYCLE_BIN','VIEW_WARDS',
  'VIEW_ELECTION_DATA','VIEW_GOVERNMENT_VOTER_LISTS'
]);

function normalisePermissions(value) {
  if (Array.isArray(value)) return [...new Set(value.filter(v => PERMISSIONS.includes(v)))];
  if (typeof value === 'string') {
    try { return normalisePermissions(JSON.parse(value)); } catch (_) { return []; }
  }
  return [];
}

function resolveFieldPermissions(roleName, stored) {
  // If stored is strictly undefined or null (brand-new account), provide standard role default
  if (stored === null || stored === undefined) {
    const core = roleName === 'NAGARSEVAK' ? NAGARSEVAK_CORE : roleName === 'EMPLOYEE' ? EMPLOYEE_CORE : [];
    return [...core];
  }
  const saved = normalisePermissions(stored);
  let permissions = [...saved];
  if (roleName === 'EMPLOYEE') {
    permissions = permissions.filter((p) => !['VIEW_USERS','EDIT_USERS','DELETE_USERS','VIEW_STAFF','CREATE_STAFF','EDIT_STAFF','DELETE_STAFF'].includes(p));
  }
  if (['NAGARSEVAK', 'EMPLOYEE'].includes(roleName)) {
    for (const p of ['VIEW_DASHBOARD', 'VIEW_WARDS']) {
      if (!permissions.includes(p)) permissions.push(p);
    }
  }
  if (roleName === 'NAGARSEVAK' && !permissions.includes('DELETE_COMPLAINTS')) {
    permissions.push('DELETE_COMPLAINTS');
  }
  const grantMedicalBundle = (allowDelete) => {
    for (const p of ['VIEW_HOSPITALS', 'CREATE_HOSPITALS', 'EDIT_HOSPITALS', 'VIEW_MEDICALS', 'CREATE_MEDICALS', 'EDIT_MEDICALS']) {
      if (!permissions.includes(p)) permissions.push(p);
    }
    if (allowDelete) {
      for (const p of ['DELETE_HOSPITALS', 'DELETE_MEDICALS']) {
        if (!permissions.includes(p)) permissions.push(p);
      }
    }
  };
  if (['NAGARSEVAK', 'EMPLOYEE'].includes(roleName) && (permissions.includes('VIEW_HOUSES') || permissions.includes('CREATE_HOUSES'))) {
    grantMedicalBundle(roleName === 'NAGARSEVAK');
  }
  // Keep hospital and medical permissions aligned so Hospitals page queries work smoothly for employees too.
  for (const action of ['VIEW', 'CREATE', 'EDIT', 'DELETE']) {
    if (permissions.includes(`${action}_HOSPITALS`) && !permissions.includes(`${action}_MEDICALS`)) {
      permissions.push(`${action}_MEDICALS`);
    }
  }
  if (roleName === 'NAGARSEVAK') {
    grantMedicalBundle(true);
  }
  return [...new Set(permissions)];
}

const CITIZEN_PORTAL_PERMISSIONS = Object.freeze([
  'VIEW_DASHBOARD',
  'VIEW_WARDS',
  'VIEW_WARD_INFORMATION',
  'VIEW_WARD_UPDATES',
  'VIEW_SCHEMES',
  'VIEW_HOSPITALS',
  'VIEW_MEDICALS',
  'VIEW_COMPLAINTS',
  'CREATE_COMPLAINTS',
  'VIEW_CHAT',
  'SEND_CHAT',
  'VIEW_NOTIFICATIONS',
]);

function resolveUserPermissions(roleName, userPermissions, employeePermissions) {
  if (roleName === 'SUPER_ADMIN') return [...ALL_PERMISSIONS];
  let permissions =
    roleName === 'NAGARSEVAK' || roleName === 'EMPLOYEE'
      ? resolveFieldPermissions(roleName, roleName === 'EMPLOYEE' ? employeePermissions : userPermissions)
      : normalisePermissions(
          roleName === 'SUB_MASTER_ADMIN' || roleName === 'SOCIAL_WORKER' || roleName === 'CANDIDATE'
            ? userPermissions
            : employeePermissions
        );

  if (roleName === 'SUB_MASTER_ADMIN' && !permissions.includes('DELETE_COMPLAINTS')) {
    permissions.push('DELETE_COMPLAINTS');
  }
  if (roleName === 'CITIZEN') {
    for (const permission of CITIZEN_PORTAL_PERMISSIONS) {
      if (!permissions.includes(permission)) permissions.push(permission);
    }
  }
  return permissions;
}

module.exports = {
  PERMISSIONS,
  ALL_PERMISSIONS,
  NAGARSEVAK_CORE,
  EMPLOYEE_CORE,
  CITIZEN_PORTAL_PERMISSIONS,
  normalisePermissions,
  resolveFieldPermissions,
  resolveUserPermissions,
};
