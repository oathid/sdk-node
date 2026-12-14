import { expect, test } from '@playwright/test';
import * as ui from '../support/account-ui';
import { env, personEmail } from '../support/env';
import { serverLogLines, serverLogText } from '../support/server-log';

// Gate (record 0020): the traceparent that the account app sends gets to the
// server log with the same trace_id. The server log has no email address of
// the person (log redaction).

const TRACEPARENT = /^00-([0-9a-f]{32})-[0-9a-f]{16}-0[0-9a-f]$/;

test('a traceparent from the account app gets to the server log', async ({ page, browserName }) => {
  // Person A of the quickstart suite: no new identifier for the risk engine.
  const email = personEmail('person-a', browserName);
  await page.goto(env.sampleUrl);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await ui.expectSignInScreen(page);

  // Each request of the flow carries the traceparent of the flow. The test
  // reads it from the submit of the identifier step.
  const submitRequest = page.waitForRequest(
    (req) => req.method() === 'POST' && /^\/v1\/flows\/[^/]+\/submit$/.test(new URL(req.url()).pathname),
  );
  await page.getByLabel(ui.labels.identifier).fill(email);
  await page.getByRole('button', { name: ui.labels.emailCodeButton }).click();
  const submit = await submitRequest;

  const header = submit.headers()['traceparent'];
  expect(header, 'traceparent header of the submit').toMatch(TRACEPARENT);
  const traceId = TRACEPARENT.exec(header)![1];

  await expect
    .poll(
      () =>
        serverLogLines().some(
          (l) => l.msg === 'http request' && l.trace_id === traceId && String(l.route ?? '').includes('/submit'),
        ),
      { timeout: 15_000, message: `a server log line "http request" with trace_id ${traceId}` },
    )
    .toBe(true);

  // Log redaction: the server log does not contain the email address.
  expect(serverLogText().includes(email), 'the server log contains the email address').toBe(false);
});
