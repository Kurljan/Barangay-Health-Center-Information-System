const fs = require('fs');
let content = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

// Function to move focus capture after try-catch API get
function moveFocusCapture(content, pageFnName) {
  const re = new RegExp(pageFnName + '\\s*\\(.*?\\)\\s*{[\\s\\S]*?el\\.innerHTML\\s*=\\s*\\', 'g');
  const matches = [...content.matchAll(re)];
  if(matches.length === 0) return content;
  
  for (let match of matches.reverse()) {
    const block = match[0];
    
    // Extract the capture block
    const captureRegex = /\\s*const activeEl = document\\.activeElement;\\s*const wasSearchFocused = activeEl && activeEl\\.classList\\.contains\\('search-input'\\);\\s*const selStart = wasSearchFocused \\? activeEl\\.selectionStart : null;\\s*const selEnd = wasSearchFocused \\? activeEl\\.selectionEnd : null;/;
    
    const capMatch = block.match(captureRegex);
    if (!capMatch) continue;
    
    const captureStr = capMatch[0];
    
    // Remove the capture block from its original position
    let newBlock = block.replace(captureStr, '');
    
    // Now insert it right before el.innerHTML = 
    newBlock = newBlock.replace(/el\\.innerHTML\\s*=\\s*\\/, captureStr + '\n\n    el.innerHTML = ');
    
    content = content.substring(0, match.index) + newBlock + content.substring(match.index + block.length);
  }
  return content;
}

content = moveFocusCapture(content, 'async _usersPage');
content = moveFocusCapture(content, 'async adminAudit');
content = moveFocusCapture(content, 'async prenatalPage');
content = moveFocusCapture(content, 'async immunizationPage');

fs.writeFileSync('c:/Combined/public/app.js', content, 'utf8');
console.log('Fixed focus across all pages.');
