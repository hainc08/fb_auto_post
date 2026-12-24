#!/usr/bin/env node
/**
 * Give Prisma's engines their execute permission back before `prisma db push`.
 *
 * Prisma copies its engines from ~/.cache/prisma without setting the mode. On Hostinger that cache ended up 0644
 * (seen 2026-12-24), so every build failed with "schema-engine … EACCES". A missing folder is left to Prisma itself.
 */
import { chmodSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'node_modules/@prisma/engines');
if (process.platform !== 'win32' && existsSync(dir)) {
  for (const name of readdirSync(dir).filter((f) => f.startsWith('schema-engine-'))) chmodSync(path.join(dir, name), 0o755);
}
