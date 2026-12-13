import { OathIDErrorElement } from './error-element.js';
import {
  OathIDFlowElement,
  OathIDRegistrationElement,
  OathIDSignInElement,
  OathIDVerificationElement,
} from './flow-element.js';

/** The tag names of the components. */
export const ELEMENTS = {
  'oathid-flow': OathIDFlowElement,
  'oathid-sign-in': OathIDSignInElement,
  'oathid-registration': OathIDRegistrationElement,
  'oathid-verification': OathIDVerificationElement,
  'oathid-error-screen': OathIDErrorElement,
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
