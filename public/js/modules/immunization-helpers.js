'use strict';
/* ================================================================
   BHIS — Barangay Health Information System
   immunization-helpers.js — Philippine DOH EPI Standards & Calculations
   ================================================================ */

const Imm = {
  // Matches a logged child vaccine ID against a masterlist vaccine definition
  isMatch(cvVaccineId, masterVaccine) {
    if (!cvVaccineId || !masterVaccine) return false;
    const cid = String(cvVaccineId).toLowerCase().trim();
    const vid = String(masterVaccine.id || masterVaccine._id || '').toLowerCase().trim();
    if (cid && vid && cid === vid) return true;
    if (masterVaccine.code && cid === masterVaccine.code.toLowerCase().trim()) return true;
    if (masterVaccine.aliases && masterVaccine.aliases.some(a => cid === String(a).toLowerCase().trim())) return true;
    
    // Keyword fallback
    const vname = (masterVaccine.name || '').toLowerCase();
    if (cid === 'bcg' && vname.includes('bcg')) return true;
    if (cid === 'hepb' && (vname.includes('hepa') || vname.includes('hepb'))) return true;
    if ((cid === 'dpt' || cid === 'penta') && (vname.includes('pentavalent') || vname.includes('dtp'))) return true;
    if (cid === 'opv' && vname.includes('opv')) return true;
    if (cid === 'ipv' && vname.includes('ipv')) return true;
    if (cid === 'pcv' && vname.includes('pcv')) return true;
    if (cid === 'rotavirus' && (vname.includes('rota') || vname.includes('rotavirus'))) return true;
    if ((cid === 'mcv' || cid === 'mmr' || cid === 'measles') && (vname.includes('mmr') || vname.includes('measles') || vname.includes('mcv'))) return true;
    return false;
  },

  completion(c) {
    if (!TOTAL_VACCINE_DOSES) return 0;
    const given = VACCINE_SCHEDULE.reduce((sum, v) =>
      sum + (v.doses || []).filter(d => (c.vaccines || []).some(cv => Imm.isMatch(cv.vaccineId, v) && Number(cv.dose ?? cv.doseNumber) === Number(d.dose) && (cv.status === 'Given' || !cv.status))).length, 0);
    return Math.min(100, Math.round((given / TOTAL_VACCINE_DOSES) * 100));
  },

  scheduleRows(c) {
    const dobIso = String(c.dob || '').split('T')[0].trim();
    const dobUtc = /^\d{4}-\d{2}-\d{2}$/.test(dobIso) ? new Date(dobIso + 'T00:00:00Z') : new Date(c.dob);
    const nowLocal = new Date();
    const todayIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
    const todayUtc = new Date(todayIso + 'T00:00:00Z');
    const rows = [];
    VACCINE_SCHEDULE.forEach(v => {
      (v.doses || []).forEach(d => {
        const dueUtc = new Date(dobUtc.getTime() + (d.dayOffset || 0) * 86400000);
        const dueIso = isNaN(dueUtc.getTime()) ? todayIso : dueUtc.toISOString().split('T')[0];
        const entry = (c.vaccines || []).find(cv => Imm.isMatch(cv.vaccineId, v) && Number(cv.dose ?? cv.doseNumber) === Number(d.dose));
        const diffDays = isNaN(dueUtc.getTime()) ? 0 : Math.round((dueUtc - todayUtc) / 86400000);
        const schedDateRaw = entry ? String(entry.scheduledDate || entry.date || '').split('T')[0].trim() : '';
        const isPastScheduled = !!(
          entry &&
          (entry.status === 'Overdue' ||
            (entry.status === 'Scheduled' && /^\d{4}-\d{2}-\d{2}$/.test(schedDateRaw) && schedDateRaw < todayIso))
        );
        let status = 'upcoming';
        if (entry && (entry.status === 'Given' || !entry.status)) status = 'given';
        else if (isPastScheduled) status = 'overdue';
        else if (entry && entry.status === 'Scheduled') status = 'scheduled';
        else if (dueIso < todayIso) status = 'overdue';
        else if (diffDays <= 14) status = 'due';
        rows.push({
          vaccineId: v.id || v._id,
          code: v.code || '',
          vaccineName: v.name,
          route: v.route || '',
          site: v.site || '',
          dosage: v.dosage || '',
          description: v.description || '',
          dose: d.dose,
          doseLabel: d.label,
          recommendedAge: d.recommendedAge || d.label,
          dueDate: dueIso,
          dateGiven: (entry && status === 'given') ? (entry.dateGiven || entry.date || null) : null,
          dateScheduled: (entry && (status === 'scheduled' || isPastScheduled)) ? (entry.scheduledDate || entry.date || null) : null,
          scheduledTime: entry?.scheduledTime || '',
          venue: entry?.venue || '',
          lotNumber: entry?.lotNumber || '',
          adminSite: entry?.site || v.site || '',
          givenBy: entry?.givenBy || '',
          remarks: entry?.remarks || '',
          status,
          entry: entry || null
        });
      });
    });
    return rows;
  },

  schedulableDoses(c) {
    const rows = this.scheduleRows(c);
    return rows.filter(r => r.status !== 'given');
  },

  isOverdue(c) {
    const rows = this.scheduleRows(c);
    // Core DOH EPI completion check
    const bcg = rows.some(r => (r.code === 'bcg' || r.vaccineName.includes('BCG')) && r.status === 'given');
    const pentaCount = rows.filter(r => (r.code === 'pentavalent' || r.vaccineName.includes('Pentavalent')) && r.status === 'given').length;
    const opvCount = rows.filter(r => (r.code === 'opv' || r.vaccineName.includes('OPV')) && r.status === 'given').length;
    const ipvCount = rows.filter(r => (r.code === 'ipv' || r.vaccineName.includes('IPV')) && r.status === 'given').length;
    const pcvCount = rows.filter(r => (r.code === 'pcv' || r.vaccineName.includes('PCV')) && r.status === 'given').length;
    const mmrCount = rows.filter(r => (r.code === 'mmr' || r.vaccineName.includes('MMR')) && r.status === 'given').length;
    const isCoreFIC = bcg && pentaCount >= 3 && opvCount >= 3 && ipvCount >= 1 && pcvCount >= 3 && mmrCount >= 1;

    if (isCoreFIC) {
      // Already FIC/CIC Complete: only flag overdue if an explicit appointment/booster was marked Overdue or past Scheduled
      return rows.some(r => r.status === 'overdue' && r.entry && (r.entry.status === 'Overdue' || r.entry.status === 'Scheduled'));
    }
    // Exclude optional/supplementary Rotavirus from automatic overdue unless explicitly scheduled/marked Overdue
    return rows.some(r => {
      if (r.status !== 'overdue') return false;
      const isOptional = r.code === 'rotavirus' || (r.vaccineName || '').toLowerCase().includes('rotavirus');
      if (isOptional && !(r.entry && (r.entry.status === 'Overdue' || r.entry.status === 'Scheduled'))) return false;
      return true;
    });
  },

  // DOH Fully Immunized Child (FIC) & Completely Immunized Child (CIC) Status
  ficStatus(c) {
    const rows = this.scheduleRows(c);
    const isCoreRow = (r) =>
      r.code === 'bcg' || r.vaccineName.includes('BCG') ||
      r.code === 'pentavalent' || r.vaccineName.includes('Pentavalent') ||
      r.code === 'opv' || r.vaccineName.includes('OPV') ||
      ((r.code === 'ipv' || r.vaccineName.includes('IPV')) && Number(r.dose) === 1) ||
      r.code === 'pcv' || r.vaccineName.includes('PCV') ||
      ((r.code === 'mmr' || r.vaccineName.includes('MMR')) && Number(r.dose) === 1);

    const bcg = rows.some(r => (r.code === 'bcg' || r.vaccineName.includes('BCG')) && r.status === 'given');
    const pentaCount = rows.filter(r => (r.code === 'pentavalent' || r.vaccineName.includes('Pentavalent')) && r.status === 'given').length;
    const opvCount = rows.filter(r => (r.code === 'opv' || r.vaccineName.includes('OPV')) && r.status === 'given').length;
    const ipvCount = rows.filter(r => (r.code === 'ipv' || r.vaccineName.includes('IPV')) && r.status === 'given').length;
    const pcvCount = rows.filter(r => (r.code === 'pcv' || r.vaccineName.includes('PCV')) && r.status === 'given').length;
    const mmrCount = rows.filter(r => (r.code === 'mmr' || r.vaccineName.includes('MMR')) && r.status === 'given').length;

    const isCoreFIC = bcg && pentaCount >= 3 && opvCount >= 3 && ipvCount >= 1 && pcvCount >= 3 && mmrCount >= 1;
    const givenCount = rows.filter(r => r.status === 'given').length;
    const totalCount = rows.length;

    // Age calculation at last core FIC dose (so FIC achieved <1yr is not downgraded by a 12-month booster)
    const dob = new Date(c.dob);
    const coreGivenDates = rows
      .filter(r => isCoreRow(r) && r.status === 'given' && r.dateGiven)
      .map(r => new Date(r.dateGiven))
      .filter(dt => !isNaN(dt.getTime()));
    const refDate = (isCoreFIC && coreGivenDates.length)
      ? new Date(Math.max(...coreGivenDates.map(dt => dt.getTime())))
      : new Date();
    const ageDays = (refDate - dob) / 86400000;
    const isUnder1Year = ageDays <= 365.25;
    const hasOverdue = this.isOverdue(c);

    let badge = 'Progress';
    let label = 'Immunization in Progress';
    if (isCoreFIC) {
      if (isUnder1Year) {
        badge = 'FIC';
        label = 'Fully Immunized Child (FIC) before 1 Year';
      } else {
        badge = 'CIC';
        label = 'Completely Immunized Child (CIC)';
      }
    } else if (hasOverdue) {
      badge = 'Overdue';
      label = 'Has Overdue DOH Doses';
    } else if (givenCount === 0) {
      badge = 'Pending';
      label = 'No Doses Recorded Yet';
    }

    return {
      isCoreFIC,
      badge,
      label,
      givenCount,
      totalCount,
      pct: this.completion(c),
      details: {
        bcg: bcg,
        penta: pentaCount,
        opv: opvCount,
        ipv: ipvCount,
        pcv: pcvCount,
        mmr: mmrCount
      }
    };
  },

  isFIC(c) { return this.ficStatus(c).isCoreFIC; },

  nextDoseOptions(c) {
    const opts = [];
    VACCINE_SCHEDULE.forEach(v => (v.doses || []).forEach(d => {
      const alreadyGiven = (c.vaccines || []).some(cv => Imm.isMatch(cv.vaccineId, v) && Number(cv.dose ?? cv.doseNumber) === Number(d.dose) && (cv.status === 'Given' || !cv.status));
      if (!alreadyGiven) {
        opts.push({
          vaccineId: v.id || v._id,
          code: v.code || '',
          dose: d.dose,
          label: `${v.name} — Dose ${d.dose} (${d.recommendedAge || d.label})`,
          recommendedAge: d.recommendedAge || d.label,
          route: v.route || '',
          site: v.site || '',
          dosage: v.dosage || '',
          description: v.description || ''
        });
      }
    }));
    return opts;
  },
};

window.Imm = Imm;
