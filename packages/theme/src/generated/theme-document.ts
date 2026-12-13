/*
 * Generated from the schema ThemeDocument of openapi/flow.yaml (server commit 95a43f4fd036835c623eb79314c6529f7143c3fa)
 * by scripts/generate-api-types.ts. Do not change this file by hand.
 */
/** The theme document of a client or a tenant. */
export type ThemeDocument = {
  /** The theme ID, or `default` for the built-in theme. */
  id: string;
  name?: string;
  /** Design tokens. The UI applies each token as the CSS custom property `--oathid-{name}`. */
  tokens: Record<string, string>;
  logo_url?: string | null;
  legal_links?: Array<{
    key: string;
    text?: string;
    url: string;
  }>;
  languages?: Array<string>;
  /** Text overrides, by language and then by label or message key. */
  texts?: Record<string, Record<string, string>>;
};
