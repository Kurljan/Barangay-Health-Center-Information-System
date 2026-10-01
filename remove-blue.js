const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'style.css');
let css = fs.readFileSync(file, 'utf8');

// Replace all blue variants with slate/dark gray variants
css = css.replace(/#3a82f7/gi, '#1e293b');
css = css.replace(/#2d68c9/gi, '#0f172a');
css = css.replace(/#5b9bf8/gi, '#334155');
css = css.replace(/rgba\(58,\s*130,\s*247/gi, 'rgba(30, 41, 59');
css = css.replace(/#3b82f6/gi, '#1e293b');
css = css.replace(/rgba\(59,\s*130,\s*246/gi, 'rgba(30, 41, 59');

fs.writeFileSync(file, css);
console.log('Successfully replaced all blue themes with slate/gray in style.css');
