<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { loginRequestSchema } from '@pagegrove/contracts';
import { login, safeReturnTo } from '../features/auth/auth-api';
import { errorMessage } from '../lib/api-client';

const route = useRoute();
const router = useRouter();
const email = ref('');
const password = ref('');
const pending = ref(false);
const error = ref('');
const visible = ref(false);

async function submit() {
  if (pending.value) return;
  error.value = '';
  const parsed = loginRequestSchema.safeParse({ email: email.value, password: password.value });
  if (!parsed.success) {
    error.value = '请输入有效的邮箱与密码';
    return;
  }
  pending.value = true;
  try {
    await login(parsed.data);
    password.value = '';
    await router.replace(safeReturnTo(route.query.redirect));
  } catch (failure) {
    error.value = errorMessage(failure);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <main class="auth-page">
    <div class="auth-form">
      <p class="brand">PageGrove</p>
      <h1>登录你的知识空间</h1>
      <p class="muted">使用管理员为你创建的账号登录。</p>
      <p v-if="route.query.reason === 'expired'" class="notice" role="status">
        登录已失效，请重新登录。
      </p>
      <form class="form-stack" :aria-busy="pending" @submit.prevent="submit">
        <div class="field">
          <label for="login-email">邮箱</label
          ><input
            id="login-email"
            v-model="email"
            type="email"
            name="email"
            autocomplete="username"
            inputmode="email"
            maxlength="254"
            required
            :disabled="pending"
          />
        </div>
        <div class="field">
          <label for="login-password">密码</label
          ><input
            id="login-password"
            v-model="password"
            :type="visible ? 'text' : 'password'"
            name="password"
            autocomplete="current-password"
            maxlength="128"
            required
            :disabled="pending"
          />
        </div>
        <label class="checkbox-label"><input v-model="visible" type="checkbox" />显示密码</label>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <button type="submit" :disabled="pending">{{ pending ? '正在登录…' : '登录' }}</button>
      </form>
      <p class="muted auth-help">暂不开放自助注册。如需账号或忘记密码，请联系站点管理员。</p>
    </div>
  </main>
</template>
