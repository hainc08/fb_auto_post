import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** API errors are shown to members as they are: every fixed message must be Vietnamese. */
const files = [
  ...['src/routes', 'src/services'].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => path.join(dir, f))
  ),
  'src/lib/ownership.ts',
];
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

describe('API error messages', () => {
  it('are Vietnamese', () => {
    let seen = 0;
    const english = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/createError\(\s*\d+,\s*(['"`])([\s\S]*?)\1/g)].flatMap(([, , message]) => {
        seen++;
        const text = message.replace(/\$\{[^}]*\}/g, '');
        return /[a-z]/i.test(text) && !VIETNAMESE.test(text) ? [`${file}: ${message}`] : [];
      })
    );
    expect(seen).toBeGreaterThan(50);
    expect(english).toEqual([]);
  });
});
