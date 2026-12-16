import { browser } from '#imports';
import type { TextureName } from './textures';

/**
 * CSS url() готової текстури з пакета (public/tex/<name>.webp, малюнки — src/core/textures.ts). На hikka.io картинки
 * доступні сторінці через web_accessible_resources: наші <style> лежать у документі Hikka.
 */
export const texUrl = (name: TextureName) =>
  `url("${(browser.runtime.getURL as (p: string) => string)(`/tex/${name}.webp`)}")`;
