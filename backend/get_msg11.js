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
      socket.write('a2 SELECT "[Gmail]/Sent Mail"\r\n');
    } else if (step === 2 && s.includes('a2 OK')) {
      step = 3;
      socket.write('a3 FETCH 11 RFC822\r\n');
    } else if (step === 3 && s.includes('a3 OK')) {
      console.log('--- FULL MESSAGE 11 ---');
      console.log(s);
      socket.write('a4 LOGOUT\r\n');
      process.exit(0);
    }
  });
});
