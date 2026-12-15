import { keysApi } from '../api/keys';
import type { IdentitySchema } from '../api/types';
import { Data, PageHeading, Properties, usePageTitle } from '../components/common';
import { FormError } from '../components/FormError';
import { TextAreaField, TextField } from '../components/fields';
import { useCreateForm } from '../components/useCreateForm';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';
import { parseSchemaJson, SCHEMA_ID, SCHEMA_TEMPLATE } from '../keys';

interface Values {
  name: string;
  id: string;
  schema: string;
}

function schemaError(text: string): string | undefined {
  const parsed = parseSchemaJson(text);
  if (parsed.ok) return undefined;
  if (parsed.error === 'empty') return t('schemaNew.error.schemaMissing');
  if (parsed.error === 'syntax') return t('schemaNew.error.schemaSyntax');
  return t('schemaNew.error.schemaNotObject');
}

export function SchemaNewPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('schemaNew.title'));
  const form = useCreateForm<Values, IdentitySchema>({
    initial: { name: '', id: '', schema: SCHEMA_TEMPLATE },
    fields: ['name', 'id', 'schema'],
    validate: (v) => {
      const id = v.id.trim();
      const json = schemaError(v.schema);
      return {
        ...(v.name.trim() === '' ? { name: t('schemaNew.error.nameMissing') } : {}),
        ...(id !== '' && !SCHEMA_ID.test(id) ? { id: t('schemaNew.error.idInvalid') } : {}),
        ...(json ? { schema: json } : {}),
      };
    },
    pointers: { name: 'name', id: 'id', schema: 'schema' },
    // The API sends 409 conflict when the tenant has a schema with the same ID.
    problemFields: { conflict: { field: 'id', text: t('schemaNew.error.idTaken') } },
    submit: (v, key) => {
      const parsed = parseSchemaJson(v.schema);
      const id = v.id.trim();
      return keysApi.createSchema(
        tenantId,
        { ...(id ? { id } : {}), name: v.name.trim(), schema: parsed.ok ? parsed.value : {} },
        key,
      );
    },
  });
  const created = form.result;

  return (
    <>
      <PageHeading>{t('schemaNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('schemaNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.name'), <Data key="name">{created.name || '—'}</Data>],
            ]}
          />
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'schema', tenantId, schemaId: created.id }}>
              {t('schemaNew.open')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('schemaNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <>
          <p className="lead">{t('schemaNew.lead')}</p>
          <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="schema-form-heading">
            <h2 id="schema-form-heading" className="visually-hidden">
              {t('schemaNew.formHeading')}
            </h2>
            <TextField
              id="name"
              label={t('col.name')}
              value={form.values.name}
              onChange={form.set('name')}
              required
              error={form.errors.name}
              autoComplete="off"
            />
            <TextField
              id="id"
              label={t('schemaNew.idLabel')}
              value={form.values.id}
              onChange={form.set('id')}
              hint={t('schemaNew.idHint')}
              error={form.errors.id}
              autoComplete="off"
              spellCheck={false}
            />
            <TextAreaField
              id="schema"
              label={t('schemaNew.schemaLabel')}
              value={form.values.schema}
              onChange={form.set('schema')}
              required
              hint={t('schemaNew.schemaHint')}
              error={form.errors.schema}
              rows={16}
            />
            <FormError error={form.apiError} unmatched={form.unmatched} />
            <div className="form-actions">
              <button type="submit" className="button button-primary" disabled={form.busy}>
                {form.busy ? t('schemaNew.busy') : t('schemaNew.submit')}
              </button>
              <RouteLink className="button button-secondary" to={{ name: 'schemas', tenantId }}>
                {t('common.cancel')}
              </RouteLink>
            </div>
          </form>
        </>
      )}
    </>
  );
}
