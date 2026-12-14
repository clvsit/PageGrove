import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { queryClient } from './lib/query-client';
import App from './App.vue';
import { router } from './router';
import './styles.css';

const app = createApp(App);
app.use(createPinia());
app.use(VueQueryPlugin, { queryClient });
window.addEventListener('pagegrove:unauthorized', () => {
  const redirect = router.currentRoute.value.fullPath;
  void queryClient.cancelQueries().then(() => {
    queryClient.clear();
    if (router.currentRoute.value.name !== 'login')
      void router.replace({ name: 'login', query: { redirect, reason: 'expired' } });
  });
});
app.use(router);
app.mount('#app');
