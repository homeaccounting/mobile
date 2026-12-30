// Gives the user from seed-user.js one 100 USD account as their default (the prompt records to it).
const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + output.token };

const account = http.post(API_URL + '/api/accounts', {
  headers: headers,
  body: JSON.stringify({ name: 'Wallet', initialBalance: 100, currency: 'USD' }),
});
if (!account.ok) throw new Error('account failed: ' + account.status + ' ' + account.body);

const defaults = http.put(API_URL + '/api/users/me/configuration/defaults', {
  headers: headers,
  body: JSON.stringify({ account: json(account.body).id }),
});
if (!defaults.ok) throw new Error('defaults failed: ' + defaults.status + ' ' + defaults.body);
