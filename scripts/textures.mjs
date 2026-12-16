#!/usr/bin/env node
/*
 * Растр текстур: малюнки з src/core/textures.ts → public/tex/<name>.webp + відбиток у src/core/textures.gen.ts.
 * Запускати після зміни малюнків: `npm run textures` (E2E textures.spec нагадає, якщо забули).
 *
 * Рендерить сам Chrome (Playwright, той самий, що й для E2E; свій — HP_CHROME=<шлях>): SVG-картинка → canvas у
 * потрібній щільності → webp. Так растр збігається з тим, як браузер малював ці SVG на сторінці.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WEBP_QUALITY, allTextures, texturesHash } from '../src/core/textures.ts';

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const OUT = root('public/tex');

const list = allTextures();
const browser = await chromium.launch({
  executablePath: process.env.HP_CHROME || undefined,
  channel: process.env.HP_CHROME ? undefined : 'chromium',
});
const page = await browser.newPage();
await page.setContent('<!doctype html><title>frost</title>');
mkdirSync(OUT, { recursive: true });
// Старі картинки (перейменований чи прибраний варіант) — геть, щоб у пакет не йшло зайве.
for (const f of readdirSync(OUT)) if (f.endsWith('.webp')) rmSync(`${OUT}/${f}`);
let total = 0;
for (const t of list) {
  const data = await page.evaluate(
    // Виконується в браузері (globalThis — вікно сторінки).
    async ({ svg, w, h, scale, q }) => {
      const img = new globalThis.Image();
      img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      await img.decode();
      const c = globalThis.document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', q);
    },
    { svg: t.svg, w: t.w, h: t.h, scale: t.scale, q: WEBP_QUALITY },
  );
  if (!data.startsWith('data:image/webp;base64,')) throw new Error(`${t.name}: браузер не дав webp`);
  const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  writeFileSync(`${OUT}/${t.name}.webp`, buf);
  total += buf.length;
  console.log(
    `${t.name}.webp  ${Math.round(t.w * t.scale)}×${Math.round(t.h * t.scale)}  ${(buf.length / 1024).toFixed(1)} КБ`,
  );
}
await browser.close();
writeFileSync(
  root('src/core/textures.gen.ts'),
  `// Згенеровано scripts/textures.mjs (\`npm run textures\`) — не правити руками.\n` +
    `// Відбиток малюнків src/core/textures.ts, з яких зібрано public/tex/*.webp.\n` +
    `export const TEXTURES_HASH = '${texturesHash(list)}';\n`,
);
console.log(`разом ${(total / 1024).toFixed(1)} КБ, відбиток ${texturesHash(list)}`);
