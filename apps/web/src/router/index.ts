import { createRouter, createWebHistory } from 'vue-router';
import { sessionOptions } from '../features/auth/auth-api';
import { queryClient } from '../lib/query-client';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      meta: { public: true },
      component: () => import('../views/LoginView.vue'),
    },
    {
      path: '/connection-error',
      name: 'connection-error',
      meta: { public: true },
      component: () => import('../views/ConnectionErrorView.vue'),
    },
    { path: '/', name: 'home', component: () => import('../views/HomeView.vue') },
    {
      path: '/workspaces/:workspaceId',
      name: 'workspace',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/admin/users',
      name: 'admin-users',
      meta: { admin: true },
      component: () => import('../views/AccountsView.vue'),
    },
    {
      path: '/forbidden',
      name: 'forbidden',
      component: () => import('../views/ForbiddenView.vue'),
    },
    {
      path: '/playground',
      name: 'playground',
      component: () => import('../views/PlaygroundView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
});

router.beforeEach(async (to) => {
  if (to.name === 'connection-error') return true;
  try {
    const session = await queryClient.fetchQuery(sessionOptions);
    if (!session && !to.meta.public) return { name: 'login', query: { redirect: to.fullPath } };
    if (session && to.name === 'login') return { name: 'home' };
    if (to.meta.admin && session?.user.siteRole !== 'admin') return { name: 'forbidden' };
    return true;
  } catch {
    // Login stays reachable so connection failures can be retried in place.
    if (to.name === 'login') return true;
    return { name: 'connection-error', query: { redirect: to.fullPath } };
  }
});
