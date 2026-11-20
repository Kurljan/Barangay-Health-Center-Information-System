'use strict';
/**
 * Standalone, Idempotent 3NF Migration Script Entrypoint (scripts/migrate3NF.js).
 * --dry-run is enabled by default and creates an automatic pre-migration backup when run with --apply.
 */
const { run } = require('../backend/scripts/normalizeLocalData');

run().catch((err) => {
  console.error('3NF Migration error:', err.message);
  process.exit(1);
});
