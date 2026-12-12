// A transport/storage shape, not an editor schema validator. The API must validate
// allowed nodes, attributes and limits against the editor schema when saving.
export interface EditorNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: EditorNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

export interface EditorDocument {
  type: 'doc';
  content: EditorNode[];
}

export const DOCUMENT_SCHEMA_VERSION = 1;
