import { useEffect, useState, type CSSProperties } from 'react';
import { DARK_TOKENS, DEFAULT_TOKENS, themeToCssProperties } from '@oathid/theme';
import { contrastErrorText, isHexColor, lowContrastPairs } from '../contrast';
import { t } from '../i18n';
import {
  COLOR_TOKENS,
  colorField,
  effectiveColors,
  type ColorScheme,
  type ThemeFieldErrors,
  type ThemeValues,
} from '../theme-form';
import { describedBy, TextAreaField, TextField } from './fields';

interface ThemeFieldsProps {
  values: ThemeValues;
  set: (name: string) => (value: string) => void;
  errors: ThemeFieldErrors;
}

interface ColorFieldProps {
  scheme: ColorScheme;
  token: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
}

/** One color token: the token name as the label, the built-in value as the hint, and a swatch. */
function ColorField({ scheme, token, value, onChange, error }: ColorFieldProps) {
  const id = colorField(scheme, token);
  const builtIn = (scheme === 'dark' ? DARK_TOKENS : DEFAULT_TOKENS)[token] ?? '';
  const hint = t('themeForm.builtIn', { value: builtIn });
  const shown = isHexColor(value.trim()) ? value.trim() : builtIn;
  return (
    <div className={error ? 'field color-field field-invalid' : 'field color-field'}>
      <label htmlFor={id}>
        <span translate="no">{token}</span>
      </label>
      <p id={`${id}-hint`} className="hint">
        {hint}
      </p>
      <div className="color-input">
        <span className="swatch" style={{ background: shown }} aria-hidden="true" />
        <input
          id={id}
          name={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
    </div>
  );
}

function ColorSet({ scheme, values, set, errors }: ThemeFieldsProps & { scheme: ColorScheme }) {
  const id = `${scheme}-colors`;
  return (
    <fieldset className="color-set" aria-describedby={`${id}-hint`}>
      <legend>{scheme === 'dark' ? t('themeForm.darkColors') : t('themeForm.lightColors')}</legend>
      <p id={`${id}-hint`} className="hint">
        {scheme === 'dark' ? t('themeForm.darkHint') : t('themeForm.lightHint')}
      </p>
      <div className="color-grid">
        {COLOR_TOKENS.map((token) => {
          const field = colorField(scheme, token);
          return (
            <ColorField
              key={field}
              scheme={scheme}
              token={token}
              value={values[field] ?? ''}
              onChange={set(field)}
              error={errors[field]}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

/** The fields of the theme form, for the create page and the theme page. */
export function ThemeFields({ values, set, errors }: ThemeFieldsProps) {
  return (
    <>
      <TextField id="name" label={t('col.name')} value={values.name} onChange={set('name')} required error={errors.name} autoComplete="off" />
      <TextField
        id="client_id"
        label={t('col.clientId')}
        value={values.client_id}
        onChange={set('client_id')}
        hint={t('themeForm.clientHint')}
        error={errors.client_id}
        autoComplete="off"
        spellCheck={false}
      />
      <ColorSet scheme="light" values={values} set={set} errors={errors} />
      <ColorSet scheme="dark" values={values} set={set} errors={errors} />
      <TextAreaField
        id="other_tokens"
        label={t('themeForm.otherTokens')}
        value={values.other_tokens}
        onChange={set('other_tokens')}
        hint={t('themeForm.otherTokensHint', { example: 'radius: 0.5rem' })}
        error={errors.other_tokens}
      />
      <TextField
        id="logo_url"
        label={t('themeForm.logoUrl')}
        value={values.logo_url}
        onChange={set('logo_url')}
        hint={t('themeForm.logoHint')}
        error={errors.logo_url}
        autoComplete="off"
        spellCheck={false}
      />
      <TextField
        id="languages"
        label={t('themeForm.languages')}
        value={values.languages}
        onChange={set('languages')}
        hint={t('themeForm.languagesHint', { example: 'en, fr, ar' })}
        error={errors.languages}
        autoComplete="off"
        spellCheck={false}
      />
      <TextAreaField
        id="texts"
        label={t('themeForm.texts')}
        value={values.texts}
        onChange={set('texts')}
        hint={t('themeForm.textsHint', { example: '{"en": {"sign_in.title": "Welcome back"}}' })}
        error={errors.texts}
        rows={6}
      />
      <ThemePreview values={values} />
    </>
  );
}

/** The CSS custom properties of one card of the preview: the built-in tokens, then the tokens of the form. */
function previewStyle(values: ThemeValues, scheme: ColorScheme): CSSProperties {
  const other: Record<string, string> = {};
  for (const line of values.other_tokens.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon > 0) other[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  const style: Record<string, string> = {};
  for (const [name, value] of Object.entries(DEFAULT_TOKENS)) style[`--oathid-${name}`] = value;
  // In the dark mode, the UIs do not apply the light color tokens. The preview does the same.
  Object.assign(style, themeToCssProperties({ tokens: other }, scheme));
  for (const [name, value] of Object.entries(effectiveColors(values, scheme))) style[`--oathid-${name}`] = value;
  return style as CSSProperties;
}

function safeLogo(url: string): string | undefined {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** The value after it stayed the same for a time. Thus the preview loads the logo when the person stops to type. */
function useSettled(value: string, delayMs: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

function PreviewCard({ values, scheme, logoUrl }: { values: ThemeValues; scheme: ColorScheme; logoUrl: string }) {
  const low = lowContrastPairs(effectiveColors(values, scheme), scheme);
  const logo = safeLogo(logoUrl);
  const caption = scheme === 'dark' ? t('themeForm.darkColors') : t('themeForm.lightColors');
  return (
    <figure className="preview" data-scheme={scheme}>
      <figcaption>{caption}</figcaption>
      {low.length > 0 ? (
        <div className="preview-blocked">
          <p>{t('themePreview.lowContrast')}</p>
          <ul className="contrast-list">
            {low.map((pair) => (
              <li key={`${pair.foreground}-${pair.background}`}>{contrastErrorText(pair)}</li>
            ))}
          </ul>
        </div>
      ) : (
        // The preview shows texts and controls that do nothing. Assistive technology skips it.
        <div className="preview-page" style={previewStyle(values, scheme)} aria-hidden="true">
          <div className="preview-card">
            {logo && <img className="preview-logo" src={logo} alt="" />}
            <p className="preview-title">{t('themePreview.title')}</p>
            <p className="preview-muted">{t('themePreview.hint')}</p>
            <span className="preview-label">{t('themePreview.label')}</span>
            <span className="preview-input" />
            <p className="preview-error">{t('themePreview.error')}</p>
            <span className="preview-button">{t('themePreview.button')}</span>
            <span className="preview-link">{t('themePreview.link')}</span>
            <p className="preview-success">{t('themePreview.success')}</p>
          </div>
          <p className="preview-footer">
            <span className="preview-page-text">{t('themePreview.footer')}</span>{' '}
            <span className="preview-page-link">{t('themePreview.privacy')}</span>
          </p>
        </div>
      )}
    </figure>
  );
}

/** The preview of the theme: a sign-in card in the light colors and in the dark colors of the form. */
export function ThemePreview({ values }: { values: ThemeValues }) {
  const logoUrl = useSettled(values.logo_url, 800);
  return (
    <section aria-labelledby="theme-preview-heading" className="theme-preview">
      <h2 id="theme-preview-heading">{t('themePreview.heading')}</h2>
      <p className="hint">{t('themePreview.lead')}</p>
      <div className="preview-grid">
        <PreviewCard values={values} scheme="light" logoUrl={logoUrl} />
        <PreviewCard values={values} scheme="dark" logoUrl={logoUrl} />
      </div>
    </section>
  );
}
