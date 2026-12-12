<script setup lang="ts">
import type { EditorDocument } from '@pagegrove/contracts';
import DocumentEditor from '../features/editor/components/DocumentEditor.vue';

const initialContent: EditorDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '开始记录一个想法' }] },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: '这里是 Tiptap 编辑器预览。试着输入文字、创建列表，或撤销一次修改。',
        },
      ],
    },
  ],
};
</script>

<template>
  <section class="page">
    <p class="eyebrow">编辑器预览</p>
    <h1>让想法落在纸上。</h1>
    <p class="notice" role="note">这是临时预览，内容不会保存。刷新或离开页面会丢失编辑内容。</p>
    <DocumentEditor :content="initialContent" />
  </section>
</template>
