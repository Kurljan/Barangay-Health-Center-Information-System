const fs = require('fs');
let code = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

// Helper to inject debounce
function fixOnInput(stateVar, fnCall) {
  const original = \oninput="\=this.value;\"\;
  const fixed = \oninput="\=this.value; clearTimeout(window._sTmr); window._sTmr=setTimeout(()=>\, 300);"\;
  code = code.replace(original, fixed);
}

fixOnInput('State.audit.search', "Pages._auditPage(document.getElementById('main-content'),Auth.getSession(),1)");
fixOnInput('State.prenatal.search', "Pages._prenatalList(document.getElementById('main-content'),Auth.getSession(),'\',1)");
fixOnInput('State.children.search', "Pages._immList(document.getElementById('main-content'),Auth.getSession(),'\',1)");
fixOnInput('State.children.search', "Pages._bhwChildrenList(document.getElementById('main-content'),null,1)");
fixOnInput('State.prenatal.search', "Pages._bhwPrenatalList(document.getElementById('main-content'),null,1)");

// Helper to inject the refresh logic
const fns = ['_auditPage', '_prenatalList', '_immList', '_bhwChildrenList', '_bhwPrenatalList'];
for (const fn of fns) {
  const idx = code.indexOf(\sync \(\);
  if (idx === -1) continue;
  
  // Find the loading div replacement
  const loadIdx = code.indexOf('el.innerHTML = <div class="page-header">', idx);
  const endLoadIdx = code.indexOf('if (window.lucide) lucide.createIcons();', loadIdx);
  if (loadIdx === -1 || endLoadIdx === -1) continue;
  
  const endLoadStr = 'if (window.lucide) lucide.createIcons();\\n';
  const realEndLoadIdx = endLoadIdx + 40;
  
  const origLoadBlock = code.substring(loadIdx, realEndLoadIdx);
  const newLoadBlock = \    const isRefresh = !!el.querySelector('.search-input');
    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.classList.contains('search-input');
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    if (!isRefresh) {
      \ + origLoadBlock.trim() + \
    }\\n\;
    
  code = code.replace(origLoadBlock, newLoadBlock);

  // Now find the end of the function where it sets window._...Pg and calls lucide
  // This usually looks like: window._... = p => Pages...; if (window.lucide) lucide.createIcons(); },
  const renderEndIdx = code.indexOf('if (window.lucide) lucide.createIcons();', realEndLoadIdx);
  if (renderEndIdx !== -1) {
    const afterRenderBlock = \if (window.lucide) lucide.createIcons();

    if (wasSearchFocused) {
      const newSearch = el.querySelector('.search-input');
      if (newSearch) {
        newSearch.focus();
        try { newSearch.setSelectionRange(selStart, selEnd); } catch(e){}
      }
    }\;
    
    // We only replace the *first* occurrence of this after the render
    code = code.substring(0, renderEndIdx) + code.substring(renderEndIdx).replace('if (window.lucide) lucide.createIcons();', afterRenderBlock);
  }
}

fs.writeFileSync('c:/Combined/public/app.js', code, 'utf8');
console.log('Patched correctly!');
