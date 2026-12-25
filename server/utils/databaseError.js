// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Says what to do about a database that can't be reached, instead of printing pages of detail.
module.exports = (err) => {
  const text = err.message || '';
  if (/ECONNREFUSED.*(127\.0\.0\.1|::1)|localhost/.test(text)) return "MongoDB isn't running on this computer. Start it, or set MONGO_URI in server/.env to your Atlas address.";
  if (/ENOTFOUND|querySrv/.test(text)) return 'The database address was not found. Check MONGO_URI in server/.env, and that the Atlas cluster is not paused.';
  if (/auth/i.test(text)) return 'The database refused the user name or password in MONGO_URI.';
  if (/whitelist|Could not connect to any servers|timed out/i.test(text)) return 'The database did not answer. In Atlas, open Network Access and allow your current IP address.';
  return `Database error: ${text}`;
};
