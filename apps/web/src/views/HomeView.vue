<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { workspaceSummarySchema } from '@pagegrove/contracts';
import { workspacesOptions } from '../features/workspaces/workspaces-api';
import { apiGet, apiRequest, errorMessage } from '../lib/api-client';
import { queryClient } from '../lib/query-client';
import { useLayoutStore } from '../stores/layout';

const route = useRoute();
const layout = useLayoutStore();
const spaces = useQuery(workspacesOptions);
const workspaceId = computed(() =>
  typeof route.params.workspaceId === 'string'
    ? route.params.workspaceId
    : layout.selectedWorkspaceId || spaces.data.value?.[0]?.id || '',
);
const space = useQuery({
  queryKey: computed(() => ['workspaces', 'detail', workspaceId.value]),
  enabled: computed(() => Boolean(workspaceId.value)),
  retry: false,
  queryFn: async ({ signal }) =>
    workspaceSummarySchema.parse(await apiGet(`/workspaces/${workspaceId.value}`, signal)),
});
const name = ref('');
const pending = ref(false);
const error = ref('');
const success = ref('');
const roles = { owner: '所有者', admin: '管理员', member: '成员' };
watch(
  space.data,
  (value) => {
    if (value) {
      name.value = value.name;
      layout.selectedWorkspaceId = value.id;
    }
    error.value = '';
    success.value = '';
  },
  { immediate: true },
);

async function rename() {
  if (!space.data.value || pending.value) return;
  const targetId = space.data.value.id;
  pending.value = true;
  error.value = '';
  success.value = '';
  try {
    await apiRequest(`/workspaces/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: name.value }),
    });
    await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    if (workspaceId.value === targetId) success.value = '空间名称已更新';
  } catch (failure) {
    if (workspaceId.value === targetId) error.value = errorMessage(failure);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="page">
    <template v-if="spaces.isError.value || space.isError.value">
      <h1>暂时无法打开空间</h1>
      <p class="form-error" role="alert">
        {{ errorMessage(space.error.value || spaces.error.value) }}
      </p>
      <button
        class="secondary"
        @click="
          spaces.refetch();
          space.refetch();
        "
      >
        重新加载
      </button>
    </template>
    <p v-else-if="spaces.isPending.value || (workspaceId && space.isPending.value)" role="status">
      正在加载工作空间…
    </p>
    <template v-else-if="space.data.value">
      <h1 class="workspace-title">{{ space.data.value.name }}</h1>
      <p class="lead">你的工作空间已就绪。当前身份：{{ roles[space.data.value.role] }}。</p>
      <section v-if="space.data.value.role !== 'member'" class="settings-section">
        <h2>空间名称</h2>
        <form class="inline-form" :aria-busy="pending" @submit.prevent="rename">
          <div class="field">
            <label for="workspace-name">名称</label
            ><input
              id="workspace-name"
              v-model="name"
              maxlength="80"
              required
              :disabled="pending"
            />
          </div>
          <button :disabled="pending || name.trim() === space.data.value.name">
            {{ pending ? '正在保存…' : '保存名称' }}
          </button>
        </form>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-if="success" class="form-success" role="status">{{ success }}</p>
      </section>
      <section class="settings-section">
        <h2>开始编辑</h2>
        <p>页面管理将在下一阶段加入。现在可以体验编辑器，预览内容不会保存。</p>
        <RouterLink class="button" to="/playground">打开编辑器预览</RouterLink>
      </section>
    </template>
    <template v-else
      ><h1>暂时没有可访问的工作空间</h1>
      <p>请联系管理员检查你的成员权限。</p></template
    >
  </section>
</template>
