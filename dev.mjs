// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// npm run dev: starts the server and the website together on this computer.
// Both pick up changes as soon as you save a file. Nothing here touches Render or Vercel.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const need = (path, fix) => {
  if (existsSync(join(root, path))) return;
  console.error(fix);
  process.exit(1);
};
need('server/node_modules', 'First run: npm run setup');
need('client/node_modules/vite', 'First run: npm run setup');
need('server/.env', 'Copy server/.env.example to server/.env, then fill in MONGO_URI and JWT_SECRET');

const run = (folder, args) => spawn(process.execPath, args, { cwd: join(root, folder), stdio: 'inherit' });
const parts = [run('server', ['--watch', 'index.js']), run('client', ['node_modules/vite/bin/vite.js'])];
const stop = () => { parts.forEach((p) => p.kill()); process.exit(); };
for (const p of parts) p.on('exit', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
