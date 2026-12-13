import { OathIdErrorElement } from './error-element.js';
import {
  OathIdFlowElement,
  OathIdRegistrationElement,
  OathIdSignInElement,
  OathIdVerificationElement,
} from './flow-element.js';

/** The tag names of the components. */
export const ELEMENTS = {
  'oathid-flow': OathIdFlowElement,
  'oathid-sign-in': OathIdSignInElement,
  'oathid-registration': OathIdRegistrationElement,
  'oathid-verification': OathIdVerificationElement,
  'oathid-error-screen': OathIdErrorElement,
} as const;

/** Register the components. A tag that has a definition stays unchanged. */
export function defineElements(registry: CustomElementRegistry | undefined = globalThis.customElements): void {
  if (!registry) {
    return;
  }
  for (const [tag, ctor] of Object.entries(ELEMENTS)) {
    if (!registry.get(tag)) {
      registry.define(tag, ctor);
    }
  }
}

defineElements();
