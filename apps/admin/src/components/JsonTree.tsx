import { isObject } from '../keys';

/*
 * A JSON value as nested lists. A screen reader announces each list, its number of
 * items and its level. Each member of an object is one item: the name, a colon and
 * the value. The names and the values are data: they are not translated.
 */
export function JsonTree({ value, labelledBy }: { value: unknown; labelledBy: string }) {
  return (
    <div className="json-tree" translate="no" dir="ltr">
      <JsonValue value={value} labelledBy={labelledBy} />
    </div>
  );
}

function JsonValue({ value, labelledBy }: { value: unknown; labelledBy?: string }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <code className="json-scalar">[]</code>;
    return (
      // A list without bullets keeps its role in WebKit only with an explicit role.
      <ol role="list" aria-labelledby={labelledBy}>
        {value.map((item, index) => (
          <li key={index}>
            <JsonValue value={item} />
          </li>
        ))}
      </ol>
    );
  }
  if (isObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return <code className="json-scalar">{'{}'}</code>;
    return (
      <ul role="list" aria-labelledby={labelledBy}>
        {entries.map(([name, member]) => (
          <li key={name}>
            <code className="json-name">{name}</code>
            {': '}
            <JsonValue value={member} />
          </li>
        ))}
      </ul>
    );
  }
  return <code className="json-scalar">{JSON.stringify(value) ?? 'null'}</code>;
}
