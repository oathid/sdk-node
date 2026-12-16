import { OathIDAccountElement } from './account-element';
import { OathIDErrorElement } from './error-element';
import {
  OathIDFlowElement,
  OathIDRecoveryElement,
  OathIDRegistrationElement,
  OathIDSignInElement,
  OathIDStepUpElement,
  OathIDVerificationElement,
} from './flow-element';
import { OathIDLinkElement } from './link-element';
import { OathIDLogoutElement } from './logout-element';

/** The tag names of the components. */
export const ELEMENTS = {
  'oathid-flow': OathIDFlowElement,
  'oathid-sign-in': OathIDSignInElement,
  'oathid-registration': OathIDRegistrationElement,
  'oathid-verification': OathIDVerificationElement,
  'oathid-recovery': OathIDRecoveryElement,
  'oathid-step-up': OathIDStepUpElement,
  'oathid-account': OathIDAccountElement,
  'oathid-logout': OathIDLogoutElement,
  'oathid-error-screen': OathIDErrorElement,
  'oathid-link': OathIDLinkElement,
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
