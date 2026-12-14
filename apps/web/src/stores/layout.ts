import { defineStore } from 'pinia';
import { ref } from 'vue';

// Pinia holds UI state. Remote entities belong in TanStack Query.
export const useLayoutStore = defineStore('layout', () => {
  const sidebarOpen = ref(true);
  const selectedWorkspaceId = ref<string | null>(null);
  const toggleSidebar = () => {
    sidebarOpen.value = !sidebarOpen.value;
  };
  return { sidebarOpen, selectedWorkspaceId, toggleSidebar };
});
