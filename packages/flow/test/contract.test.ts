import { describe, expect, it } from 'vitest';
import { ReauthenticationRequiredError, type FlowApi } from '../src/index';
import type {
  DeviceItem,
  DevicePage,
  Flow,
  FlowNode,
  IdentityExport,
  InputNode,
  Label,
  LinkPreview,
  LinkResult,
  PasskeyCreationOptionsJSON,
  PasskeyRequestOptionsJSON,
  FlowResult,
  RedirectNode,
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
  identityExport: (v: FlowApi.IdentityExport): IdentityExport => v,
  deviceItem: (v: FlowApi.DeviceSummary): DeviceItem => v,
  devicePage: (v: FlowApi.DeviceList): DevicePage => v,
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
  /* The problem reauthentication_required has max_age. The two checks make sure that the SDK member has the server type. */
  maxAge: (v: FlowApi.Problem): Problem['max_age'] => v.max_age,
  maxAgeBack: (v: Problem['max_age']): FlowApi.Problem['max_age'] => v,
  /* The groups of the settings step and the consent group. */
  nodeGroup: (v: FlowApi.NodeGroup): NonNullable<FlowNode['group']> => v,
  /* The step messages of the settings flow have the type success. */
  messageType: (v: FlowApi.Message['type']): NonNullable<Message['type']> => v,
  /* The placeholder values of the consent, scope and credential texts, for example client_name and scopes. */
  labelContext: (v: NonNullable<FlowApi.Label['context']>): NonNullable<Label['context']> => v,
  messageContext: (v: NonNullable<FlowApi.Message['context']>): NonNullable<Message['context']> => v,
  /* The recovery and step_up flows give the result session. */
  sessionResult: (v: FlowApi.SessionResult): FlowResult => v,
  /* The known devices (oathid/oathid#142): each member of the SDK type has the type of the server member. */
  deviceItemBack: (v: DeviceItem): FlowApi.DeviceSummary => v,
  devicePageBack: (v: DevicePage): FlowApi.DeviceList => v,
};

/* The literal values of an open string union, without the member `string & {}`. */
type KnownValues<T> = T extends string ? (string extends T ? never : T) : never;

/* Preview 3, part A: the members of the SDK types have the types of the server members. */
export const preview3 = {
  /* The hint of an input node, for example `hint.password_length`. */
  inputHint: (v: FlowApi.InputNode['hint']): InputNode['hint'] => v,
  /* The redirect node: the server node and its connection ID. */
  redirect: (v: FlowApi.RedirectNode): RedirectNode => v,
  redirectValue: (v: RedirectNode['value']): FlowApi.RedirectNode['value'] => v,
  /* The known providers of the SDK type are the providers of the server, in the two directions. */
  redirectProviders: (v: FlowApi.RedirectNode['provider']): KnownValues<RedirectNode['provider']> => v,
  redirectProvidersBack: (v: KnownValues<RedirectNode['provider']>): FlowApi.RedirectNode['provider'] => v,
};

/* Preview 3, part B: the magic link (POST /v1/links) and the members of its problem flow_expired. */
export const preview3Links = {
  linkPreview: (v: FlowApi.LinkPreview): LinkPreview => v,
  /* The preview has the client and the return URL of the flow of the token (oathid/oathid#217). */
  linkPreviewClient: (v: FlowApi.LinkPreview): LinkPreview['client_id'] => v.client_id,
  linkPreviewReturnTo: (v: FlowApi.LinkPreview): LinkPreview['return_to'] => v.return_to,
  linkPreviewClientBack: (v: LinkPreview['client_id']): FlowApi.LinkPreview['client_id'] => v,
  linkPreviewReturnToBack: (v: LinkPreview['return_to']): FlowApi.LinkPreview['return_to'] => v,
  linkResult: (v: FlowApi.LinkResult): LinkResult => v,
  linkRequest: (token: string, confirm?: boolean): FlowApi.LinkRequest => ({ token, ...(confirm ? { confirm } : {}) }),
  problemClient: (v: FlowApi.Problem): Problem['client_id'] => v.client_id,
  problemReturnTo: (v: FlowApi.Problem): Problem['return_to'] => v.return_to,
  problemClientBack: (v: Problem['client_id']): FlowApi.Problem['client_id'] => v,
  problemReturnToBack: (v: Problem['return_to']): FlowApi.Problem['return_to'] => v,
};

describe('contract with flow.yaml', () => {
  it('has the checks for the type checker', () => {
    expect(Object.keys(fromServer)).toHaveLength(14);
    expect(toServer.submit('identifier', { identifier: 'ada@example.com' })).toEqual({
      step: 'identifier',
      values: { identifier: 'ada@example.com' },
    });
  });
});

describe('problem reauthentication_required', () => {
  it('gives the max_age of the server problem to the error', () => {
    const problem: FlowApi.Problem = {
      type: 'https://oathid.dev/problems/reauthentication_required',
      title: 'A recent sign-in is necessary.',
      status: 403,
      code: 'reauthentication_required',
      max_age: 900,
    };
    const error = new ReauthenticationRequiredError(problem, 403);
    expect(error.maxAge).toBe(900);
    expect(error.problem.max_age).toBe(900);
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
