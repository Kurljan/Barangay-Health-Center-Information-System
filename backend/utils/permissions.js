'use strict';

const ADMIN_PROFESSIONS = ['IT Specialist', 'Midwife', 'BHW'];
const SUPER_ADMIN_EMAIL = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();

function isSuperAdmin(user) {
  if (!user) return false;
  return (
    user.role === 'Admin' &&
    String(user.email || '').toLowerCase().trim() === SUPER_ADMIN_EMAIL
  );
}

function getEffectiveProfession(user) {
  if (!user) return '';
  if (user.role === 'Admin') {
    if (ADMIN_PROFESSIONS.includes(user.profession)) return user.profession;
    return isSuperAdmin(user) ? 'IT Specialist' : '';
  }
  return user.role || '';
}

function isClinicalStaff(user) {
  if (!user) return false;
  if (user.role === 'Midwife' || user.role === 'BHW') return true;
  if (user.role === 'Admin' && (user.profession === 'Midwife' || user.profession === 'BHW')) {
    return true;
  }
  return false;
}

function getPermissions(user) {
  if (!user) {
    return {
      canManageSystem: false,
      canReadMedical: false,
      canWriteMedical: false,
      canDeleteMedical: false,
      canApproveProfession: false,
    };
  }

  const role = user.role;
  const prof = getEffectiveProfession(user);
  const superAdmin = isSuperAdmin(user);

  const isAdmin = role === 'Admin';
  const isAdminIT = isAdmin && prof === 'IT Specialist';
  const isAdminMidwife = isAdmin && prof === 'Midwife';

  return {
    canManageSystem: isAdmin,
    canReadMedical: !isAdminIT && (role === 'Midwife' || role === 'BHW' || isAdmin),
    canWriteMedical: role === 'Midwife' || isAdminMidwife,
    canDeleteMedical: isAdminMidwife,
    canApproveProfession: superAdmin,
  };
}

function getExpectedMasterCode(superAdminUser) {
  const raw = (
    superAdminUser?._id ||
    superAdminUser?.id ||
    superAdminUser?.username ||
    'ADMIN'
  )
    .toString()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-4)
    .toUpperCase() || '7729';
  return `BHIS-MASTER-${raw}-SA01`;
}

module.exports = {
  ADMIN_PROFESSIONS,
  SUPER_ADMIN_EMAIL,
  isSuperAdmin,
  getEffectiveProfession,
  isClinicalStaff,
  getPermissions,
  getExpectedMasterCode,
};
