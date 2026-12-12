<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { useApiHealth } from '../features/health/use-api-health';

const { data, isPending, isError, isFetching, refetch } = useApiHealth();
</script>

<template>
  <section class="page">
    <p class="eyebrow">PAGEGROVE · 开发起点</p>
    <h1>为想法留一片生长的空间。</h1>
    <p class="lead">基础工程已就绪。从页面管理和可靠保存开始，逐步构建自己的知识空间。</p>
    <div class="cards">
      <article class="card">
        <h2>后端连接</h2>
        <p role="status" aria-live="polite">
          {{
            isPending
              ? '正在连接 API…'
              : isError
                ? 'API 暂时无法连接，请确认后端已启动。'
                : 'API 已连接'
          }}
        </p>
        <p v-if="data" class="muted">
          最近响应：{{ new Date(data.timestamp).toLocaleString('zh-CN') }}
        </p>
        <p class="muted">此处检查 API 进程。数据库就绪状态使用 /api/v1/health/ready 检查。</p>
        <button class="secondary" :disabled="isFetching" @click="refetch()">重新检查</button>
      </article>
      <article class="card">
        <h2>编辑器预览</h2>
        <p>体验段落、标题、列表和撤销，作为后续块编辑能力的基础。</p>
        <RouterLink class="button" to="/playground">打开编辑器</RouterLink>
      </article>
    </div>
    <p class="muted">
      当前尚未实现登录、页面管理和正文保存。开发顺序及验收条件见仓库 docs/development-plan.md。
    </p>
  </section>
</template>
