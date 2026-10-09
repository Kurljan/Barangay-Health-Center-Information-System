const fs = require('fs');
let content = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

const regex = /,\r?\n\s+archivesPage\(el, session, routeKey\) \{[\s\S]*?\}\r?\n    \}\);\r?\n  \}/;
content = content.replace(regex, '');

fs.writeFileSync('c:/Combined/public/app.js', content, 'utf8');
console.log('Cleaned.');
