<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
import { useLayoutStore } from './stores/layout';

const layout = useLayoutStore();
</script>

<template>
  <div class="app-shell" :class="{ 'sidebar-hidden': !layout.sidebarOpen }">
    <aside v-if="layout.sidebarOpen" id="sidebar" class="sidebar">
      <RouterLink class="brand" to="/">PageGrove <span>笔记，从这里生长</span></RouterLink>
      <nav aria-label="主导航">
        <RouterLink to="/" exact-active-class="active">工作台</RouterLink>
        <RouterLink to="/playground" active-class="active">编辑器预览</RouterLink>
      </nav>
      <p class="sidebar-note">开发基础工程<br />页面树将在后续阶段接入</p>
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
        <span>PageGrove / 开发工作区</span>
      </header>
      <main id="main-content"><RouterView /></main>
    </div>
  </div>
</template>
