'use strict';
require('dotenv').config();
const tls = require('tls');

const socket = tls.connect(993, 'imap.gmail.com', { rejectUnauthorized: false }, () => {
  let step = 0;
  socket.on('data', (d) => {
    const s = d.toString();
    if (step === 0 && s.includes('* OK')) {
      step = 1;
      socket.write(`a1 LOGIN ${process.env.EMAIL_USER} ${process.env.EMAIL_PASS}\r\n`);
    } else if (step === 1 && s.includes('a1 OK')) {
      step = 2;
      socket.write('a2 SELECT INBOX\r\n');
    } else if (step === 2 && s.includes('a2 OK')) {
      step = 3;
      socket.write('a3 SEARCH ALL\r\n');
    } else if (step === 3 && s.includes('a3 OK')) {
      const match = s.match(/\* SEARCH ([\d\s]+)/);
      if (match && match[1].trim()) {
        const ids = match[1].trim().split(/\s+/);
        const lastFew = ids.slice(-5).join(',');
        step = 4;
        socket.write(`a4 FETCH ${lastFew} BODY[HEADER.FIELDS (DATE FROM TO SUBJECT)]\r\n`);
      } else {
        console.log('INBOX is empty, no bounce messages!');
        socket.write('a4 LOGOUT\r\n');
        process.exit(0);
      }
    } else if (step === 4 && s.includes('a4 OK')) {
      console.log('--- RECENT INBOX MESSAGES ---');
      console.log(s);
      socket.write('a5 LOGOUT\r\n');
      setTimeout(() => process.exit(0), 1000);
    }
  });
});
