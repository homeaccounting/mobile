// A fresh user per run, without accounts, so no flow depends on earlier state.
const email = 'e2e-' + Date.now() + '@example.com';
const password = 'e2e-password-' + Date.now();

const registered = http.post(API_URL + '/api/auth/register', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: email, password: password }),
});
if (!registered.ok)
  throw new Error('register failed: ' + registered.status + ' ' + registered.body);

output.email = email;
output.password = password;
output.token = json(registered.body).token;
