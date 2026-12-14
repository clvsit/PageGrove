<script setup lang="ts">
import { ref, onBeforeUnmount, computed } from 'vue';
import { Editor, EditorContent } from '@tiptap/vue-3';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { Node as DocumentNode } from '@tiptap/pm/model';
import { extensions, decode, encode, splitFile } from '../markdown';

const props = defineProps<{
  raw: string;
  path: string;
  save: (content: string) => Promise<void>;
}>();
const emit = defineEmits<{ dirty: [value: boolean] }>();
const saved = ref(props.raw);
const newline = splitFile(props.raw).newline;
const raw = ref(props.raw);
const sourceMode = ref(false);
const pending = ref(false);
const issue = ref('');
const warning = ref('');
const changed = ref(false);
const slash = ref(false);
let baseline = props.raw;
let dragging: number | undefined;
let initial: DocumentNode | undefined;
function dirty(value: boolean) {
  changed.value = value;
  emit('dirty', value);
  issue.value = '';
}
const editor = new Editor({
  extensions,
  editorProps: {
    attributes: { 'aria-label': '笔记正文', role: 'textbox', 'aria-multiline': 'true' },
    handleKeyDown(view, event) {
      if (event.isComposing || view.composing) return false;
      if (slash.value && event.key === 'Escape') {
        slash.value = false;
        return true;
      }
      if (slash.value && event.key === 'Enter') {
        command('标题');
        return true;
      }
      return false;
    },
  },
  onTransaction({ editor }) {
    const { $from, empty } = editor.state.selection;
    slash.value =
      empty &&
      $from.parent.type.name === 'paragraph' &&
      $from.parent.textContent === '/' &&
      $from.parentOffset === 1;
  },
  onUpdate({ editor }) {
    dirty(baseline !== saved.value || !initial?.eq(editor.state.doc));
  },
});

function blocks() {
  try {
    const { body } = splitFile(raw.value);
    const doc = decode(body);
    const node = editor.schema.nodeFromJSON(doc);
    node.check();
    // Keep undo history when just inspecting the source. Never record the initial
    // document as an undoable insertion, or undo can erase a freshly opened note.
    if (!initial || !node.eq(editor.state.doc)) {
      editor.view.updateState(EditorState.create({ doc: node, plugins: editor.state.plugins }));
    }
    baseline = raw.value;
    initial = editor.state.doc;
    sourceMode.value = false;
    warning.value = '';
  } catch {
    warning.value = '这篇笔记包含无法安全转换的格式，请使用源码编辑。';
    sourceMode.value = true;
  }
}
blocks();
function value() {
  if (sourceMode.value) return raw.value;
  const json = editor.getJSON();
  if (initial?.eq(editor.state.doc)) return baseline;
  const body = encode(json);
  const checked = editor.schema.nodeFromJSON(decode(body));
  if (!checked.eq(editor.state.doc))
    throw Error('部分格式无法完整保存为 Markdown，请撤销最近的格式修改。');
  const { prefix, newline, body: old } = splitFile(baseline);
  const sep = prefix.endsWith('---') ? newline : '';
  const result =
    prefix +
    sep +
    (body + (old.endsWith('\n') && !body.endsWith('\n') ? '\n' : '')).replace(/\n/g, newline);
  if (splitFile(result).prefix !== prefix + sep)
    throw Error('首行分割线与元数据标记冲突，请在源码中调整。');
  return result;
}
function showSource() {
  try {
    raw.value = value();
    sourceMode.value = true;
    slash.value = false;
    issue.value = '';
  } catch (e) {
    failure(e);
  }
}
function input(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value;
  raw.value = text.replace(/\n/g, newline);
  dirty(raw.value !== saved.value);
}
function failure(error: unknown) {
  issue.value = error instanceof Error ? error.message : '保存失败，请重试';
}
async function saveNote() {
  if (pending.value || !changed.value) return;
  try {
    const text = value();
    pending.value = true;
    await props.save(text);
    saved.value = text;
    if (!sourceMode.value && value() === text) {
      baseline = text;
      initial = editor.state.doc;
    }
    dirty(value() !== text);
  } catch (e) {
    failure(e);
  } finally {
    pending.value = false;
  }
}
function download() {
  try {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([value()], { type: 'text/markdown' }));
    anchor.download = props.path.split('/').pop()!;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  } catch (e) {
    failure(e);
  }
}
const tools = ['正文', '标题', '列表', '编号', '任务', '引用', '代码块', '分割线', '表格'] as const;
type Tool = (typeof tools)[number];
function command(tool: Tool) {
  let chain = editor.chain().focus();
  if (slash.value)
    chain = chain.deleteRange({
      from: editor.state.selection.from - 1,
      to: editor.state.selection.from,
    });
  switch (tool) {
    case '正文':
      chain.setParagraph().run();
      break;
    case '标题':
      chain.toggleHeading({ level: 2 }).run();
      break;
    case '列表':
      chain.toggleBulletList().run();
      break;
    case '编号':
      chain.toggleOrderedList().run();
      break;
    case '任务':
      chain.toggleTaskList().run();
      break;
    case '引用':
      chain.toggleBlockquote().run();
      break;
    case '代码块':
      chain.toggleCodeBlock().run();
      break;
    case '分割线':
      chain.setHorizontalRule().run();
      break;
    case '表格':
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      break;
  }
  slash.value = false;
}
function selected() {
  const { $from } = editor.state.selection;
  return $from.depth ? $from.before(1) : $from.pos;
}
function identify() {
  const pos = selected();
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.attrs.blockId) return;
  editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'blockId', crypto.randomUUID()));
}
function duplicate() {
  const pos = selected();
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  const copy = node.attrs.blockId
    ? node.type.create({ ...node.attrs, blockId: crypto.randomUUID() }, node.content, node.marks)
    : node;
  editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize, copy));
}
function drag(event: DragEvent) {
  dragging = selected();
  event.dataTransfer?.setData('application/x-pagegrove-block', String(dragging));
}
function drop(event: DragEvent) {
  if (dragging === undefined) return;
  event.preventDefault();
  event.stopPropagation();
  const from = dragging;
  dragging = undefined;
  const { doc, tr } = editor.state;
  const node = doc.nodeAt(from);
  const hit = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!node || !hit) return;
  const point = doc.resolve(hit.pos);
  let to = point.depth ? point.before(1) : point.pos;
  const target = editor.view.nodeDOM(to);
  if (target instanceof HTMLElement) {
    const box = target.getBoundingClientRect();
    if (event.clientY > box.top + box.height / 2) to += doc.nodeAt(to)?.nodeSize ?? 0;
  }
  if (to >= from && to <= from + node.nodeSize) return;
  if (to > from) to -= node.nodeSize;
  tr.delete(from, from + node.nodeSize).insert(to, node);
  tr.setSelection(TextSelection.near(tr.doc.resolve(to + 1)));
  editor.view.dispatch(tr);
  editor.view.focus();
}
const status = computed(() => (pending.value ? '保存中…' : changed.value ? '未保存' : '已保存'));
function shortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (!event.isComposing) void saveNote();
  }
}
window.addEventListener('keydown', shortcut);
onBeforeUnmount(() => {
  window.removeEventListener('keydown', shortcut);
  editor.destroy();
});
</script>

<template>
  <section class="note">
    <div class="strip">
      <button :aria-pressed="!sourceMode" :disabled="!sourceMode || pending" @click="blocks">
        块编辑
      </button>
      <button :aria-pressed="sourceMode" :disabled="sourceMode || pending" @click="showSource">
        源码
      </button>
      <small role="status">{{ status }}</small>
      <button @click="download">下载</button>
      <button class="save" :disabled="pending || !changed" @click="saveNote">保存</button>
    </div>
    <p v-if="warning" class="notice">{{ warning }}</p>
    <p v-if="issue" class="form-error" role="alert">{{ issue }}</p>
    <textarea
      v-if="sourceMode"
      aria-label="Markdown 源码"
      :value="raw.replace(/\r\n/g, '\n')"
      spellcheck="false"
      @input="input"
    />
    <template v-else>
      <div class="strip tools" role="toolbar" aria-label="块格式" @mousedown.prevent>
        <button aria-label="加粗" @click="editor.chain().focus().toggleBold().run()">
          <b>B</b>
        </button>
        <button aria-label="斜体" @click="editor.chain().focus().toggleItalic().run()">
          <i>I</i>
        </button>
        <button aria-label="行内代码" @click="editor.chain().focus().toggleCode().run()">
          &lt;/&gt;
        </button>
        <button v-for="tool in tools" :key="tool" @click="command(tool)">{{ tool }}</button>
        <button @click="editor.chain().focus().undo().run()">撤销</button>
        <button @click="editor.chain().focus().redo().run()">重做</button>
      </div>
      <div class="strip">
        <button
          draggable="true"
          title="拖到目标段落上方或下方"
          @dragstart="drag"
          @dragend="dragging = undefined"
        >
          ⠿ 拖动当前块
        </button>
        <button @click="duplicate">复制块</button>
        <button @click="identify">标记引用块</button>
        <small>空行输入 / 插入块</small>
      </div>
      <div v-if="slash" class="strip menu" role="group" aria-label="插入块" @mousedown.prevent>
        <button v-for="tool in tools" :key="tool" @click="command(tool)">{{ tool }}</button>
      </div>
      <div
        @dragover.capture="dragging !== undefined && $event.preventDefault()"
        @drop.capture="drop"
      >
        <EditorContent :editor="editor" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.note {
  margin-top: 24px;
  border-top: 1px solid #dce5d5;
  min-width: 0;
}
.strip {
  display: flex;
  gap: 3px;
  align-items: center;
  flex-wrap: wrap;
  padding: 7px 0;
}
button {
  background: transparent;
  color: #345646;
  border: 0;
  padding: 5px 8px;
  font-size: 14px;
}
button:hover,
.tools {
  background: #eef3eb;
}
button.save {
  background: #28664c;
  color: white;
  padding: 5px 16px;
}
button.save:disabled {
  opacity: 0.55;
}
small {
  margin-left: auto;
  color: #627365;
}
.menu {
  background: white;
  border: 1px solid #ccd8cf;
  box-shadow: 0 6px 18px #23362915;
  border-radius: 8px;
}
textarea {
  resize: vertical;
  width: 100%;
  min-height: 55vh;
  padding: 16px;
  font:
    15px/1.75 Consolas,
    monospace;
  border: 1px solid #ccd8cf;
  border-radius: 8px;
}
:deep(.tiptap) {
  padding: 12px 4px;
  outline: none;
  overflow-x: auto;
  min-height: 45vh;
}
:deep(.tiptap [data-block-id]) {
  border-inline-start: 3px solid #8cac91;
  padding-inline-start: 10px;
}
:deep(.tiptap table) {
  border-collapse: collapse;
  width: 100%;
}
:deep(.tiptap td),
:deep(.tiptap th) {
  border: 1px solid #ccd8cf;
  padding: 5px;
  min-width: 50px;
}
:deep(.tiptap th) {
  background: #eef3eb;
}
:deep(.tiptap ul[data-type='taskList']) {
  list-style: none;
  padding-left: 6px;
}
:deep(.tiptap ul[data-type='taskList'] > li) {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
:deep(.tiptap .selectedCell) {
  background: #e1efdf;
}
</style>
