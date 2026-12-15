/*
 * Contract vectors of the upstream sign-in, from api/vectors/flows.json of oathid/oathid at
 * the commit of openapi/SOURCE (format 1). The SDK does not copy the vector files. Thus
 * this file has a copy of the vectors that the tests use. Do not change the values: copy
 * them again from the same commit as the contract.
 */

export interface FlowVector {
  id: string;
  description: string;
  response: { status: number; headers: Record<string, string>; body: Record<string, unknown> };
  expect: {
    outcome: 'flow';
    flow: {
      id: string;
      type: string;
      mode: string;
      state: string;
      flow_token: string | null;
      csrf_token: string | null;
      step: { name: string; messages: string[]; nodes: Array<{ type: string; name: string; group: string | null; messages: string[] }> } | null;
      result: string | null;
    };
    unknown: string[];
    ignored: string[];
  };
  [extra: string]: unknown;
}

export const VECTOR_FORMAT = 1;

export const CONNECTION_VECTORS: FlowVector[] = [
  {
    "id": "sign_in.native.identifier.connections",
    "description": "A native sign-in with return_to and two connections: the start URL of each redirect node has the query parameter start, with one value for the flow. The app opens the URL in the system browser.",
    "source": "flow_api",
    "response": {
      "status": 201,
      "headers": {
        "Content-Type": "application/json"
      },
      "body": {
        "client_id": "cli_sample",
        "expires_at": "2026-12-14T09:15:00Z",
        "flow_token": "c2FtcGxlLWZsb3ctdG9rZW4tMDAwMDAwMDAwMDAwMDA",
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "issued_at": "2026-12-14T09:00:00Z",
        "locale": "en",
        "mode": "native",
        "result": null,
        "return_to": "dev.oathid.sample:/callback",
        "state": "active",
        "step": {
          "messages": [],
          "name": "identifier",
          "nodes": [
            {
              "attributes": {
                "autocomplete": "username webauthn"
              },
              "input_type": "email",
              "label": {
                "key": "field.identifier",
                "text": "Email address"
              },
              "messages": [],
              "name": "identifier",
              "required": true,
              "type": "input"
            },
            {
              "ceremony": "get",
              "label": {
                "key": "button.passkey",
                "text": "Sign in with a passkey"
              },
              "mediation": "conditional",
              "messages": [],
              "name": "passkey",
              "options": {
                "challenge": "EBESExQVFhcYGRobHB0eHyAhIiMkJSYnKCkqKywtLi8",
                "rpId": "localhost",
                "timeout": 300000,
                "userVerification": "preferred"
              },
              "type": "passkey"
            },
            {
              "label": {
                "key": "button.email_code",
                "text": "Email me a code"
              },
              "messages": [],
              "name": "method",
              "type": "button",
              "value": "email_code"
            },
            {
              "label": {
                "context": {
                  "name": "Google"
                },
                "key": "button.connection",
                "text": "Continue with Google"
              },
              "name": "connection",
              "provider": "google",
              "type": "redirect",
              "url": "http://localhost:8000/v1/flows/flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC/connections/con_01KCQ0Z4G8V6M3T9R2B7N5W1XN?start=c2FtcGxlLXN0YXJ0LXZhbHVlLTAwMDAwMDAwMDAwMDA",
              "value": "con_01KCQ0Z4G8V6M3T9R2B7N5W1XN"
            },
            {
              "label": {
                "context": {
                  "name": "Example Corp"
                },
                "key": "button.connection",
                "text": "Continue with Example Corp"
              },
              "name": "connection",
              "provider": "saml",
              "type": "redirect",
              "url": "http://localhost:8000/v1/flows/flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC/connections/con_01KCQ0Z4G8V6M3T9R2B7N5W1XP?start=c2FtcGxlLXN0YXJ0LXZhbHVlLTAwMDAwMDAwMDAwMDA",
              "value": "con_01KCQ0Z4G8V6M3T9R2B7N5W1XP"
            }
          ]
        },
        "type": "sign_in"
      }
    },
    "expect": {
      "outcome": "flow",
      "flow": {
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "type": "sign_in",
        "mode": "native",
        "state": "active",
        "flow_token": "c2FtcGxlLWZsb3ctdG9rZW4tMDAwMDAwMDAwMDAwMDA",
        "csrf_token": null,
        "step": {
          "name": "identifier",
          "messages": [],
          "nodes": [
            {
              "type": "input",
              "name": "identifier",
              "group": null,
              "messages": []
            },
            {
              "type": "passkey",
              "name": "passkey",
              "group": null,
              "messages": []
            },
            {
              "type": "button",
              "name": "method",
              "group": null,
              "messages": []
            },
            {
              "type": "redirect",
              "name": "connection",
              "group": null,
              "messages": []
            },
            {
              "type": "redirect",
              "name": "connection",
              "group": null,
              "messages": []
            }
          ]
        },
        "result": null
      },
      "unknown": [],
      "ignored": []
    }
  },
  {
    "id": "sign_in.native.connection_return",
    "description": "The step after the start URL in native mode: the app sends the one-time code of the return URI and the PKCE verifier in the hidden inputs.",
    "source": "flow_api",
    "response": {
      "status": 200,
      "headers": {
        "Content-Type": "application/json"
      },
      "body": {
        "client_id": "cli_sample",
        "expires_at": "2026-12-14T09:15:00Z",
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "issued_at": "2026-12-14T09:00:00Z",
        "locale": "en",
        "mode": "native",
        "result": null,
        "return_to": "dev.oathid.sample:/callback",
        "state": "active",
        "step": {
          "messages": [],
          "name": "connection_return",
          "nodes": [
            {
              "messages": [],
              "name": "connection_wait",
              "text": {
                "context": {
                  "name": "Google"
                },
                "key": "info.connection_wait",
                "text": "Complete the sign-in with {name} in the browser.",
                "type": "info"
              },
              "type": "text"
            },
            {
              "input_type": "hidden",
              "label": {
                "key": "field.code",
                "text": "Code"
              },
              "messages": [],
              "name": "code",
              "required": true,
              "type": "input"
            },
            {
              "input_type": "hidden",
              "label": {
                "key": "field.code_verifier",
                "text": "Code verifier"
              },
              "messages": [],
              "name": "code_verifier",
              "required": true,
              "type": "input"
            },
            {
              "label": {
                "key": "button.use_other_method",
                "text": "Use a different method"
              },
              "messages": [],
              "name": "action",
              "type": "button",
              "value": "cancel"
            }
          ]
        },
        "type": "sign_in"
      }
    },
    "expect": {
      "outcome": "flow",
      "flow": {
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "type": "sign_in",
        "mode": "native",
        "state": "active",
        "flow_token": null,
        "csrf_token": null,
        "step": {
          "name": "connection_return",
          "messages": [],
          "nodes": [
            {
              "type": "text",
              "name": "connection_wait",
              "group": null,
              "messages": []
            },
            {
              "type": "input",
              "name": "code",
              "group": null,
              "messages": []
            },
            {
              "type": "input",
              "name": "code_verifier",
              "group": null,
              "messages": []
            },
            {
              "type": "button",
              "name": "action",
              "group": null,
              "messages": []
            }
          ]
        },
        "result": null
      },
      "unknown": [],
      "ignored": []
    }
  },
  {
    "id": "sign_in.browser.identifier.connections",
    "description": "A browser sign-in with the method password and two connections: the password button, and a redirect node for each connection with its start URL.",
    "source": "flow_api",
    "response": {
      "status": 201,
      "headers": {
        "Content-Type": "application/json"
      },
      "body": {
        "client_id": "cli_sample",
        "csrf_token": "c2FtcGxlLWNzcmYtdG9rZW4tMDAx",
        "expires_at": "2026-12-14T09:15:00Z",
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "issued_at": "2026-12-14T09:00:00Z",
        "locale": "en",
        "mode": "browser",
        "result": null,
        "return_to": "http://localhost:3000/account",
        "state": "active",
        "step": {
          "messages": [],
          "name": "identifier",
          "nodes": [
            {
              "attributes": {
                "autocomplete": "username webauthn"
              },
              "input_type": "email",
              "label": {
                "key": "field.identifier",
                "text": "Email address"
              },
              "messages": [],
              "name": "identifier",
              "required": true,
              "type": "input"
            },
            {
              "ceremony": "get",
              "label": {
                "key": "button.passkey",
                "text": "Sign in with a passkey"
              },
              "mediation": "conditional",
              "messages": [],
              "name": "passkey",
              "options": {
                "challenge": "EBESExQVFhcYGRobHB0eHyAhIiMkJSYnKCkqKywtLi8",
                "rpId": "localhost",
                "timeout": 300000,
                "userVerification": "preferred"
              },
              "type": "passkey"
            },
            {
              "label": {
                "key": "button.email_code",
                "text": "Email me a code"
              },
              "messages": [],
              "name": "method",
              "type": "button",
              "value": "email_code"
            },
            {
              "label": {
                "key": "button.password",
                "text": "Sign in with a password"
              },
              "messages": [],
              "name": "method",
              "type": "button",
              "value": "password"
            },
            {
              "label": {
                "context": {
                  "name": "Google"
                },
                "key": "button.connection",
                "text": "Continue with Google"
              },
              "name": "connection",
              "provider": "google",
              "type": "redirect",
              "url": "http://localhost:8000/v1/flows/flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC/connections/con_01KCQ0Z4G8V6M3T9R2B7N5W1XN",
              "value": "con_01KCQ0Z4G8V6M3T9R2B7N5W1XN"
            },
            {
              "label": {
                "context": {
                  "name": "Example Corp"
                },
                "key": "button.connection",
                "text": "Continue with Example Corp"
              },
              "name": "connection",
              "provider": "saml",
              "type": "redirect",
              "url": "http://localhost:8000/v1/flows/flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC/connections/con_01KCQ0Z4G8V6M3T9R2B7N5W1XP",
              "value": "con_01KCQ0Z4G8V6M3T9R2B7N5W1XP"
            }
          ]
        },
        "type": "sign_in"
      }
    },
    "expect": {
      "outcome": "flow",
      "flow": {
        "id": "flw_01KCQ0Z4G8V6M3T9R2B7N5W1XC",
        "type": "sign_in",
        "mode": "browser",
        "state": "active",
        "flow_token": null,
        "csrf_token": "c2FtcGxlLWNzcmYtdG9rZW4tMDAx",
        "step": {
          "name": "identifier",
          "messages": [],
          "nodes": [
            {
              "type": "input",
              "name": "identifier",
              "group": null,
              "messages": []
            },
            {
              "type": "passkey",
              "name": "passkey",
              "group": null,
              "messages": []
            },
            {
              "type": "button",
              "name": "method",
              "group": null,
              "messages": []
            },
            {
              "type": "button",
              "name": "method",
              "group": null,
              "messages": []
            },
            {
              "type": "redirect",
              "name": "connection",
              "group": null,
              "messages": []
            },
            {
              "type": "redirect",
              "name": "connection",
              "group": null,
              "messages": []
            }
          ]
        },
        "result": null
      },
      "unknown": [],
      "ignored": []
    }
  }
];
