/*
 * Generated from the schema ThemeDocument of openapi/flow.yaml (server commit ce4bdb5f7b02799ff594a6553d778277d4fa2a0c)
 * by scripts/generate-api-types.ts. Do not change this file by hand.
 */
/** The theme document of a client or a tenant. */
export type ThemeDocument = {
  /** The theme ID, or `default` for the built-in theme. */
  id: string;
  name?: string;
  /** Design tokens. The UI applies each token as the CSS custom property `--oathid-{name}`. */
  tokens: Record<string, string>;
  /**
   * The tokens for the dark color scheme, with the same names as `tokens`. The
   * member is absent if the theme has no dark set. In the dark scheme, a
   * token that is not in this set has the built-in dark value of the UI.
   */
  tokens_dark?: Record<string, string>;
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
