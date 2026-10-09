const fs = require('fs');
let content = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

const regex = /};\r?\n\r?\n\/\/\s+={10,}/;
const match = content.match(regex);
if (!match) {
  console.log("Could not find end of Pages");
  process.exit(1);
}

const pagesEndIdx = match.index;

const newMethods = `
  archivesPage(el, session, routeKey) {
    el.innerHTML = \`<div class="page-header"><h1>Data Archives</h1><p>Manage archived children and prenatal records.</p></div>
    <div class="page-content">
      <div class="tab-menu" style="margin-bottom:20px;">
        <button class="tab-btn active" onclick="this.parentElement.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');Pages._archivesList(document.getElementById('archives-content'), Auth.getSession(), '\${routeKey}', 'children')">Children</button>
        <button class="tab-btn" onclick="this.parentElement.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');Pages._archivesList(document.getElementById('archives-content'), Auth.getSession(), '\${routeKey}', 'prenatal')">Prenatal</button>
      </div>
      <div id="archives-content"><div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading...</div></div>
    </div>\`;
    if (window.lucide) lucide.createIcons();
    this._archivesList(document.getElementById('archives-content'), session, routeKey, 'children');
  },

  async _archivesList(el, session, routeKey, type) {
    el.innerHTML = \`<div style="text-align:center;padding:40px;"><i data-lucide="loader"></i> Loading...</div>\`;
    try {
      if (type === 'children') {
        const data = await API.get('/children?limit=1000&archived=true');
        const items = data.records || [];
        el.innerHTML = \`<div class="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>DOB</th><th>Mother</th><th>Archived On</th><th>Actions</th></tr></thead>
            <tbody>
              \${items.length === 0 ? '<tr><td colspan="5" style="text-align:center;padding:20px;">No archived children.</td></tr>' : ''}
              \${items.map(c => \`<tr>
                <td><strong>\${esc(c.name)}</strong></td>
                <td>\${fmtDate(c.dob)}</td>
                <td>\${esc(c.motherName)}</td>
                <td>\${fmtDate(c.updatedAt)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="Pages.restoreChild('\${c._id}', '\${routeKey}', 'children')">Restore</button>
                  <button class="btn btn-danger btn-sm" onclick="Pages.deleteChild('\${c._id}', '\${routeKey}', 'children')">Delete Perm</button>
                </td>
              </tr>\`).join('')}
            </tbody>
          </table>
        </div>\`;
      } else {
        const data = await API.get('/prenatal?limit=1000&archived=true');
        const items = data.records || [];
        el.innerHTML = \`<div class="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>Age</th><th>EDD</th><th>Archived On</th><th>Actions</th></tr></thead>
            <tbody>
              \${items.length === 0 ? '<tr><td colspan="5" style="text-align:center;padding:20px;">No archived prenatal patients.</td></tr>' : ''}
              \${items.map(p => \`<tr>
                <td><strong>\${esc(p.name)}</strong></td>
                <td>\${p.age}</td>
                <td>\${fmtDate(p.edd)}</td>
                <td>\${fmtDate(p.updatedAt)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="Pages.restorePrenatal('\${p._id}', '\${routeKey}', 'prenatal')">Restore</button>
                  <button class="btn btn-danger btn-sm" onclick="Pages.deletePrenatal('\${p._id}', '\${routeKey}', 'prenatal')">Delete Perm</button>
                </td>
              </tr>\`).join('')}
            </tbody>
          </table>
        </div>\`;
      }
    } catch (err) {
      el.innerHTML = \`<div class="alert alert-danger">Error: \${esc(err.message)}</div>\`;
    }
  },

  restoreChild(id, routeKey, type) {
    UI.confirm('Restore Child', 'Restore this record to the active list?', async () => {
      try {
        await API.put('/children/' + id, { archived: false });
        UI.toast('Child restored.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  deleteChild(id, routeKey, type) {
    UI.confirm('Delete Permanently', 'Permanently delete this child record? This cannot be undone.', async () => {
      try {
        await API.req('/children/' + id, 'DELETE');
        UI.toast('Child permanently deleted.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  restorePrenatal(id, routeKey, type) {
    UI.confirm('Restore Patient', 'Restore this patient to the active list?', async () => {
      try {
        await API.put('/prenatal/' + id, { archived: false, status: 'Active' });
        UI.toast('Patient restored.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  },

  deletePrenatal(id, routeKey, type) {
    UI.confirm('Delete Permanently', 'Permanently delete this patient record? This cannot be undone.', async () => {
      try {
        await API.req('/prenatal/' + id, 'DELETE');
        UI.toast('Patient permanently deleted.');
        this._archivesList(document.getElementById('archives-content'), Auth.getSession(), routeKey, type);
      } catch (err) { UI.toast(err.message, 'error'); }
    });
  }
`;

content = content.substring(0, pagesEndIdx) + ',\n' + newMethods + content.substring(pagesEndIdx);
fs.writeFileSync('c:/Combined/public/app.js', content, 'utf8');
console.log("Success");
