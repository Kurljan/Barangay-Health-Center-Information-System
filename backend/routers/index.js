'use strict';
const express = require('express');

const authRouter = require('./authRouter');
const usersRouter = require('./usersRouter');
const prenatalRouter = require('./prenatalRouter');
const childrenRouter = require('./childrenRouter');
const vaccinesRouter = require('./vaccinesRouter');
const reportsRouter = require('./reportsRouter');
const settingsRouter = require('./settingsRouter');
const auditRouter = require('./auditRouter');
const concurrencyRouter = require('./concurrencyRouter');

const router = express.Router();

router.use('/auth', authRouter);
router.use('/users', usersRouter);
router.use('/prenatal', prenatalRouter);
router.use('/children', childrenRouter);
router.use('/vaccines', vaccinesRouter);
router.use('/reports', reportsRouter);
router.use('/settings', settingsRouter);
router.use('/audit', auditRouter);
router.use('/concurrency', concurrencyRouter);

module.exports = {
  apiRouter: router,
  authRouter,
  usersRouter,
  prenatalRouter,
  childrenRouter,
  vaccinesRouter,
  reportsRouter,
  settingsRouter,
  auditRouter,
};
