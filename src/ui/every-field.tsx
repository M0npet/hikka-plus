/** «Як часто перевіряти» — 15 хв / 30 хв / 1 год / 3 год; спільне для «Нові серії в озвучках» і «Нові розділи». */
import { CHECK_EVERY, everyLabel } from '../core/check-every';
import { Field, Tabs } from './kit';

export function EveryField({ value, onChange, hint }: { value: number; onChange: (v: number) => void; hint: string }) {
  return (
    <Field label="Як часто перевіряти" hint={hint}>
      <Tabs
        value={String(value)}
        options={CHECK_EVERY.map((m) => [String(m), everyLabel(m)] as [string, string])}
        onChange={(v) => onChange(Number(v))}
        label="Як часто перевіряти"
      />
    </Field>
  );
}
