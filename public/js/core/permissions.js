'use strict';
/* ================================================================
   BHIS — Centralized Permission Matrix (Frontend)
   Mirrors backend/utils/permissions.js
   ================================================================ */

window.Permissions = {
  ADMIN_PROFESSIONS: ['IT Specialist', 'Midwife', 'BHW'],
  SUPER_ADMIN_EMAIL: 'maxismad63@gmail.com',

  isSuperAdmin(session) {
    if (!session) return false;
    return (
      session.role === 'Admin' &&
      String(session.email || '').toLowerCase().trim() === this.SUPER_ADMIN_EMAIL
    );
  },

  effectiveProfession(session) {
    if (!session) return '';
    if (session.role === 'Admin') {
      if (this.ADMIN_PROFESSIONS.includes(session.profession)) return session.profession;
      return this.isSuperAdmin(session) ? 'IT Specialist' : '';
    }
    return session.role || '';
  },

  isClinicalVaccinator(userOrSession) {
    if (!userOrSession) return false;
    const role = userOrSession.role;
    if (role === 'Midwife' || role === 'BHW') return true;
    if (role === 'Admin' && (userOrSession.profession === 'Midwife' || userOrSession.profession === 'BHW')) {
      return true;
    }
    return false;
  },

  get(session) {
    const s = session || (window.Auth ? Auth.getSession() : null);
    if (!s) {
      return {
        canManageSystem: false,
        canReadMedical: false,
        canWriteMedical: false,
        canDeleteMedical: false,
        canApproveProfession: false,
      };
    }
    if (s.permissions && typeof s.permissions.canReadMedical === 'boolean') {
      return s.permissions;
    }
    const role = s.role;
    const prof = this.effectiveProfession(s);
    const isAdmin = role === 'Admin';
    const isAdminIT = isAdmin && prof === 'IT Specialist';
    const isAdminMidwife = isAdmin && prof === 'Midwife';

    return {
      canManageSystem: isAdmin,
      canReadMedical: !isAdminIT && (role === 'Midwife' || role === 'BHW' || isAdmin),
      canWriteMedical: role === 'Midwife' || isAdminMidwife,
      canDeleteMedical: isAdminMidwife,
      canApproveProfession: this.isSuperAdmin(s),
    };
  },

  has(perm, session) {
    return Boolean(this.get(session)[perm]);
  },
};
