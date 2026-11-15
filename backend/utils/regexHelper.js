'use strict';

/**
 * Escapes special regex characters in user search input to prevent
 * Catastrophic Backtracking and Regular Expression Denial of Service (ReDoS).
 */
function escapeRegex(str) {
  if (!str || typeof str !== 'string') return '';
  return str.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

module.exports = {
  escapeRegex,
};

