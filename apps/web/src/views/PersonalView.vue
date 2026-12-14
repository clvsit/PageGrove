<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { VaultAction, VaultEntry, VaultTree } from '@pagegrove/contracts';
import MarkdownEditor from '../features/editor/components/MarkdownEditor.vue';

const tree = ref<VaultTree>();
const selected = ref('');
const current = computed(() => tree.value?.entries.find((e) => e.path === selected.value));
const collapsed = ref(new Set<string>());
const source = ref<{ content: string; hash: string }>();
const dirty = ref(false);
function leave() {
  if (busy.value) return false;
  if (dirty.value && !window.confirm('当前笔记还未保存，确定放弃修改吗？')) return false;
  dirty.value = false;
  return true;
}
function unload(event: BeforeUnloadEvent) {
  if (dirty.value || busy.value) {
    event.preventDefault();
    event.returnValue = true;
  }
}
async function save(content: string) {
  if (!source.value || busy.value) throw Error('请等待当前操作完成');
  busy.value = true;
  try {
    const data = await request<{ hash: string; tree: VaultTree }>('page', {
      path: selected.value,
      hash: source.value.hash,
      content,
    });
    source.value.hash = data.hash;
    tree.value = data.tree;
    error.value = '';
  } finally {
    busy.value = false;
  }
}
const error = ref('');
const busy = ref(false);
const trash = ref(false);
const dialog = ref<HTMLDialogElement>();
const mode = ref<'新建页面' | '重命名' | '移动到' | '移入回收站'>('新建页面');
const name = ref('');
const parent = ref('');
const headers = {
  'x-pagegrove-session': document.querySelector<HTMLMetaElement>('meta[name="pagegrove-session"]')!
    .content,
};
const rows = computed(() => {
  const groups = new Map<string, VaultEntry[]>();
  for (const entry of tree.value?.entries ?? []) {
    const list = groups.get(entry.parent) ?? [];
    list.push(entry);
    groups.set(entry.parent, list);
  }
  const result: { entry: VaultEntry; depth: number }[] = [];
  function visit(path: string, depth: number) {
    for (const entry of groups.get(path) ?? []) {
      result.push({ entry, depth });
      if (entry.folder && !collapsed.value.has(entry.path)) visit(entry.path, depth + 1);
    }
  }
  visit('', 0);
  return result;
});
const siblings = computed(
  () => tree.value?.entries.filter((e) => e.parent === current.value?.parent) ?? [],
);
const destinations = computed(() =>
  tree.value?.entries.filter(
    (e) =>
      mode.value !== '移动到' ||
      (e.path !== selected.value && !e.path.startsWith(selected.value + '/')),
  ),
);
async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + url, {
    headers: { ...headers, 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
  });
  if (response.status === 403) throw Error('本机会话已失效，请刷新浏览器');
  const data = await response.json();
  if (!response.ok) throw Error(data.message || '读取失败');
  return data;
}
function report(e: unknown) {
  error.value =
    e instanceof Error && !(e instanceof TypeError)
      ? e.message
      : '无法连接本地服务，请检查服务是否运行';
}
let reading = 0;
async function select(path: string) {
  if (!leave()) return;
  const id = ++reading;
  selected.value = path;
  trash.value = false;
  source.value = undefined;
  error.value = '';
  if (!current.value?.file) return;
  try {
    const data = await request<{ content: string; hash: string }>(
      'page?path=' + encodeURIComponent(path),
    );
    if (id === reading) source.value = data;
  } catch (e) {
    if (id === reading) report(e);
  }
}
let scanning = false;
async function scan(force = false) {
  if (busy.value || scanning || dialog.value?.open) return;
  if (dirty.value) {
    if (force) error.value = '请先保存，或点击当前页面并确认放弃修改后重新加载';
    return;
  }
  scanning = true;
  const previous = tree.value;
  try {
    const next = await request<VaultTree>('tree' + (force ? '?refresh=1' : ''));
    if (previous !== tree.value || busy.value || dirty.value || dialog.value?.open) return;
    if (
      !force &&
      !trash.value &&
      source.value &&
      previous?.version !== next.version &&
      next.entries.some((e) => e.path === selected.value && e.file)
    ) {
      const id = reading;
      const disk = await request<{ content: string; hash: string }>(
        'page?path=' + encodeURIComponent(selected.value),
      );
      if (
        id !== reading ||
        dirty.value ||
        busy.value ||
        dialog.value?.open ||
        previous !== tree.value
      )
        return;
      tree.value = next;
      if (disk.hash !== source.value?.hash) {
        reading++;
        source.value = disk;
      }
      return;
    }
    tree.value = next;
    if (!trash.value && (force || previous?.version !== next.version)) {
      const match = current.value ?? next.entries.find((e) => e.file) ?? next.entries[0];
      await select(match?.path ?? '');
    }
  } catch (e) {
    report(e);
  } finally {
    scanning = false;
  }
}
function open(kind: typeof mode.value, location = '') {
  if (dirty.value || busy.value) {
    error.value = '请先保存当前页面，再管理文件';
    return;
  }
  mode.value = kind;
  parent.value = location;
  name.value = kind === '重命名' ? (current.value?.title ?? '') : '';
  error.value = '';
  dialog.value?.showModal();
}
async function change(action: VaultAction) {
  if (busy.value) return;
  if (dirty.value) {
    error.value = '请先保存当前页面，再管理文件';
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    const data = await request<{ tree: VaultTree; selected: string }>('change', {
      action,
      version: tree.value?.version,
    });
    tree.value = data.tree;
    dialog.value?.close();
    const parts = data.selected.split('/');
    while (parts.length > 1) {
      parts.pop();
      collapsed.value.delete(parts.join('/'));
    }
    busy.value = false;
    await select(data.selected);
  } catch (e) {
    report(e);
  } finally {
    busy.value = false;
  }
}
function submit() {
  const path = selected.value;
  switch (mode.value) {
    case '新建页面':
      return change({ kind: 'create', name: name.value, parent: parent.value });
    case '重命名':
      return change({ kind: 'rename', name: name.value, path });
    case '移动到':
      return change({ kind: 'move', parent: parent.value, path });
    default:
      return change({ kind: 'trash', path });
  }
}
let timer: number;
onMounted(() => {
  window.addEventListener('beforeunload', unload);
  void scan();
  timer = window.setInterval(() => {
    if (!document.hidden) void scan();
  }, 3000);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener('beforeunload', unload);
});
</script>

<template>
  <div class="vault">
    <aside>
      <div class="grove">
        <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="#28664c" />
          <path
            d="M16 25V12M16 17C8 17 7 12 7 8c6 0 9 3 9 9ZM16 21c7 0 9-5 9-10-7 0-9 4-9 10Z"
            stroke="white"
            stroke-width="1.8"
            stroke-linejoin="round"
          /></svg
        >PageGrove
      </div>
      <div class="library">
        <strong>{{ tree?.name || '本地知识库' }}</strong><button
          class="quiet"
          aria-label="重新扫描"
          title="重新扫描"
          @click="scan(true)"
        >
          ↻
        </button>
      </div>
      <button class="new" :disabled="!tree || busy" @click="open('新建页面')">＋ 新建页面</button>
      <nav aria-label="页面树">
        <div
          v-for="{ entry, depth } in rows"
          :key="entry.path"
          class="row"
          :class="{ chosen: !trash && selected === entry.path }"
          :style="{ paddingLeft: depth * 15 + 'px' }"
        >
          <button
            v-if="entry.folder"
            class="quiet toggle"
            :aria-label="(collapsed.has(entry.path) ? '展开' : '收起') + entry.title"
            :aria-expanded="!collapsed.has(entry.path)"
            @click="
              collapsed.has(entry.path) ? collapsed.delete(entry.path) : collapsed.add(entry.path)
            "
          >
            {{ collapsed.has(entry.path) ? '›' : '⌄' }}
          </button>
          <svg v-else width="24" height="16" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 2h8l4 4v12H4z M12 2v5h4M7 11h6M7 14h4" fill="none" stroke="currentColor" />
          </svg>
          <button class="quiet label" :title="entry.path" @click="select(entry.path)">
            {{ entry.title }} {{ entry.warning ? '⚠' : '' }}
          </button>
        </div>
      </nav>
      <button
        class="quiet bin"
        :class="{ chosen: trash }"
        @click="
          if (leave()) {
            trash = true;
            error = '';
          }
        "
      >
        回收站 · {{ tree?.trash.length ?? 0 }}
      </button>
    </aside>
    <main>
      <p v-if="error" role="alert" class="form-error">{{ error }}</p>
      <p v-for="warning in tree?.warnings" :key="warning" class="notice">{{ warning }}</p>
      <template v-if="trash">
        <h1>回收站</h1>
        <p v-if="!tree?.trash.length">回收站为空</p>
        <div v-for="item in tree?.trash" :key="item.path" class="library">
          <span>{{ item.original }}</span><button
            class="secondary"
            :disabled="busy"
            @click="change({ kind: 'restore', path: item.path })"
          >
            恢复
          </button>
        </div>
      </template>
      <template v-else-if="current">
        <div class="crumb">{{ tree?.name }} / {{ current.file || current.path }}</div>
        <h1>{{ current.title }}</h1>
        <div class="actions">
          <button class="secondary" @click="open('新建页面', selected)">＋ 子页面</button>
          <button class="secondary" @click="open('重命名')">重命名</button>
          <button class="secondary" @click="open('移动到')">移动到</button>
          <button
            v-for="direction in ['up', 'down'] as const"
            :key="direction"
            class="secondary"
            :disabled="busy || current === siblings[direction === 'up' ? 0 : siblings.length - 1]"
            @click="change({ kind: 'sort', path: selected, direction })"
          >
            {{ direction === 'up' ? '↑ 上移' : '↓ 下移' }}
          </button>
          <button class="quiet danger" @click="open('移入回收站')">移入回收站</button>
        </div>
        <p v-if="current.warning" class="notice">{{ current.warning }}</p>
        <template v-if="current.file">
          <MarkdownEditor
            v-if="source"
            :key="reading"
            :raw="source.content"
            :path="current.file"
            :save="save"
            :inert="busy && !dirty"
            @dirty="dirty = $event"
          />
        </template>
        <p v-else>这是一个文件夹，可在其中新建子页面。</p>
      </template>
      <template v-else-if="tree"
        ><h1>{{ tree.name }}</h1>
        <p>
          {{
            tree.entries.length
              ? '在页面树中选择笔记。'
              : '知识库还是空的。新建页面，或将 Markdown 文件放入此目录。'
          }}
        </p></template
      >
    </main>
    <dialog ref="dialog" @close="error = ''">
      <form class="form-stack" @submit.prevent="submit">
        <strong>{{ mode }}</strong>
        <label v-if="mode === '新建页面' || mode === '重命名'" class="field"
          >页面名称<input v-model="name" autofocus required maxlength="160"
        /></label>
        <label v-if="mode === '新建页面' || mode === '移动到'" class="field"
          >所在位置<select v-model="parent">
            <option value="">知识库根目录</option>
            <option v-for="option in destinations" :key="option.path" :value="option.path">
              {{ option.path }}
            </option>
          </select></label
        >
        <p v-if="mode === '移入回收站'">将「{{ current?.title }}」及其所有子文件移入回收站？</p>
        <p v-if="error" role="alert" class="form-error">{{ error }}</p>
        <div class="actions">
          <button type="button" class="secondary" @click="dialog?.close()">取消</button
          ><button :disabled="busy">确认</button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.vault {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  min-height: 100dvh;
  overflow-wrap: anywhere;
}
aside {
  display: flex;
  flex-direction: column;
  background: #f0f3ec;
  padding: 26px 18px 18px;
  border-right: 1px solid #dce5d5;
  height: 100dvh;
  position: sticky;
  top: 0;
  min-width: 0;
}
.grove,
.library,
.row,
.actions {
  display: flex;
  align-items: center;
}
.grove {
  gap: 10px;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.6px;
  color: #254b35;
  margin: 0 6px 32px;
}
.library {
  justify-content: space-between;
  margin: 0 6px 14px;
  gap: 10px;
}
nav {
  display: block;
  margin: 18px 0;
  overflow: auto;
  flex: 1;
}
button {
  font-size: 14px;
}
.quiet {
  background: none;
  border: 0;
  color: #345646;
  padding: 6px 8px;
}
.quiet:hover,
.row:hover {
  background: #e5ebdf;
}
.row,
.bin {
  border-radius: 6px;
  margin-bottom: 3px;
}
.chosen {
  background: #dfe8d8;
  font-weight: 600;
}
.toggle {
  width: 24px;
  padding: 0;
  font-size: 18px;
}
.label,
.bin {
  text-align: left;
}
.label {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
main {
  width: min(100%, 1000px);
  margin: 0 auto;
  padding: clamp(24px, 5vw, 72px);
}
.crumb,
.caption {
  color: #607565;
  font-size: 13px;
}
.crumb {
  margin-bottom: 30px;
}
.actions {
  gap: 8px;
  flex-wrap: wrap;
}
.danger {
  color: #9c3024;
}
.caption {
  border-top: 1px solid #dce5d5;
  padding-top: 22px;
  margin-top: 30px;
}
pre {
  white-space: pre-wrap;
  font:
    15px/1.85 Consolas,
    monospace;
}
dialog {
  width: min(420px, 92vw);
  border: 1px solid #ccd8cf;
  border-radius: 12px;
  padding: 28px;
  color: inherit;
}
dialog::backdrop {
  background: #192c2452;
}
form.form-stack {
  margin: 0;
}
form .actions {
  justify-content: flex-end;
}
@media (max-width: 760px) {
  .vault {
    display: block;
  }
  aside {
    position: static;
    height: auto;
    padding: 16px;
  }
  .grove {
    margin-bottom: 12px;
  }
  nav {
    max-height: 30dvh;
    flex: auto;
    margin: 10px 0;
  }
  main {
    padding: 22px 16px;
  }
}
</style>
