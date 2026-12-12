<script setup lang="ts">
import { onBeforeUnmount } from 'vue';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import type { EditorDocument } from '@pagegrove/contracts';

const props = defineProps<{ content: EditorDocument }>();
const emit = defineEmits<{ change: [document: EditorDocument] }>();

// Initial content only. Persisted page loading/remounting is the page feature's responsibility.
const editor = useEditor({
  extensions: [StarterKit],
  content: props.content,
  editorProps: {
    attributes: { 'aria-label': '文档正文', role: 'textbox', 'aria-multiline': 'true' },
  },
  onUpdate: ({ editor }) => emit('change', editor.getJSON() as EditorDocument),
});

onBeforeUnmount(() => editor.value?.destroy());
</script>

<template>
  <div v-if="editor" class="document-editor">
    <div class="editor-toolbar" role="group" aria-label="文字格式">
      <button
        class="secondary"
        :aria-pressed="editor.isActive('bold')"
        @click="editor.chain().focus().toggleBold().run()"
      >
        加粗
      </button>
      <button
        class="secondary"
        :aria-pressed="editor.isActive('heading', { level: 2 })"
        @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
      >
        标题
      </button>
      <button
        class="secondary"
        :aria-pressed="editor.isActive('bulletList')"
        @click="editor.chain().focus().toggleBulletList().run()"
      >
        列表
      </button>
      <button
        class="secondary"
        :disabled="!editor.can().undo()"
        @click="editor.chain().focus().undo().run()"
      >
        撤销
      </button>
      <button
        class="secondary"
        :disabled="!editor.can().redo()"
        @click="editor.chain().focus().redo().run()"
      >
        重做
      </button>
    </div>
    <EditorContent :editor="editor" />
  </div>
</template>
