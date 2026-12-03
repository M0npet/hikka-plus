import { useEffect, useState } from 'react';

/** Значення зі сховища (WXT storage item) з підпискою на зміни. */
export function useItem<T>(item: { getValue(): Promise<T>; watch(cb: (v: T) => void): () => void }, fallback: T): T {
  const [v, setV] = useState<T>(fallback);
  useEffect(() => {
    void item.getValue().then(setV);
    return item.watch(setV);
  }, [item]);
  return v;
}
