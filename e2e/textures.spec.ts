/*
 * Растр текстур (public/tex/*.webp) зібрано з поточних малюнків src/core/textures.ts — без браузера.
 * Змінили малюнок і не перезібрали — на сторінці лишився б старий.
 */
import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { allTextures, texturesHash } from '../src/core/textures';
import { TEXTURES_HASH } from '../src/core/textures.gen';

test('растр текстур відповідає малюнкам (інакше — npm run textures)', () => {
  expect(texturesHash(), 'малюнки текстур змінились — перезберіть растр: npm run textures').toBe(TEXTURES_HASH);
  const files = readdirSync(new URL('../public/tex', import.meta.url)).sort();
  expect(files).toEqual(
    allTextures()
      .map((t) => `${t.name}.webp`)
      .sort(),
  );
});
