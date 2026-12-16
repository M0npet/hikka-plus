/**
 * Зробити, коли браузер вільний (requestIdleCallback; де його немає — таймером): для того, що не мусить устигнути до
 * першого кадру сторінки. Повертає скасування.
 */
export function whenIdle(fn: () => void, timeout = 3000): () => void {
  if (typeof requestIdleCallback === 'function') {
    const h = requestIdleCallback(() => fn(), { timeout });
    return () => cancelIdleCallback(h);
  }
  const t = setTimeout(fn, 300);
  return () => clearTimeout(t);
}
