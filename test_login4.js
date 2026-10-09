const http = require('http');

const loginOptions = { hostname: '127.0.0.1', port: 3000, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } };
const req = http.request(loginOptions, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    const token = json.token;
    
    const changeOptions = { hostname: '127.0.0.1', port: 3000, path: '/api/auth/change-password', method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token } };
    const req2 = http.request(changeOptions, res2 => {
      let data2 = '';
      res2.on('data', chunk => data2 += chunk);
      res2.on('end', () => console.log('Revert status:', res2.statusCode));
    });
    req2.write(JSON.stringify({ currentPassword: 'admin1234', newPassword: 'admin123' }));
    req2.end();
  });
});
req.write(JSON.stringify({ username: 'kerl', password: 'admin1234' }));
req.end();
