'use strict';
const mongoose = require('mongoose');

// ── Sub-schemas ──────────────────────────────────────────────────

// Prenatal check-up visit (used in Section 3)
const visitSchema = new mongoose.Schema({
  date:                { type: String, required: true },   // ISO date string
  trimester:           { type: String, default: '1st' },
  aog:                 { type: Number },                    // Age of Gestation (weeks)
  aogWeeks:            { type: Number },                    // alias compatibility
  bp:                  { type: String },                    // Blood pressure e.g. "120/80"
  weight:              { type: Number },                    // kg
  weightKg:            { type: Number },                    // alias compatibility
  fundalHeight:        { type: Number },                    // cm
  fundicHeightCm:      { type: Number },                    // alias compatibility
  fhr:                 { type: Number },                    // Fetal heart rate (bpm)
  fetalHeartTone:      { type: Number },                    // alias compatibility
  presentation:        { type: String, default: 'Cephalic' }, // Cephalic, Breech, Transverse, etc.
  givenBy:             { type: String, default: '' },       // Attending Midwife / Provider
  dangerSigns:         { type: String, default: 'None' },   // None, Mild edema, Severe PIH, Bleeding, etc.
  remarks:             { type: String, default: '' },
  findings:            { type: String, default: '' },       // Clinical notes
  ironFolicTablets:    { type: Number, default: 0 },
  calciumTablets:      { type: Number, default: 0 },
  iodineGiven:         { type: Boolean, default: false },
  dewormingGiven:      { type: Boolean, default: false },
  tetanusDose:         { type: String, default: '' },       // e.g. "Td1/TT1"
  nextVisitDate:       { type: String, default: '' },
  targetVisitLabel:    { type: String, default: '' },
  scheduledVisitNotes: { type: String, default: '' },
}, { _id: true, timestamps: true, strict: false });

// Iron sulfate w/ Folic Acid supplementation record
const ironFolicSchema = new mongoose.Schema({
  visitLabel:    { type: String },  // e.g. "1st", "2nd", "3rd", "4th"
  date:          { type: String },
  tabletsGiven:  { type: Number, default: 0 },
}, { _id: false });

// Calcium Carbonate supplementation record
const calciumSchema = new mongoose.Schema({
  visitLabel:    { type: String },  // e.g. "2nd", "3rd", "4th"
  date:          { type: String },
  tabletsGiven:  { type: Number, default: 0 },
}, { _id: false });

// Immunization (Td/TT) record
const immunizationSchema = new mongoose.Schema({
  doseLabel:     { type: String },  // e.g. "Td1/TT1", "Td2/TT2", etc.
  dateGiven:     { type: String },
}, { _id: false });

// Laboratory screening result
const labScreeningSchema = new mongoose.Schema({
  testName:      { type: String },
  dateScreened:  { type: String },
  result:        { type: String },
}, { _id: false });

// Delivery record (Section 6)
const deliverySchema = new mongoose.Schema({
  dateTerminated:  { type: String },                          // mm/dd/yy
  outcome:         { type: String, enum: ['Full Term', 'Pre-term', 'Fetal Death', 'Miscarriage', 'Abortion/Miscarriage', ''] },
  sex:             { type: String, enum: ['Male', 'Female', ''] },
  deliveryType:    { type: String, enum: ['Caesarian Section', 'Vaginal Delivery', ''] },
  birthWeight:     { type: String, enum: ['Low <2,500g', 'Normal ≥2,500g', 'Unknown', ''] },
  deliveryDate:    { type: String },                          // mm/dd/yy
  deliveryTime:    { type: String },                          // HH:mm
}, { _id: false });

// Postpartum iron w/ Folic Acid record
const postpartumIronSchema = new mongoose.Schema({
  monthLabel:    { type: String },  // "1st", "2nd", "3rd"
  date:          { type: String },
  tabletsGiven:  { type: Number, default: 0 },
}, { _id: false });

// Postpartum check-up record
const postpartumCheckupSchema = new mongoose.Schema({
  label:         { type: String },  // "Within 24 hours", "Within 7 days"
  date:          { type: String },
}, { _id: false });


// ── Main Schema ──────────────────────────────────────────────────

const prenatalSchema = new mongoose.Schema({

  // ── Section 1: Client Information & Registration ──
  dateOfRegistration: { type: String },                        // mm/dd/yy
  familySerialNo:     { type: String, default: '' },
  firstName:          { type: String, required: true, trim: true },
  middleInitial:      { type: String, default: 'N/A', trim: true },  // "N/A" if none
  lastName:           { type: String, required: true, trim: true },
  address:            { type: String, default: '' },
  purok:              { type: String, default: '' },
  purokId:            { type: mongoose.Schema.Types.ObjectId, ref: 'Purok', default: null },
  socioEconomicStatus:{ type: String, enum: ['NHTS', 'Non-NHTS', ''], default: '' },
  ageCategory:        { type: String, enum: ['10-14 y/o', '15-19 y/o', '20-49 y/o', '50+ y/o', ''], default: '' },

  // ── Section 2: Obstetric History ──
  lmp:                { type: String },                        // Last Menstrual Period (ISO date)
  edc:                { type: String },                        // Estimated Date of Confinement (auto-calc)
  gravida:            { type: Number, default: 1 },
  para:               { type: Number, default: 0 },

  // ── Section 3: Prenatal Care & Supplementation ──
  visits:                  [visitSchema],
  nutritionalAssessmentBMI:{ type: String, enum: ['Low <18.5', 'Normal 18.5-22.9', 'High ≥23.0', ''], default: '' },
  ironFolicAcid:           [ironFolicSchema],          // 1st–4th visit records
  calciumCarbonate:        [calciumSchema],             // 2nd–4th visit records
  iodineCapsuleDate:       { type: String, default: '' },  // Date 2 capsules given (1st visit)
  dewormingTabletDate:     { type: String, default: '' },  // Date given (2nd or 3rd trimester)

  // ── Section 4: Immunization & Infectious Disease Surveillance ──
  immunizations:           [immunizationSchema],       // Td1/TT1 through Td5/TT5
  fimStatus:               { type: String, enum: ['Check', 'Cross', ''], default: '' },
  syphilisScreeningDate:   { type: String, default: '' },
  syphilisResult:          { type: String, enum: ['Positive', 'Negative', ''], default: '' },
  hepatitisBScreeningDate: { type: String, default: '' },
  hepatitisBResult:        { type: String, enum: ['Positive', 'Negative', ''], default: '' },
  hivScreeningDate:        { type: String, default: '' },

  // ── Section 5: Laboratory Screening ──
  gestationalDiabetesDate:   { type: String, default: '' },
  gestationalDiabetesResult: { type: String, enum: ['Positive', 'Negative', ''], default: '' },
  cbcHgbHctDate:             { type: String, default: '' },
  cbcHgbHctResult:           { type: String, enum: ['w/ anemia', 'w/o anemia', ''], default: '' },
  givenIron:                 { type: String, default: '' },  // Yes/No or Quantity

  // ── Section 6: Delivery & Pregnancy Outcome ──
  delivery:                  { type: deliverySchema, default: null },

  // ── Section 7: Postpartum Care ──
  postpartumCheckups:        [postpartumCheckupSchema],
  postpartumIronFolicAcid:   [postpartumIronSchema],   // 1st–3rd month
  vitaminADate:              { type: String, default: '' },
  remarks:                   { type: String, default: '' },

  name:               { type: String, trim: true },

  // ── System fields ──
  status:       { type: String, default: 'Active', enum: ['Active', 'Delivered', 'High-Risk', 'Archived'] },
  highRisk:     { type: Boolean, default: false },
  highRiskNote: { type: String, default: '' },
  createdBy:    { type: String, default: '' },
  createdById:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  archived:            { type: Boolean, default: false },
  nextVisitDate:       { type: String, default: '' },
  scheduledVisitNotes: { type: String, default: '' },
  targetVisitLabel:    { type: String, default: '' },
}, { timestamps: true });

// Pre-validate hook to ensure name field is always synchronized
prenatalSchema.pre('validate', function(next) {
  const rawMi = (this.middleInitial || '').trim();
  if (/[0-9]/.test(this.firstName || '') || (rawMi !== 'N/A' && /[0-9]/.test(rawMi)) || /[0-9]/.test(this.lastName || '')) {
    return next(new Error('First Name, Middle Name, and Last Name cannot contain numbers.'));
  }
  const mi = rawMi && rawMi !== 'N/A'
    ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`)
    : '';
  this.name = `${this.firstName || ''}${mi} ${this.lastName || ''}`.trim();
  if (this.age != null && this.age !== '' && (Number(this.age) < 10 || Number(this.age) > 60)) {
    return next(new Error('Maternal age must be between 10 and 60 years.'));
  }
  if (this.para != null && this.gravida != null && Number(this.para) > Number(this.gravida)) {
    return next(new Error('Para (viable births) cannot exceed Gravida (total pregnancies).'));
  }
  next();
});

// Virtual for full name display
prenatalSchema.virtual('fullName').get(function() {
  const rawMi = (this.middleInitial || '').trim();
  const mi = rawMi && rawMi !== 'N/A'
    ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`)
    : '';
  return `${this.firstName || ''}${mi} ${this.lastName || ''}`.trim();
});

// Include virtuals in JSON and Object output
prenatalSchema.set('toJSON', { virtuals: true });
prenatalSchema.set('toObject', { virtuals: true });

prenatalSchema.index({ archived: 1, createdAt: -1 });
prenatalSchema.index({ status: 1 });
prenatalSchema.index({ name: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalPatient', prenatalSchema);
