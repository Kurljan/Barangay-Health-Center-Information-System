const http = require('http');

const options = {
  hostname: '127.0.0.1',
  port: 3000,
  path: '/api/auth/change-password',
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json'
  }
};

const req = http.request(options, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('STATUS:', res.statusCode, 'BODY:', data));
});
req.write(JSON.stringify({ currentPassword: 'wrong', newPassword: 'newpassword' }));
req.end();
