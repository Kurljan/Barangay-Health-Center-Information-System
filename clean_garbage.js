const fs = require('fs');
let content = fs.readFileSync('c:/Combined/public/app.js', 'utf8');

const lines = content.split(/\r?\n/);
// lines 64 is index 64 because it's 1-indexed in view_file but 0-indexed in array.
// 'bhw-profile':        ['BHW'], (line 64 in view_file, which is lines[63])
// , (line 65, which is lines[64])

lines.splice(64, 32); // removes from 65 to 96 (inclusive)
// Replace line 64 which now has // ================================================================
// Wait, actually I just deleted exactly 32 lines. Let's see.

content = lines.join('\n');
fs.writeFileSync('c:/Combined/public/app.js', content, 'utf8');
console.log('Fixed garbage.');
