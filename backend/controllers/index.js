'use strict';

const authController = require('./authController');
const usersController = require('./usersController');
const prenatalController = require('./prenatalController');
const childrenController = require('./childrenController');
const vaccinesController = require('./vaccinesController');
const reportsController = require('./reportsController');
const settingsController = require('./settingsController');
const auditController = require('./auditController');

module.exports = {
  authController,
  usersController,
  prenatalController,
  childrenController,
  vaccinesController,
  reportsController,
  settingsController,
  auditController,
};
