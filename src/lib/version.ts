import { readFileSync } from 'node:fs';
import path from 'node:path';

/** package.json sits one level above both src/ and dist/ */
export const APP_VERSION: string = JSON.parse(readFileSync(path.resolve(__dirname, '..', '..', 'package.json'), 'utf8')).version;
