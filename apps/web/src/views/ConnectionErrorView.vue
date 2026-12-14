<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { queryClient } from '../lib/query-client';
import { sessionOptions, safeReturnTo } from '../features/auth/auth-api';
const route = useRoute();
const router = useRouter();
const pending = ref(false);
async function retry() {
  pending.value = true;
  await queryClient.invalidateQueries({ queryKey: sessionOptions.queryKey });
  await router.replace(safeReturnTo(route.query.redirect));
  pending.value = false;
}
</script>
<template>
  <main class="auth-page">
    <section class="auth-form">
      <p class="brand">PageGrove</p>
      <h1>暂时无法连接服务</h1>
      <p>请检查网络或确认后端已启动，再重新连接。</p>
      <button :disabled="pending" @click="retry">{{ pending ? '正在连接…' : '重新连接' }}</button>
    </section>
  </main>
</template>
