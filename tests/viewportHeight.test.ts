import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const cssFiles = ['app', 'components'].flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.css'))
    .map((file) => path.join(folder, file)),
);

// In an iPhone home screen app 100vh also counts the status bar, so the page is taller than the screen and scrolls
// for no reason. 100dvh is the visible height; 100vh stays only as the line before it, for older browsers.
describe('full-height pages', () => {
  it('follow every 100vh with the same property in 100dvh', () => {
    const missing = cssFiles.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/(?<![\w-])([\w-]+):\s*100vh;(?!\s*\1:\s*100dvh;)/g)].map((match) => `${file}: ${match[0]}`),
    );
    expect(missing).toEqual([]);
  });
});
