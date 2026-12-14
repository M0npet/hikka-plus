/*
 * Рядок «Камера по панелях» у налаштуваннях манґи. Картинки деяких сайтів фон може прочитати лише з дозволом на сайт
 * (guided-bg.ts) — дозвіл просить лише сторінка налаштувань розширення (у клік), на hikka.io — кнопка відкриває її.
 */
import { browser } from '#imports';
import { Button, SwitchRow } from '../../ui/kit';
import { useItem } from '../../settings/use-item';
import { guidedNeedItem } from './guided-need';
import { openGuidedPermission } from './guided-view';

const extPage = () => location.protocol.endsWith('-extension:');

export function GuidedRow({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  const need = useItem(guidedNeedItem, []);
  const grant = async () => {
    // Перше в обробнику кліку — інакше браузер не покаже запит дозволу.
    const ok = await browser.permissions.request({ origins: need.map((o) => `${o}/*`) }).catch(() => false);
    if (ok) await guidedNeedItem.setValue([]);
  };
  return (
    <>
      <SwitchRow
        label="Камера по панелях"
        hint="Посторінково: читалка наближає панель за панеллю в порядку читання, тап чи стрілка — наступна панель"
        checked={on}
        onChange={onChange}
      />
      {on && need.length > 0 && (
        <div className="hp-row hp-small">
          <span>Потрібен дозвіл на картинки з: {need.map((o) => new URL(o).host).join(', ')}</span>
          <Button size="sm" onClick={extPage() ? () => void grant() : openGuidedPermission}>
            Дозволити
          </Button>
        </div>
      )}
    </>
  );
}
