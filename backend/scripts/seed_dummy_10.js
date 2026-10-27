'use strict';
const path = require('path');
const mongoose = require(path.join(__dirname, '../node_modules/mongoose'));
require(path.join(__dirname, '../node_modules/dotenv')).config({ path: path.join(__dirname, '../.env') });

const Prenatal = require('../models/PrenatalPatient');
const Child = require('../models/Child');

const DUMMY_PRENATAL = [
  {
    firstName: 'Maria Elena',
    lastName: 'Santos-Reyes',
    middleInitial: 'D',
    familySerialNo: 'FSN-2026-00101',
    address: '142 Riverside St., Zone 1',
    purok: 'Purok 1 - Riverside',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'Active',
    highRisk: false,
    archived: false,
    dateOfRegistration: '08/01/26',
    lmp: '2026-07-15',
    edc: '2027-04-21',
    gravida: 2,
    para: 1,
    nutritionalAssessmentBMI: 'Normal 18.5-22.9',
    nextVisitDate: '2026-11-15',
    targetVisitLabel: 'Visit 2 (14–27 wks Anatomy)',
    scheduledVisitNotes: '2nd trimester routine checkup and anatomy assessment',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-08-01',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-08-01',
    cbcHgbHctResult: 'w/o anemia',
    cbcHgbHctDate: '2026-08-01',
    gestationalDiabetesResult: 'Negative',
    gestationalDiabetesDate: '2026-08-01',
    fimStatus: 'Check',
    visits: [
      {
        date: '2026-08-01',
        trimester: '1st',
        aogWeeks: 10,
        weightKg: 54.5,
        bp: '110/70',
        fundicHeightCm: 12,
        fetalHeartTone: 144,
        findings: 'Normal baseline 1st trimester consultation. FHT positive.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-09-05',
        trimester: '1st',
        aogWeeks: 15,
        weightKg: 56.0,
        bp: '110/75',
        fundicHeightCm: 15,
        fetalHeartTone: 148,
        findings: 'Uterus enlarging appropriately. Quickening felt.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-08-01', tabletsGiven: 30 },
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-09-05', tabletsGiven: 60 }
    ],
    calciumCarbonate: [
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-09-05', tabletsGiven: 60 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-08-01' },
      { doseLabel: 'Td2 / TT2', dateGiven: '2026-09-05' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Jocelyn Mae',
    lastName: 'Bautista',
    middleInitial: 'M',
    familySerialNo: 'FSN-2026-00102',
    address: '78 Centro Blvd., Zone 2',
    purok: 'Purok 2 - Centro',
    socioEconomicStatus: 'NHTS',
    ageCategory: '15-19 y/o',
    status: 'High-Risk',
    highRisk: true,
    highRiskNote: 'Teenage primigravida (18 y/o); needs nutritional support and close monitoring',
    archived: false,
    dateOfRegistration: '08/15/26',
    lmp: '2026-08-01',
    edc: '2027-05-08',
    gravida: 1,
    para: 0,
    nutritionalAssessmentBMI: 'Low <18.5',
    nextVisitDate: '2026-11-03',
    targetVisitLabel: 'Visit 2 (14–27 wks Anatomy)',
    scheduledVisitNotes: 'Weekly nutrition and BP monitoring for teenage pregnancy',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-08-15',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-08-15',
    cbcHgbHctResult: 'w/ anemia',
    cbcHgbHctDate: '2026-08-15',
    givenIron: 'Yes - 60 tabs IFA',
    visits: [
      {
        date: '2026-08-15',
        trimester: '1st',
        aogWeeks: 8,
        weightKg: 42.0,
        bp: '100/65',
        fundicHeightCm: 9,
        fetalHeartTone: 150,
        findings: 'Underweight mother. Prescribed dietary supplementation.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-08-15', tabletsGiven: 60 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-08-15' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Carmela Denise',
    lastName: 'Dizon-Cruz',
    middleInitial: 'S',
    familySerialNo: 'FSN-2026-00103',
    address: '210 Maligaya Way',
    purok: 'Purok 3 - Maligaya',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'Active',
    highRisk: false,
    archived: false,
    dateOfRegistration: '06/01/26',
    lmp: '2026-05-10',
    edc: '2027-02-14',
    gravida: 3,
    para: 2,
    nutritionalAssessmentBMI: 'Normal 18.5-22.9',
    nextVisitDate: '2026-11-10',
    targetVisitLabel: 'Visit 3 (28–36 wks Monitoring)',
    scheduledVisitNotes: '3rd trimester growth and fetal positioning assessment',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-06-01',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-06-01',
    cbcHgbHctResult: 'w/o anemia',
    cbcHgbHctDate: '2026-06-01',
    fimStatus: 'Check',
    visits: [
      {
        date: '2026-06-01',
        trimester: '1st',
        aogWeeks: 9,
        weightKg: 58.0,
        bp: '120/80',
        fundicHeightCm: 11,
        fetalHeartTone: 140,
        findings: 'G3P2, healthy pregnancy progress.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-08-10',
        trimester: '2nd',
        aogWeeks: 19,
        weightKg: 61.5,
        bp: '118/76',
        fundicHeightCm: 19,
        fetalHeartTone: 144,
        findings: 'Active fetal movement, cephalic presentation.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-10-14',
        trimester: '3rd',
        aogWeeks: 28,
        weightKg: 64.0,
        bp: '120/78',
        fundicHeightCm: 28,
        fetalHeartTone: 142,
        findings: 'Normal amniotic fluid index on ultrasound. All parameters good.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-06-01', tabletsGiven: 30 },
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-08-10', tabletsGiven: 60 },
      { visitLabel: '3rd Trimester Visit', dateGiven: '2026-10-14', tabletsGiven: 60 }
    ],
    calciumCarbonate: [
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-08-10', tabletsGiven: 60 },
      { visitLabel: '3rd Trimester Visit', dateGiven: '2026-10-14', tabletsGiven: 60 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-06-01' },
      { doseLabel: 'Td2 / TT2', dateGiven: '2026-07-02' },
      { doseLabel: 'Td3 / TT3', dateGiven: '2026-10-14' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Analyn Rose',
    lastName: 'Mercado',
    middleInitial: 'T',
    familySerialNo: 'FSN-2026-00104',
    address: '55 Pag-asa Drive',
    purok: 'Purok 4 - Pag-asa',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'High-Risk',
    highRisk: true,
    highRiskNote: 'AMA (Age 35), mild PIH / BP elevation',
    archived: false,
    dateOfRegistration: '07/10/26',
    lmp: '2026-06-20',
    edc: '2027-03-27',
    gravida: 4,
    para: 3,
    nutritionalAssessmentBMI: 'High ≥23.0',
    nextVisitDate: '2026-11-05',
    targetVisitLabel: 'Visit 2 (14–27 wks Anatomy)',
    scheduledVisitNotes: 'Blood pressure surveillance and urinalysis for protein',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-07-10',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-07-10',
    cbcHgbHctResult: 'w/o anemia',
    cbcHgbHctDate: '2026-07-10',
    visits: [
      {
        date: '2026-07-10',
        trimester: '1st',
        aogWeeks: 9,
        weightKg: 68.0,
        bp: '135/88',
        fundicHeightCm: 10,
        fetalHeartTone: 148,
        findings: 'BP mildly elevated. Recommended low salt diet and home BP monitoring.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-09-20',
        trimester: '2nd',
        aogWeeks: 19,
        weightKg: 70.0,
        bp: '130/85',
        fundicHeightCm: 19,
        fetalHeartTone: 145,
        findings: 'Urine negative for protein. BP improving.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-07-10', tabletsGiven: 30 },
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-09-20', tabletsGiven: 60 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-07-10' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Kristine Joy',
    lastName: 'Villanueva',
    middleInitial: 'B',
    familySerialNo: 'FSN-2026-00105',
    address: '33 San Isidro Rd.',
    purok: 'Purok 5 - San Isidro',
    socioEconomicStatus: 'NHTS',
    ageCategory: '20-49 y/o',
    status: 'Active',
    highRisk: false,
    archived: false,
    dateOfRegistration: '09/18/26',
    lmp: '2026-09-05',
    edc: '2027-06-12',
    gravida: 1,
    para: 0,
    nutritionalAssessmentBMI: 'Normal 18.5-22.9',
    nextVisitDate: '2026-11-20',
    targetVisitLabel: 'Visit 1 (<14 wks Baseline)',
    scheduledVisitNotes: 'Baseline laboratory workup and 1st trimester ultrasound',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-09-18',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-09-18',
    cbcHgbHctResult: 'w/o anemia',
    cbcHgbHctDate: '2026-09-18',
    visits: [
      {
        date: '2026-09-18',
        trimester: '1st',
        aogWeeks: 6,
        weightKg: 52.0,
        bp: '110/70',
        fundicHeightCm: 6,
        fetalHeartTone: 152,
        findings: 'Primigravida confirmed positive PT. Healthy gestation.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-09-18', tabletsGiven: 30 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-09-18' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Rosalie Mae',
    lastName: 'Flores-Lim',
    middleInitial: 'C',
    familySerialNo: 'FSN-2026-00106',
    address: '99 Ilang-Ilang Lane',
    purok: 'Purok 6 - Ilang-Ilang',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'Active',
    highRisk: false,
    archived: false,
    dateOfRegistration: '05/15/26',
    lmp: '2026-04-18',
    edc: '2027-01-23',
    gravida: 2,
    para: 1,
    nutritionalAssessmentBMI: 'Normal 18.5-22.9',
    nextVisitDate: '2026-11-04',
    targetVisitLabel: 'Visit 3 (28–36 wks Monitoring)',
    scheduledVisitNotes: 'Birth plan finalization and PhilHealth maternity benefit review',
    syphilisResult: 'Negative',
    syphilisScreeningDate: '2026-05-15',
    hepatitisBResult: 'Negative',
    hepatitisBScreeningDate: '2026-05-15',
    cbcHgbHctResult: 'w/o anemia',
    cbcHgbHctDate: '2026-05-15',
    fimStatus: 'Check',
    visits: [
      {
        date: '2026-05-15',
        trimester: '1st',
        aogWeeks: 8,
        weightKg: 55.0,
        bp: '115/75',
        fundicHeightCm: 10,
        fetalHeartTone: 145,
        findings: 'Normal visit 1.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-07-20',
        trimester: '2nd',
        aogWeeks: 18,
        weightKg: 58.5,
        bp: '115/70',
        fundicHeightCm: 18,
        fetalHeartTone: 142,
        findings: 'Anatomy scan completed. Cephalic presentation.',
        givenBy: 'Maria Clara, RM (Midwife)'
      },
      {
        date: '2026-10-02',
        trimester: '3rd',
        aogWeeks: 28,
        weightKg: 62.0,
        bp: '118/75',
        fundicHeightCm: 28,
        fetalHeartTone: 140,
        findings: '3rd trimester growth normal. No edema.',
        givenBy: 'Maria Clara, RM (Midwife)'
      }
    ],
    ironFolicAcid: [
      { visitLabel: '1st Trimester Visit', dateGiven: '2026-05-15', tabletsGiven: 30 },
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-07-20', tabletsGiven: 60 },
      { visitLabel: '3rd Trimester Visit', dateGiven: '2026-10-02', tabletsGiven: 60 }
    ],
    calciumCarbonate: [
      { visitLabel: '2nd Trimester Visit', dateGiven: '2026-07-20', tabletsGiven: 60 },
      { visitLabel: '3rd Trimester Visit', dateGiven: '2026-10-02', tabletsGiven: 60 }
    ],
    immunizations: [
      { doseLabel: 'Td1 / TT1', dateGiven: '2026-05-15' },
      { doseLabel: 'Td2 / TT2', dateGiven: '2026-06-16' },
      { doseLabel: 'Td3 / TT3', dateGiven: '2026-10-02' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Maricel',
    lastName: 'Ramos-Tan',
    middleInitial: 'P',
    familySerialNo: 'FSN-2026-00107',
    address: '12 Sampaguita St.',
    purok: 'Purok 7 - Sampaguita',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'Delivered',
    highRisk: false,
    archived: false,
    dateOfRegistration: '02/10/26',
    lmp: '2026-01-05',
    edc: '2026-10-12',
    gravida: 2,
    para: 2,
    delivery: {
      deliveryDate: '10/12/26',
      deliveryTime: '04:25',
      outcome: 'Full Term',
      sex: 'Male',
      deliveryType: 'Vaginal Delivery',
      birthWeight: 'Normal ≥2,500g'
    },
    visits: [
      { date: '2026-02-10', trimester: '1st', aogWeeks: 9, weightKg: 53.0, bp: '110/70', fundicHeightCm: 10, fetalHeartTone: 148, findings: 'Normal 1st trimester', givenBy: 'Maria Clara, RM' },
      { date: '2026-05-12', trimester: '2nd', aogWeeks: 22, weightKg: 57.5, bp: '115/75', fundicHeightCm: 22, fetalHeartTone: 144, findings: 'Normal 2nd trimester', givenBy: 'Maria Clara, RM' },
      { date: '2026-08-18', trimester: '3rd', aogWeeks: 36, weightKg: 61.0, bp: '120/80', fundicHeightCm: 35, fetalHeartTone: 140, findings: 'Term cephalic presentation', givenBy: 'Maria Clara, RM' }
    ],
    postpartumCheckups: [
      { label: 'Within 24 hours', date: '2026-10-12' },
      { label: 'Within 7 days', date: '2026-10-18' }
    ],
    vitaminADate: '2026-10-12',
    createdBy: 'midwife'
  },
  // 3 ARCHIVED PRENATAL RECORDS
  {
    firstName: 'Teresa Joy',
    lastName: 'Alcantara',
    middleInitial: 'V',
    familySerialNo: 'FSN-2025-00088',
    address: '40 Centro Compound',
    purok: 'Purok 2 - Centro',
    socioEconomicStatus: 'NHTS',
    ageCategory: '20-49 y/o',
    status: 'Delivered',
    highRisk: false,
    archived: true,
    dateOfRegistration: '04/10/25',
    lmp: '2025-03-10',
    edc: '2025-12-15',
    gravida: 1,
    para: 1,
    delivery: {
      deliveryDate: '12/15/25',
      deliveryTime: '20:10',
      outcome: 'Full Term',
      sex: 'Male',
      deliveryType: 'Vaginal Delivery',
      birthWeight: 'Normal ≥2,500g'
    },
    visits: [
      { date: '2025-04-10', trimester: '1st', aogWeeks: 8, weightKg: 50.0, bp: '110/70', fundicHeightCm: 9, fetalHeartTone: 146, findings: 'Initial baseline normal.', givenBy: 'Maria Clara, RM' },
      { date: '2025-07-15', trimester: '2nd', aogWeeks: 22, weightKg: 55.0, bp: '115/75', fundicHeightCm: 22, fetalHeartTone: 142, findings: 'Normal.', givenBy: 'Maria Clara, RM' },
      { date: '2025-10-20', trimester: '3rd', aogWeeks: 36, weightKg: 59.0, bp: '120/75', fundicHeightCm: 36, fetalHeartTone: 138, findings: 'Birth plan ready.', givenBy: 'Maria Clara, RM' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Bernadette',
    lastName: 'Gomez-Salazar',
    middleInitial: 'E',
    familySerialNo: 'FSN-2025-00092',
    address: '88 Pag-asa Ave.',
    purok: 'Purok 4 - Pag-asa',
    socioEconomicStatus: 'Non-NHTS',
    ageCategory: '20-49 y/o',
    status: 'Delivered',
    highRisk: false,
    archived: true,
    dateOfRegistration: '06/20/25',
    lmp: '2025-05-12',
    edc: '2026-02-16',
    gravida: 2,
    para: 2,
    delivery: {
      deliveryDate: '02/16/26',
      deliveryTime: '14:30',
      outcome: 'Full Term',
      sex: 'Female',
      deliveryType: 'Vaginal Delivery',
      birthWeight: 'Normal ≥2,500g'
    },
    visits: [
      { date: '2025-06-20', trimester: '1st', aogWeeks: 9, weightKg: 54.0, bp: '110/70', fundicHeightCm: 10, fetalHeartTone: 145, findings: 'Normal 1st trimester.', givenBy: 'Maria Clara, RM' },
      { date: '2025-09-18', trimester: '2nd', aogWeeks: 22, weightKg: 58.0, bp: '118/76', fundicHeightCm: 21, fetalHeartTone: 140, findings: 'Normal progress.', givenBy: 'Maria Clara, RM' }
    ],
    createdBy: 'midwife'
  },
  {
    firstName: 'Grace Kimberly',
    lastName: 'Dela Torre',
    middleInitial: 'L',
    familySerialNo: 'FSN-2025-00095',
    address: '202 Riverside Alley',
    purok: 'Purok 1 - Riverside',
    socioEconomicStatus: 'NHTS',
    ageCategory: '20-49 y/o',
    status: 'Delivered',
    highRisk: false,
    archived: true,
    dateOfRegistration: '07/15/25',
    lmp: '2025-06-01',
    edc: '2026-03-08',
    gravida: 1,
    para: 1,
    delivery: {
      deliveryDate: '03/08/26',
      deliveryTime: '09:45',
      outcome: 'Full Term',
      sex: 'Male',
      deliveryType: 'Caesarian Section',
      birthWeight: 'Normal ≥2,500g'
    },
    visits: [
      { date: '2025-07-15', trimester: '1st', aogWeeks: 10, weightKg: 51.0, bp: '110/70', fundicHeightCm: 11, fetalHeartTone: 148, findings: 'Healthy pregnancy.', givenBy: 'Maria Clara, RM' }
    ],
    createdBy: 'midwife'
  }
];

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB. Cleaning previous dummy batch...');

  const fsnList = DUMMY_PRENATAL.map(p => p.familySerialNo);
  await Prenatal.deleteMany({ familySerialNo: { $in: fsnList } });
  await Child.deleteMany({
    firstName: { $in: ['Gabriel', 'Sophia Nicole', 'Ethan', 'Chloe', 'Mateo', 'Liam Joshua', 'Hannah', 'Daniel', 'Samantha', 'Lucas'] }
  });

  const savedMothers = [];
  for (const pData of DUMMY_PRENATAL) {
    const mi = pData.middleInitial && pData.middleInitial !== 'N/A' ? ` ${pData.middleInitial}.` : '';
    pData.name = `${pData.firstName}${mi} ${pData.lastName}`.trim();
    const doc = await Prenatal.create(pData);
    savedMothers.push(doc);
    console.log(`+ Created Prenatal: ${doc.name} (Archived: ${doc.archived})`);
  }

  console.log('\nInserting 10 Complete Child Immunization Records...');

  const DUMMY_CHILDREN = [
    // 1. Newborn 6 weeks
    {
      firstName: 'Gabriel',
      middleName: 'Santos',
      lastName: 'Reyes',
      dob: '2026-09-10',
      sex: 'Male',
      motherName: savedMothers[0].name,
      motherId: savedMothers[0]._id,
      purok: 'Purok 1 - Riverside',
      address: '142 Riverside St., Zone 1',
      contact: '0917-555-0101',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-09-10', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-01', site: 'Right Deltoid' },
        { vaccineId: 'hepb', dose: 1, date: '2026-09-10', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-04', site: 'Anterolateral Thigh' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-10-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-12', site: 'Left Thigh' },
        { vaccineId: 'opv', dose: 1, date: '2026-10-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-08', site: 'Oral' },
        { vaccineId: 'pcv', dose: 1, date: '2026-10-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-03', site: 'Right Thigh' },
        { vaccineId: 'pentavalent', dose: 2, date: '2026-11-26', status: 'Scheduled', venue: 'Barangay Health Center', scheduledTime: 'Morning 8:30 AM' }
      ],
      createdBy: 'midwife'
    },
    // 2. Newborn 2 weeks
    {
      firstName: 'Sophia Nicole',
      middleName: 'Mae',
      lastName: 'Bautista',
      dob: '2026-10-15',
      sex: 'Female',
      motherName: savedMothers[1].name,
      motherId: savedMothers[1]._id,
      purok: 'Purok 2 - Centro',
      address: '78 Centro Blvd., Zone 2',
      contact: '0928-555-0102',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-10-15', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-03', site: 'Right Deltoid' },
        { vaccineId: 'hepb', dose: 1, date: '2026-10-15', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-06', site: 'Anterolateral Thigh' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-11-26', status: 'Scheduled', venue: 'Barangay Health Center', scheduledTime: 'Morning 9:00 AM' }
      ],
      createdBy: 'midwife'
    },
    // 3. Infant 4 months
    {
      firstName: 'Ethan',
      middleName: 'Dizon',
      lastName: 'Cruz',
      dob: '2026-06-15',
      sex: 'Male',
      motherName: savedMothers[2].name,
      motherId: savedMothers[2]._id,
      purok: 'Purok 3 - Maligaya',
      address: '210 Maligaya Way',
      contact: '0919-555-0103',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-06-15', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-01', site: 'Right Deltoid' },
        { vaccineId: 'hepb', dose: 1, date: '2026-06-15', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-02', site: 'Anterolateral Thigh' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-07-27', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-05', site: 'Left Thigh' },
        { vaccineId: 'pentavalent', dose: 2, date: '2026-08-24', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-09', site: 'Left Thigh' },
        { vaccineId: 'pentavalent', dose: 3, date: '2026-09-21', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-11', site: 'Left Thigh' },
        { vaccineId: 'opv', dose: 1, date: '2026-07-27', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-01', site: 'Oral' },
        { vaccineId: 'opv', dose: 2, date: '2026-08-24', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-03', site: 'Oral' },
        { vaccineId: 'opv', dose: 3, date: '2026-09-21', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-06', site: 'Oral' },
        { vaccineId: 'ipv', dose: 1, date: '2026-09-21', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'IPV-26A-02', site: 'Right Thigh' },
        { vaccineId: 'pcv', dose: 1, date: '2026-07-27', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-01', site: 'Right Thigh' },
        { vaccineId: 'pcv', dose: 2, date: '2026-08-24', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-04', site: 'Right Thigh' },
        { vaccineId: 'pcv', dose: 3, date: '2026-09-21', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-07', site: 'Right Thigh' },
        { vaccineId: 'mmr', dose: 1, date: '2027-03-15', status: 'Scheduled', venue: 'Barangay Health Center', scheduledTime: 'Morning 9:00 AM' }
      ],
      createdBy: 'midwife'
    },
    // 4. Infant 6 months
    {
      firstName: 'Chloe',
      middleName: 'Rose',
      lastName: 'Mercado',
      dob: '2026-04-10',
      sex: 'Female',
      motherName: savedMothers[3].name,
      motherId: savedMothers[3]._id,
      purok: 'Purok 4 - Pag-asa',
      address: '55 Pag-asa Drive',
      contact: '0922-555-0104',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-04-10', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-01', site: 'Right Deltoid' },
        { vaccineId: 'hepb', dose: 1, date: '2026-04-10', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-01', site: 'Anterolateral Thigh' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-05-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-02', site: 'Left Thigh' },
        { vaccineId: 'pentavalent', dose: 2, date: '2026-06-19', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-04', site: 'Left Thigh' },
        { vaccineId: 'opv', dose: 1, date: '2026-05-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-01', site: 'Oral' },
        { vaccineId: 'opv', dose: 2, date: '2026-06-19', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-02', site: 'Oral' },
        { vaccineId: 'pcv', dose: 1, date: '2026-05-22', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-01', site: 'Right Thigh' },
        { vaccineId: 'pcv', dose: 2, date: '2026-06-19', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-03', site: 'Right Thigh' }
      ],
      createdBy: 'midwife'
    },
    // 5. Newborn 2 weeks
    {
      firstName: 'Mateo',
      middleName: 'Ramos',
      lastName: 'Tan',
      dob: '2026-10-12',
      sex: 'Male',
      motherName: savedMothers[6].name,
      motherId: savedMothers[6]._id,
      purok: 'Purok 7 - Sampaguita',
      address: '12 Sampaguita St.',
      contact: '0917-555-0107',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-10-12', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-04', site: 'Right Deltoid' },
        { vaccineId: 'hepb', dose: 1, date: '2026-10-12', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-08', site: 'Anterolateral Thigh' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-11-23', status: 'Scheduled', venue: 'Barangay Health Center', scheduledTime: 'Morning 9:30 AM' }
      ],
      createdBy: 'midwife'
    },
    // 6. 1 Year Old Fully Immunized Child (FIC)
    {
      firstName: 'Liam Joshua',
      middleName: 'Flores',
      lastName: 'Lim',
      dob: '2025-10-20',
      sex: 'Male',
      motherName: savedMothers[5].name,
      motherId: savedMothers[5]._id,
      purok: 'Purok 6 - Ilang-Ilang',
      address: '99 Ilang-Ilang Lane',
      contact: '0918-555-0106',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2025-10-20', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-25A-09' },
        { vaccineId: 'hepb', dose: 1, date: '2025-10-20', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-25B-11' },
        { vaccineId: 'pentavalent', dose: 1, date: '2025-12-01', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-25C-01' },
        { vaccineId: 'pentavalent', dose: 2, date: '2025-12-29', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-25C-04' },
        { vaccineId: 'pentavalent', dose: 3, date: '2026-01-26', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-01' },
        { vaccineId: 'opv', dose: 1, date: '2025-12-01', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-25D-01' },
        { vaccineId: 'opv', dose: 2, date: '2025-12-29', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-25D-03' },
        { vaccineId: 'opv', dose: 3, date: '2026-01-26', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-01' },
        { vaccineId: 'ipv', dose: 1, date: '2026-01-26', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'IPV-26A-01' },
        { vaccineId: 'ipv', dose: 2, date: '2026-07-20', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'IPV-26A-03' },
        { vaccineId: 'pcv', dose: 1, date: '2025-12-01', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-25E-01' },
        { vaccineId: 'pcv', dose: 2, date: '2025-12-29', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-25E-03' },
        { vaccineId: 'pcv', dose: 3, date: '2026-01-26', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-01' },
        { vaccineId: 'mmr', dose: 1, date: '2026-07-20', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'MMR-26A-02' },
        { vaccineId: 'mmr', dose: 2, date: '2026-10-20', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'MMR-26A-05' }
      ],
      createdBy: 'midwife'
    },
    // 7. Child with Overdue dose
    {
      firstName: 'Hannah',
      middleName: 'Joy',
      lastName: 'Villanueva',
      dob: '2026-05-01',
      sex: 'Female',
      motherName: savedMothers[4].name,
      motherId: savedMothers[4]._id,
      purok: 'Purok 5 - San Isidro',
      address: '33 San Isidro Rd.',
      contact: '0920-555-0105',
      archived: false,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2026-05-01', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'BCG-26A-02' },
        { vaccineId: 'hepb', dose: 1, date: '2026-05-01', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'HEP-26B-03' },
        { vaccineId: 'pentavalent', dose: 1, date: '2026-06-12', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PNT-26C-03' },
        { vaccineId: 'opv', dose: 1, date: '2026-06-12', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'OPV-26D-02' },
        { vaccineId: 'pcv', dose: 1, date: '2026-06-12', status: 'Given', givenBy: 'Maria Clara, RM', lotNumber: 'PCV-26E-02' }
      ],
      createdBy: 'midwife'
    },
    // 8. ARCHIVED CHILD 1
    {
      firstName: 'Daniel',
      middleName: 'Joy',
      lastName: 'Alcantara',
      dob: '2024-12-15',
      sex: 'Male',
      motherName: savedMothers[7].name,
      motherId: savedMothers[7]._id,
      purok: 'Purok 2 - Centro',
      address: '40 Centro Compound',
      contact: '0929-555-0188',
      archived: true,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2024-12-15', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'hepb', dose: 1, date: '2024-12-15', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 1, date: '2025-01-26', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 2, date: '2025-02-23', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 3, date: '2025-03-23', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 1, date: '2025-01-26', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 2, date: '2025-02-23', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 3, date: '2025-03-23', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'mmr', dose: 1, date: '2025-09-15', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'mmr', dose: 2, date: '2025-12-15', status: 'Given', givenBy: 'Maria Clara, RM' }
      ],
      createdBy: 'midwife'
    },
    // 9. ARCHIVED CHILD 2
    {
      firstName: 'Samantha',
      middleName: 'Gomez',
      lastName: 'Salazar',
      dob: '2025-02-16',
      sex: 'Female',
      motherName: savedMothers[8].name,
      motherId: savedMothers[8]._id,
      purok: 'Purok 4 - Pag-asa',
      address: '88 Pag-asa Ave.',
      contact: '0930-555-0192',
      archived: true,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2025-02-16', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'hepb', dose: 1, date: '2025-02-16', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 1, date: '2025-03-30', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 2, date: '2025-04-27', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 3, date: '2025-05-25', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 1, date: '2025-03-30', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 2, date: '2025-04-27', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'opv', dose: 3, date: '2025-05-25', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'mmr', dose: 1, date: '2025-11-16', status: 'Given', givenBy: 'Maria Clara, RM' }
      ],
      createdBy: 'midwife'
    },
    // 10. ARCHIVED CHILD 3
    {
      firstName: 'Lucas',
      middleName: 'Kimberly',
      lastName: 'Dela Torre',
      dob: '2025-03-08',
      sex: 'Male',
      motherName: savedMothers[9].name,
      motherId: savedMothers[9]._id,
      purok: 'Purok 1 - Riverside',
      address: '202 Riverside Alley',
      contact: '0931-555-0195',
      archived: true,
      vaccines: [
        { vaccineId: 'bcg', dose: 1, date: '2025-03-08', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'hepb', dose: 1, date: '2025-03-08', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 1, date: '2025-04-19', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 2, date: '2025-05-17', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'pentavalent', dose: 3, date: '2025-06-14', status: 'Given', givenBy: 'Maria Clara, RM' },
        { vaccineId: 'mmr', dose: 1, date: '2025-12-08', status: 'Given', givenBy: 'Maria Clara, RM' }
      ],
      createdBy: 'midwife'
    }
  ];

  for (const cData of DUMMY_CHILDREN) {
    cData.name = `${cData.firstName} ${cData.middleName || ''} ${cData.lastName}`.replace(/\s+/g, ' ').trim();
    const doc = await Child.create(cData);
    console.log(`+ Created Child: ${doc.name} (Archived: ${doc.archived}, Vaccines: ${doc.vaccines.length})`);
  }

  console.log('\n✅ Successfully inserted 10 Complete Prenatal Records and 10 Complete Child Records into MongoDB Atlas!');
  await mongoose.disconnect();
}

seed().catch(err => {
  console.error('Seed Error:', err);
  process.exit(1);
});
