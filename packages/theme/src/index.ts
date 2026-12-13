/**
 * @oathid/theme: the design tokens, the base CSS and the theme document type of OathId.
 *
 * CSS: `@oathid/theme/tokens.css` (the tokens for light and dark modes) and
 * `@oathid/theme/base.css` (the tokens and the base styles).
 * JSON Schema: `@oathid/theme/theme-document.schema.json`.
 */
export * from './tokens.js';
export * from './apply.js';
export type { ThemeDocument } from './generated/theme-document.js';
