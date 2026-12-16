import type { Flow, RedirectNode } from '@oathid/flow';
import { isKnownNode, safeLinkUrl } from './render';

/**
 * The step of the domain routing (Preview 3). An email address with the domain of a
 * connection goes to this step. It has the text `info.connection_domain`, the `redirect`
 * node of the connection and the button `action` = `back` (`button.change_identifier`).
 */
export const CONNECTION_STEP = 'connection';

/* The only step whose submit can give the step `connection`. */
const IDENTIFIER_STEP = 'identifier';

/**
 * Return the start URL that the screen opens without a click, else undefined.
 *
 * The screen opens the `url` of the `redirect` node only in the response of the submit of
 * the step `identifier`, when that response has the step `connection`. When the screen
 * reads the flow at the step `connection` at a different time (for example after the
 * "Back" button of the browser, or after a reload), it shows the step and waits for a
 * click. Thus "Back" from the provider does not send the browser to the provider again.
 *
 * The step must have one `redirect` node with a safe URL (see `safeLinkUrl`). A flow in
 * native mode gives undefined, because the app opens the URL in the system browser.
 *
 * The step `step_up` also has `redirect` nodes: the connections of the identity for a
 * step-up. The screen never opens such a node without a click, also if the step has only
 * one node. Thus the person always selects the provider of the step-up.
 *
 * @param submittedStep The name of the step that the person submitted.
 * @param next The flow in the response of that submit.
 */
export function connectionAutoOpenUrl(submittedStep: string | undefined, next: Flow | null | undefined): string | undefined {
  const step = next?.step;
  if (
    submittedStep !== IDENTIFIER_STEP ||
    !step ||
    step.name !== CONNECTION_STEP ||
    next.state !== 'active' ||
    next.mode === 'native'
  ) {
    return undefined;
  }
  const redirects = step.nodes.filter(isKnownNode).filter((n): n is RedirectNode => n.type === 'redirect');
  return redirects.length === 1 ? safeLinkUrl(redirects[0]!.url) : undefined;
}
