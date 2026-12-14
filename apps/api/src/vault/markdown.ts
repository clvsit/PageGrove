import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { load, JSON_SCHEMA } from 'js-yaml';
import { conflict } from './files';

function parse(source: string) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const text = source.slice(bom.length);
  const match = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(text);
  if (!/^---[ \t]*(?:\r?\n|$)/.test(text))
    return { bom, header: '', body: text, fields: {} as Record<string, unknown> };
  if (!match || match.index !== 0) conflict('元数据缺少结束标记');
  const header = match[1]!;
  const data: unknown = load(header, { schema: JSON_SCHEMA }) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) conflict('无法识别页面元数据');
  return {
    bom,
    header,
    body: text.slice(match[0].length),
    fields: data as Record<string, unknown>,
  };
}
export function metadata(source: string) {
  const { id, title, order } = parse(source).fields;
  return {
    id: typeof id === 'string' && id ? id : undefined,
    title: typeof title === 'string' && title.trim() ? title : undefined,
    order: typeof order === 'number' && Number.isFinite(order) ? order : 0,
  };
}
export function update(source: string, patch: { title?: string; order?: number }) {
  const { bom, header, body, fields } = parse(source);
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const changes: Record<string, unknown> = { ...patch };
  if (!('id' in fields)) changes.id = randomUUID();
  let result = header;
  for (const [key, value] of Object.entries(changes)) {
    const line = key + ': ' + JSON.stringify(value);
    const pattern = new RegExp('^' + key + ':[ \\t]*[^\\r\\n]*', 'm');
    if (key in fields) {
      if (!pattern.test(result)) conflict('复杂元数据无法安全修改，请在源文件中调整');
      result = result.replace(pattern, () => line);
    } else result += line + newline;
  }
  const next = bom + '---' + newline + result + '---' + newline + body;
  if (!isDeepStrictEqual(parse(next).fields, { ...fields, ...changes }))
    conflict('无法保留原有元数据，已取消操作');
  return next;
}
export function initial(title: string, order: number) {
  const now = new Date().toISOString();
  return update('---\ncreated: ' + now + '\nupdated: ' + now + '\ntags: []\n---\n', {
    title,
    order,
  });
}
