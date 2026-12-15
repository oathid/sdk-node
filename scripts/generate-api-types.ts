/*
 * Generate TypeScript types from the OpenAPI documents of the server.
 *
 * Input: the copy of the contract in openapi/ (record 0016). `yarn sync:api` updates the
 * copy from an oathid/oathid checkout. OATHID_OPENAPI_DIR sets a different folder.
 * Output: one file of types for each document. For admin.yaml, also the roles that can use
 * each operation (the extension x-oathid-roles).
 * With --check, the script makes the types in memory and compares them with the files.
 *
 * The script converts the subset of JSON Schema that the documents use. Do not change
 * the output files by hand: change the documents and run the script again.
 * Node.js 26 runs this file directly (type stripping): `node scripts/generate-api-types.ts`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { parse } from 'yaml';

const root = new URL('..', import.meta.url).pathname;
const inputDir = process.env.OATHID_OPENAPI_DIR ?? join(root, 'openapi');
const check = process.argv.includes('--check');

/* The subset of JSON Schema that the OpenAPI documents use. */
interface Schema {
  $ref?: string;
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  description?: string;
}

interface OpenApiOperation {
  operationId?: string;
  'x-oathid-roles'?: unknown;
}

interface OpenApiDocument {
  info?: { title?: string; version?: string };
  paths?: Record<string, Record<string, OpenApiOperation | unknown>>;
  components?: { schemas?: Record<string, Schema> };
}

const TARGETS: Array<{ input: string; output: string }> = [
  { input: 'flow.yaml', output: 'packages/flow/src/generated/flow-api.ts' },
  { input: 'admin.yaml', output: 'apps/admin/src/api/generated/admin-api.ts' },
];

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/* The component schemas of the current document. allOf needs them to merge the parts. */
let components: Record<string, Schema> = {};

function comment(text: string | undefined, indent: string): string {
  if (!text) {
    return '';
  }
  const lines = String(text).trim().replace(/\*\//g, '*\\/').split('\n');
  if (lines.length === 1) {
    return `${indent}/** ${lines[0]} */\n`;
  }
  return `${indent}/**\n${lines.map((l) => `${indent} * ${l}`.trimEnd()).join('\n')}\n${indent} */\n`;
}

function refName(ref: string): string {
  const prefix = '#/components/schemas/';
  if (!ref.startsWith(prefix)) {
    throw new Error(`Unsupported $ref: ${ref}`);
  }
  return ref.slice(prefix.length);
}

/*
 * Merge the parts of an allOf into one object schema. A part can be a $ref. The
 * `required` list of one part can name a property of a different part, thus the
 * merge applies all `required` lists to all properties.
 */
function mergeAllOf(schema: Schema): Schema & { properties: Record<string, Schema>; required: string[] } {
  const merged: Schema & { properties: Record<string, Schema>; required: string[] } = {
    type: 'object',
    properties: {},
    required: [],
  };
  if (schema.description) {
    merged.description = schema.description;
  }
  for (const part of schema.allOf ?? []) {
    let resolved: Schema | undefined = part.$ref ? components[refName(part.$ref)] : part;
    if (!resolved) {
      throw new Error(`Unknown $ref: ${part.$ref}`);
    }
    if (resolved.allOf) {
      resolved = mergeAllOf(resolved);
    }
    if (resolved.type && resolved.type !== 'object' && !resolved.properties) {
      throw new Error('allOf supports only object parts.');
    }
    Object.assign(merged.properties, resolved.properties ?? {});
    merged.required.push(...(resolved.required ?? []));
    if (resolved.additionalProperties === true) {
      merged.additionalProperties = true;
    }
  }
  merged.required = [...new Set(merged.required)];
  return merged;
}

function wrap(type: string): string {
  return /[|&]/.test(type) ? `(${type})` : type;
}

function objectType(schema: Schema, indent: string): string {
  const props = schema.properties ?? {};
  const required = new Set(schema.required ?? []);
  const inner = `${indent}  `;
  const lines: string[] = [];
  for (const [name, prop] of Object.entries(props)) {
    const key = IDENT.test(name) ? name : JSON.stringify(name);
    const optional = required.has(name) ? '' : '?';
    lines.push(`${comment(prop.description, inner)}${inner}${key}${optional}: ${toType(prop, inner)};`);
  }
  const extra = schema.additionalProperties;
  if (extra === true || (extra && typeof extra === 'object' && Object.keys(props).length > 0)) {
    lines.push(`${inner}[key: string]: unknown;`);
  } else if (extra && typeof extra === 'object') {
    return `Record<string, ${toType(extra, indent)}>`;
  }
  if (lines.length === 0) {
    return 'Record<string, unknown>';
  }
  return `{\n${lines.join('\n')}\n${indent}}`;
}

function scalar(type: string, schema: Schema, indent: string): string {
  switch (type) {
    case 'string':
      return 'string';
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array':
      return `Array<${schema.items ? toType(schema.items, indent) : 'unknown'}>`;
    case 'object':
      return objectType(schema, indent);
    default:
      return 'unknown';
  }
}

function toType(schema: Schema | undefined, indent = ''): string {
  if (!schema || typeof schema !== 'object') {
    return 'unknown';
  }
  if (schema.$ref) {
    return refName(schema.$ref);
  }
  if (schema.const !== undefined) {
    return JSON.stringify(schema.const);
  }
  if (Array.isArray(schema.enum)) {
    return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  }
  if (Array.isArray(schema.allOf)) {
    return objectType(mergeAllOf(schema), indent);
  }
  const union = schema.oneOf ?? schema.anyOf;
  if (Array.isArray(union)) {
    return union.map((s) => wrap(toType(s, indent))).join(' | ');
  }
  if (Array.isArray(schema.type)) {
    return schema.type.map((t) => wrap(scalar(t, schema, indent))).join(' | ');
  }
  if (schema.type) {
    return scalar(schema.type, schema, indent);
  }
  if (schema.properties || schema.additionalProperties) {
    return objectType(schema, indent);
  }
  return 'unknown';
}

/* The server commit of the copy, from openapi/SOURCE, for the header of the output. */
function sourceCommit(): string | undefined {
  const file = join(inputDir, 'SOURCE');
  if (!existsSync(file)) {
    return undefined;
  }
  return /^commit:\s*(\S+)/m.exec(readFileSync(file, 'utf8'))?.[1];
}

function generate(file: string, doc: OpenApiDocument): string {
  const schemas = doc.components?.schemas ?? {};
  components = schemas;
  const parts = [
    `/*`,
    ` * Generated from openapi/${file} (${doc.info?.title ?? ''} ${doc.info?.version ?? ''}, server commit ${sourceCommit() ?? 'unknown'})`,
    ` * by scripts/generate-api-types.ts. Do not change this file by hand.`,
    ` */`,
    '',
  ];
  for (const [name, schema] of Object.entries(schemas)) {
    /* Type aliases, not interfaces: an alias gets an implicit index signature, thus it fits SDK types that permit more members. */
    parts.push(comment(schema.description, '').trimEnd());
    parts.push(`export type ${name} = ${toType(schema)};`);
    parts.push('');
  }
  return parts.filter((p, i) => !(p === '' && parts[i - 1] === '')).join('\n').replace(/^\n+/, '');
}

if (!existsSync(inputDir)) {
  console.error(`No OpenAPI folder at ${inputDir}. Run "yarn sync:api".`);
  process.exit(2);
}

/* The theme document of flow.yaml gives the type and the JSON Schema of @oathid/theme. */
const THEME_TYPE = 'packages/theme/src/generated/theme-document.ts';
const THEME_SCHEMA = 'packages/theme/src/generated/theme-document.schema.json';

/* Convert an OpenAPI schema to JSON Schema 2020-12: inline each $ref, and `example` becomes `examples`. */
function toJsonSchema(schema: Schema): Record<string, unknown> {
  if (schema.$ref) {
    const target = components[refName(schema.$ref)];
    if (!target) {
      throw new Error(`Unknown $ref: ${schema.$ref}`);
    }
    return toJsonSchema(target);
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema as Record<string, unknown>)) {
    if (key === 'example') {
      out.examples = [value];
    } else if (key === 'properties' && value && typeof value === 'object') {
      out.properties = Object.fromEntries(
        Object.entries(value as Record<string, Schema>).map(([name, child]) => [name, toJsonSchema(child)]),
      );
    } else if ((key === 'items' || key === 'additionalProperties') && value && typeof value === 'object') {
      out[key] = toJsonSchema(value as Schema);
    } else if ((key === 'allOf' || key === 'oneOf' || key === 'anyOf') && Array.isArray(value)) {
      out[key] = (value as Schema[]).map(toJsonSchema);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function themeOutputs(doc: OpenApiDocument): Array<{ output: string; text: string }> {
  components = doc.components?.schemas ?? {};
  const theme = components.ThemeDocument;
  if (!theme) {
    throw new Error('flow.yaml has no schema ThemeDocument.');
  }
  const header = [
    '/*',
    ` * Generated from the schema ThemeDocument of openapi/flow.yaml (server commit ${sourceCommit() ?? 'unknown'})`,
    ' * by scripts/generate-api-types.ts. Do not change this file by hand.',
    ' */',
    '',
  ].join('\n');
  const type = `${header}${comment(theme.description ?? 'The theme document of a client or a tenant.', '')}export type ThemeDocument = ${toType(theme)};\n`;
  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'OathID theme document',
    description: 'The theme document of a client or a tenant. Generated from the schema ThemeDocument of openapi/flow.yaml.',
    ...toJsonSchema(theme),
  };
  return [
    { output: THEME_TYPE, text: type },
    { output: THEME_SCHEMA, text: `${JSON.stringify(schema, null, 2)}\n` },
  ];
}

/*
 * The extension x-oathid-roles of admin.yaml gives the roles that can use each operation.
 * The admin app hides the actions that the role of the API key cannot do. The script stops
 * with an error if an operation has no operationId or no roles, or if a role is not in
 * the schema Role.
 */
const ADMIN_ROLES = 'apps/admin/src/api/generated/admin-roles.ts';
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

function rolesOutput(doc: OpenApiDocument): { output: string; text: string } {
  const roles = doc.components?.schemas?.Role?.enum;
  if (!Array.isArray(roles) || roles.length === 0 || !roles.every((r) => typeof r === 'string')) {
    throw new Error('admin.yaml: the schema Role must have an enum of strings.');
  }
  const operations: Array<{ id: string; method: string; path: string; roles: string[] }> = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const [method, value] of Object.entries(item ?? {})) {
      if (!HTTP_METHODS.includes(method)) {
        continue;
      }
      const operation = (value ?? {}) as OpenApiOperation;
      const where = `admin.yaml: ${method.toUpperCase()} ${path}`;
      const id = operation.operationId;
      if (typeof id !== 'string' || !IDENT.test(id)) {
        throw new Error(`${where} has no operationId.`);
      }
      if (operations.some((o) => o.id === id)) {
        throw new Error(`${where}: the operationId ${id} is not unique.`);
      }
      const allowed = operation['x-oathid-roles'];
      if (!Array.isArray(allowed) || allowed.length === 0) {
        throw new Error(`${where} (${id}) has no x-oathid-roles.`);
      }
      for (const role of allowed) {
        if (!roles.includes(role)) {
          throw new Error(`${where} (${id}): x-oathid-roles has the role ${JSON.stringify(role)}, which is not in the schema Role.`);
        }
      }
      operations.push({ id, method: method.toUpperCase(), path, roles: allowed as string[] });
    }
  }
  operations.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const lines = [
    '/*',
    ` * Generated from the extension x-oathid-roles of openapi/admin.yaml (server commit ${sourceCommit() ?? 'unknown'})`,
    ' * by scripts/generate-api-types.ts. Do not change this file by hand.',
    ' */',
    "import type { Role } from './admin-api';",
    '',
    '/** The roles of an API key, in the sequence of the schema Role. */',
    `export const ROLES: readonly Role[] = [${roles.map((r) => JSON.stringify(r)).join(', ')}];`,
    '',
    '/** The operationId of each operation of the Admin API. */',
    'export type OperationId =',
    ...operations.map((o, i) => `  | ${JSON.stringify(o.id)}${i === operations.length - 1 ? ';' : ''}`),
    '',
    '/** The roles that can use each operation (x-oathid-roles). The Admin API refuses the other roles with 403. */',
    'export const OPERATION_ROLES: Readonly<Record<OperationId, readonly Role[]>> = {',
    ...operations.map((o) => `  /** ${o.method} ${o.path} */\n  ${o.id}: [${o.roles.map((r) => JSON.stringify(r)).join(', ')}],`),
    '};',
  ];
  return { output: ADMIN_ROLES, text: `${lines.join('\n')}\n` };
}

const outputs: Array<{ output: string; text: string; source: string }> = [];
for (const target of TARGETS) {
  const source = join(inputDir, target.input);
  const doc = parse(readFileSync(source, 'utf8')) as OpenApiDocument;
  outputs.push({ output: target.output, text: generate(target.input, doc).trimEnd() + '\n', source });
  if (target.input === 'flow.yaml') {
    for (const extra of themeOutputs(doc)) {
      outputs.push({ ...extra, source });
    }
  }
  if (target.input === 'admin.yaml') {
    outputs.push({ ...rolesOutput(doc), source });
  }
}

let stale = 0;
for (const { output, text, source } of outputs) {
  const out = join(root, output);
  if (check) {
    const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (current !== text) {
      console.error(`${output} is not current. Run "yarn generate:api".`);
      stale++;
    }
    continue;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  console.log(`Wrote ${output} from ${relative(root, source)}.`);
}
if (stale) {
  process.exit(1);
}
if (check) {
  console.log('The generated API types are current.');
}
