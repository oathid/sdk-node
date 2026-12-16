import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Reads the JSON log lines of the oathid container. Each request writes one
// line with "msg":"http request", the route, the status and the trace_id
// (server contract, section o11y).
//
// OATHID_COMPOSE_FILE gives the Compose file of the stack. The default is the
// test stack of this repository (deploy/compose.yaml). For the stack of the
// quickstart, use the compose file of the oathid repository.

const composeFile =
  process.env.OATHID_COMPOSE_FILE ?? fileURLToPath(new URL('../../../deploy/compose.yaml', import.meta.url));

export interface LogLine {
  msg?: string;
  route?: string;
  status?: number;
  trace_id?: string;
  [field: string]: unknown;
}

/** Gives the raw log text of a service of the stack, for example `account-ui`. */
export function serviceLogText(service: string): string {
  return execFileSync('docker', ['compose', '-f', composeFile, 'logs', '--no-color', '--no-log-prefix', service], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Gives the raw log text of the oathid service. */
export function serverLogText(): string {
  return serviceLogText('oathid');
}

/** Gives the JSON log lines of the oathid service. Other lines are ignored. */
export function serverLogLines(): LogLine[] {
  const lines: LogLine[] = [];
  for (const raw of serverLogText().split('\n')) {
    const start = raw.indexOf('{');
    if (start < 0) continue;
    try {
      lines.push(JSON.parse(raw.slice(start)) as LogLine);
    } catch {
      // Not a JSON line.
    }
  }
  return lines;
}
