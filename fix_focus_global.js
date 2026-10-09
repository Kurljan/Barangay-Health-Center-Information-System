const fs = require('fs');
let content = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

// Function to move focus capture after try-catch API get
function moveFocusCapture(content, pageFnName) {
  // Find where the function starts
  const fnIdx = content.indexOf(pageFnName + '(');
  if (fnIdx === -1) return content;
  
  // Find where the capture block is
  const captureBlock = "    const activeEl = document.activeElement;\r\n    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');\r\n    const selStart = wasSearchFocused ? activeEl.selectionStart : null;\r\n    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;";
  
  // Find the capture block relative to the function start
  const captureIdx = content.indexOf(captureBlock, fnIdx);
  if (captureIdx === -1 || captureIdx > fnIdx + 2000) return content;
  
  // Find el.innerHTML =  AFTER the capture block
  const innerHtmlIdx = content.indexOf("el.innerHTML = \r\n      <div class=\"page-header\">", captureIdx);
  if (innerHtmlIdx === -1) return content;
  
  // Remove the capture block from its original position
  content = content.substring(0, captureIdx) + content.substring(captureIdx + captureBlock.length + 2); // +2 for \r\n
  
  // Need to find innerHtmlIdx again since we mutated string length
  const newInnerHtmlIdx = content.indexOf("el.innerHTML = \r\n      <div class=\"page-header\">", fnIdx);
  
  // Insert the capture block right before innerHtmlIdx
  content = content.substring(0, newInnerHtmlIdx) + captureBlock + "\r\n\r\n    " + content.substring(newInnerHtmlIdx);
  
  return content;
}

// We already fixed _usersPage manually. Let's fix the other 3 pages.
content = moveFocusCapture(content, 'async adminAudit');
content = moveFocusCapture(content, 'async _prenatalList');
content = moveFocusCapture(content, 'async _immunizationList');

fs.writeFileSync('c:/Combined/public/app.js', content, 'utf8');
console.log('Fixed focus globally.');
