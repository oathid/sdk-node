import type { Connection } from '../api/types';
import { t } from '../i18n';
import { Data } from './common';
import { CopyButton } from './CopyButton';

/**
 * The URLs that the person gives to the provider. Each connection has a callback URL. A SAML 2.0
 * connection also has the service provider metadata URL. Each URL has a copy button.
 */
export function ConnectionUrls({ connection, headingLevel = 2 }: { connection: Connection; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const callback = typeof connection.callback_url === 'string' ? connection.callback_url : '';
  const metadata = connection.type === 'saml' && typeof connection.saml_metadata_url === 'string' ? connection.saml_metadata_url : '';
  return (
    <section aria-labelledby="provider-urls-heading" className="provider-urls">
      <Heading id="provider-urls-heading">{t('connection.urlsHeading')}</Heading>
      <dl className="url-list">
        <div>
          <dt id="callback-url-label">{t('connection.callbackUrl')}</dt>
          <dd>
            <p className="hint">{t('connection.callbackHint')}</p>
            <p className="url-value">
              <Data className="break">
                <code id="callback-url">{callback || '—'}</code>
              </Data>
            </p>
            {callback && (
              <CopyButton
                text={callback}
                label={t('connection.copyCallback')}
                copiedText={t('connection.callbackCopied')}
                notCopiedText={t('connection.urlNotCopied')}
              />
            )}
          </dd>
        </div>
        {connection.type === 'saml' && (
          <div>
            <dt id="saml-metadata-url-label">{t('connection.samlMetadataUrl')}</dt>
            <dd>
              <p className="hint">{t('connection.samlMetadataHint')}</p>
              <p className="url-value">
                <Data className="break">
                  <code id="saml-metadata-url">{metadata || '—'}</code>
                </Data>
              </p>
              {metadata && (
                <CopyButton
                  text={metadata}
                  label={t('connection.copyMetadata')}
                  copiedText={t('connection.metadataCopied')}
                  notCopiedText={t('connection.urlNotCopied')}
                />
              )}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
