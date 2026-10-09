const http = require('http');

const loginOptions = { hostname: '127.0.0.1', port: 3000, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } };
const req = http.request(loginOptions, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    const token = json.token;
    console.log('Login status:', res.statusCode);
    
    const changeOptions = { hostname: '127.0.0.1', port: 3000, path: '/api/auth/change-password', method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token } };
    const req2 = http.request(changeOptions, res2 => {
      let data2 = '';
      res2.on('data', chunk => data2 += chunk);
      res2.on('end', () => console.log('Change status:', res2.statusCode, 'BODY:', data2));
    });
    req2.write(JSON.stringify({ currentPassword: 'admin123', newPassword: 'admin1234' }));
    req2.end();
  });
});
req.write(JSON.stringify({ username: 'kerl', password: 'admin123' }));
req.end();
