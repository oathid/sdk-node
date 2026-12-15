import { t } from '../i18n';
import { JsonView } from './common';

/**
 * The values of an item for a role that can read the item, but cannot change it. The page
 * shows this view in place of the edit form (oathid/sdk-node#16).
 */
export function ReadOnlyValues({ id, value }: { id: string; value: unknown }) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{t('readOnly.heading')}</h2>
      <p className="hint">{t('readOnly.text')}</p>
      <JsonView value={value} />
    </section>
  );
}
