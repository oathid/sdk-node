import { describe, expect, it } from 'vitest';
import type { FlowApi } from '../src/index';
import type {
  Flow,
  FlowNode,
  PasskeyCreationOptionsJSON,
  PasskeyRequestOptionsJSON,
  FlowResult,
  Message,
  Problem,
  Session,
  SessionItem,
  SessionPage,
  StartFlowRequest,
  Step,
  SubmitValues,
  Theme,
} from '../src/index';

/*
 * Contract checks. The type checker does these checks (`yarn typecheck`).
 * Each server object of flow.yaml must be a correct value of the SDK type.
 * Each request of the SDK must be a correct request of flow.yaml.
 * If the OpenAPI document changes in a way that the SDK does not accept, the type check fails.
 */
/*
 * flow.yaml gives the passkey options as an object, and its text names the JSON forms of
 * WebAuthn Level 3. The SDK uses the exact WebAuthn types. These types put them in.
 */
type WebAuthnNode<T> = T extends FlowApi.PasskeyNode
  ? Omit<T, 'options'> & { options: PasskeyCreationOptionsJSON | PasskeyRequestOptionsJSON }
  : T;
type ServerStep = Omit<FlowApi.Step, 'nodes'> & { nodes: Array<WebAuthnNode<FlowApi.Node>> };
type ServerFlow = Omit<FlowApi.Flow, 'step'> & { step: ServerStep | null };

export const fromServer = {
  flow: (v: ServerFlow): Flow => v,
  step: (v: ServerStep): Step => v,
  node: (v: WebAuthnNode<FlowApi.Node>): FlowNode => v,
  message: (v: FlowApi.Message): Message => v,
  result: (v: FlowApi.Result): FlowResult => v,
  problem: (v: FlowApi.Problem): Problem => v,
  session: (v: FlowApi.Session): Session => v,
  sessionItem: (v: FlowApi.SessionSummary): SessionItem => v,
  sessionPage: (v: FlowApi.SessionList): SessionPage => v,
  sessionCsrf: (v: FlowApi.Session): string | undefined => v.csrf_token,
  theme: (v: FlowApi.ThemeDocument): Theme => v,
};

export const toServer = {
  start: (v: StartFlowRequest & { type: FlowApi.FlowType; mode?: FlowApi.FlowMode }): FlowApi.StartFlowRequest => v,
  submit: (step: string, values: SubmitValues): FlowApi.SubmitRequest => ({ step, values }),
};

/* The flow types, results and start fields of Preview 2 must stay in the SDK types. */
export const preview2 = {
  flowTypes: (v: FlowApi.FlowType): Flow['type'] => v,
  signedOut: (v: FlowApi.SignedOutResult): FlowResult => v,
  image: (v: FlowApi.ImageNode): FlowNode => v,
  textValues: (v: FlowApi.TextNode): FlowNode => v,
  stepUpStart: (v: StartFlowRequest & { type: FlowApi.FlowType }): FlowApi.StartFlowRequest => ({ ...v, acr_values: v.acr_values, max_age: v.max_age }),
};

describe('contract with flow.yaml', () => {
  it('has the checks for the type checker', () => {
    expect(Object.keys(fromServer)).toHaveLength(11);
    expect(toServer.submit('identifier', { identifier: 'ada@example.com' })).toEqual({
      step: 'identifier',
      values: { identifier: 'ada@example.com' },
    });
  });
});

describe('result types', () => {
  it('accept the signed_out result, and keep the union narrowable', () => {
    const signedOut: FlowResult = { type: 'signed_out', redirect_to: null };
    const code = { type: 'authorization_code', code: 'c1' } as FlowResult;
    const value: string | undefined = code.type === 'authorization_code' ? code.code : undefined;
    expect([signedOut.type, value]).toEqual(['signed_out', 'c1']);
  });
});
