<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
import { useLayoutStore } from './stores/layout';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { logout, sessionOptions } from './features/auth/auth-api';
import { workspacesOptions } from './features/workspaces/workspaces-api';
import { errorMessage } from './lib/api-client';

const layout = useLayoutStore();
const route = useRoute();
const router = useRouter();
const session = useQuery({ ...sessionOptions, enabled: computed(() => !route.meta.public) });
const spaces = useQuery({
  ...workspacesOptions,
  enabled: computed(() => Boolean(session.data.value) && !route.meta.public),
});
const selected = computed(() => {
  const id =
    typeof route.params.workspaceId === 'string'
      ? route.params.workspaceId
      : layout.selectedWorkspaceId;
  return (
    spaces.data.value?.find((space) => space.id === id)?.id ?? spaces.data.value?.[0]?.id ?? ''
  );
});
const leaving = ref(false);
const logoutError = ref('');
async function leave() {
  leaving.value = true;
  logoutError.value = '';
  try {
    await logout();
    layout.selectedWorkspaceId = null;
    await router.replace('/login');
  } catch (error) {
    logoutError.value = errorMessage(error);
  } finally {
    leaving.value = false;
  }
}
function selectSpace(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  layout.selectedWorkspaceId = id;
  void router.push(`/workspaces/${id}`);
}
</script>

<template>
  <RouterView v-if="route.meta.public" />
  <div v-else class="app-shell" :class="{ 'sidebar-hidden': !layout.sidebarOpen }">
    <aside v-if="layout.sidebarOpen" id="sidebar" class="sidebar">
      <RouterLink class="brand" to="/">PageGrove <span>笔记，从这里生长</span></RouterLink>
      <div class="space-picker">
        <label for="current-workspace">工作空间</label
        ><select
          v-if="spaces.data.value?.length"
          id="current-workspace"
          :value="selected"
          @change="selectSpace"
        >
          <option v-for="space in spaces.data.value" :key="space.id" :value="space.id">
            {{ space.name }}
          </option>
        </select>
        <p v-else-if="spaces.isError.value" class="form-error">
          空间加载失败 <button class="secondary" @click="spaces.refetch()">重试</button>
        </p>
        <p v-else class="muted">{{ spaces.isPending.value ? '正在加载…' : '暂无可访问空间' }}</p>
      </div>
      <nav aria-label="主导航">
        <RouterLink to="/" exact-active-class="active">工作台</RouterLink>
        <RouterLink to="/playground" active-class="active">编辑器预览</RouterLink>
        <RouterLink
          v-if="session.data.value?.user.siteRole === 'admin'"
          to="/admin/users"
          active-class="active"
          >账号管理</RouterLink
        >
      </nav>
      <p class="sidebar-note">页面树将在下一阶段接入</p>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <button
          class="secondary"
          :aria-expanded="layout.sidebarOpen"
          aria-controls="sidebar"
          @click="layout.toggleSidebar"
        >
          {{ layout.sidebarOpen ? '收起导航' : '展开导航' }}
        </button>
        <span class="user-label">{{ session.data.value?.user.displayName }}</span>
        <button class="secondary" :disabled="leaving" @click="leave">
          {{ leaving ? '正在退出…' : '退出登录' }}
        </button>
        <p v-if="logoutError" class="form-error" role="alert">{{ logoutError }}</p>
      </header>
      <main id="main-content"><RouterView /></main>
    </div>
  </div>
</template>
