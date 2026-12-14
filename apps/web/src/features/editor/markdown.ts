import { Extension, type JSONContent } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { MarkdownManager } from '@tiptap/markdown';

const blockTypes = [
  'paragraph',
  'heading',
  'blockquote',
  'bulletList',
  'orderedList',
  'taskList',
  'codeBlock',
  'horizontalRule',
  'table',
];
const blockIds = Extension.create({
  name: 'referenceIds',
  addGlobalAttributes() {
    return [
      {
        types: blockTypes,
        attributes: {
          blockId: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-block-id'),
            renderHTML: (attrs) => (attrs.blockId ? { 'data-block-id': attrs.blockId } : {}),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          transformPasted(slice, _view, plain) {
            if (plain) return slice;
            const nodes: PMNode[] = [];
            slice.content.forEach((node) =>
              nodes.push(
                node.attrs.blockId
                  ? node.type.create(
                      { ...node.attrs, blockId: crypto.randomUUID() },
                      node.content,
                      node.marks,
                    )
                  : node,
              ),
            );
            return new Slice(Fragment.from(nodes), slice.openStart, slice.openEnd);
          },
        },
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((t) => t.docChanged)) return;
          const ids = new Set<string>();
          const tr = state.tr;
          state.doc.descendants((node, pos, parent) => {
            const id = node.attrs.blockId;
            if (!id) return;
            if (parent !== state.doc || ids.has(id)) tr.setNodeAttribute(pos, 'blockId', null);
            else ids.add(id);
          });
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});

export const extensions = [
  StarterKit.configure({
    underline: false,
    trailingNode: false,
    link: { openOnClick: false, autolink: false },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: false } }),
  blockIds,
];
const md = new MarkdownManager({ extensions });
const marker = /^<!-- pg:block ([a-zA-Z0-9_-]{1,80}) -->$/;
const unsupported = '此内容无法安全转换为块，已保留 Markdown 源码';

export function splitFile(raw: string) {
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const text = raw.slice(bom.length);
  const header = /^---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m.exec(text);
  const prefix = bom + (header?.index === 0 ? header[0] : '');
  return {
    prefix,
    body: raw.slice(prefix.length).replace(/\r\n/g, '\n'),
    newline: raw.includes('\r\n') ? '\r\n' : '\n',
  };
}

// Compare standard GFM independently of Tiptap's custom task-list tokenizer.
// The resulting HTML is only compared as text, never mounted in the page.
function semantic(text: string) {
  const tokens = new md.instance.Lexer({ gfm: true }).lex(text);
  md.instance.walkTokens(tokens, (token) => {
    if (
      ['html', 'image', 'def'].includes(token.type) &&
      !(token.type === 'html' && marker.test(token.raw.trim()))
    )
      throw Error(unsupported);
  });
  if (Object.keys(tokens.links).length) throw Error(unsupported);
  return new md.instance.Parser({ gfm: true }).parse(tokens);
}

export function decode(body: string): JSONContent {
  if (/(^:::|^\$\$|\[\[|\[\^)/m.test(body)) throw Error(unsupported);
  const original = semantic(body);
  const content: JSONContent[] = [];
  const ids = new Set<string>();
  const parts = body.split(/^<!-- pg:block ([\w-]{1,80}) -->\n/m);
  for (let i = 0; i < parts.length; i += 2) {
    const text = i + 1 < parts.length ? parts[i]!.replace(/\n\n$/, '') : parts[i]!;
    const nodes = text.trim() ? (md.parse(text).content ?? []) : [];
    if (i) {
      const id = parts[i - 1]!;
      if (!nodes[0] || ids.has(id)) throw Error(unsupported);
      ids.add(id);
      nodes[0].attrs = { ...nodes[0].attrs, blockId: id };
    }
    content.push(...nodes);
  }
  const doc = { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
  if (semantic(encode(doc)) !== original) throw Error(unsupported);
  return doc;
}

export function encode(doc: JSONContent) {
  const chunks: string[] = [];
  let group: JSONContent[] = [];
  function flush() {
    if (!group.length) return;
    const id = group[0]?.attrs?.blockId;
    const rendered = md.serialize({ type: 'doc', content: group });
    chunks.push((id ? '<!-- pg:block ' + id + ' -->\n' : '') + rendered);
    group = [];
  }
  for (const node of doc.content ?? []) {
    if (node.attrs?.blockId) flush();
    group.push(node);
  }
  flush();
  return chunks.join('\n\n');
}
