<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import {
  accountListResponseSchema,
  createAccountRequestSchema,
  userSummarySchema,
  type SiteRole,
} from '@pagegrove/contracts';
import { ApiError, apiGet, apiRequest, errorMessage } from '../lib/api-client';
import { queryClient } from '../lib/query-client';

const page = ref(1);
const list = useQuery({
  queryKey: ['admin', 'users', page],
  queryFn: async ({ signal }) =>
    accountListResponseSchema.parse(await apiGet(`/admin/users?page=${page.value}`, signal)),
});
const email = ref('');
const displayName = ref('');
const password = ref('');
const siteRole = ref<SiteRole>('user');
const pending = ref(false);
const error = ref('');
const success = ref('');
const fields = ref<Record<string, string>>({});

async function focusInvalidField() {
  await nextTick();
  const targets: Record<string, string> = {
    displayName: 'account-name',
    email: 'account-email',
    password: 'account-password',
    siteRole: 'account-role',
  };
  const key = Object.keys(fields.value).find((field) => targets[field]);
  if (key) document.getElementById(targets[key]!)?.focus();
}

async function create() {
  if (pending.value) return;
  fields.value = {};
  error.value = '';
  success.value = '';
  const parsed = createAccountRequestSchema.safeParse({
    email: email.value,
    displayName: displayName.value,
    password: password.value,
    siteRole: siteRole.value,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) fields.value[String(issue.path[0])] ??= issue.message;
    error.value = '请检查标出的输入项';
    await focusInvalidField();
    return;
  }
  pending.value = true;
  try {
    const account = userSummarySchema.parse(
      await apiRequest('/admin/users', { method: 'POST', body: JSON.stringify(parsed.data) }),
    );
    success.value = `已创建 ${account.displayName} 的账号及个人空间`;
    email.value = '';
    displayName.value = '';
    password.value = '';
    siteRole.value = 'user';
    page.value = 1;
    await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
  } catch (failure) {
    error.value = errorMessage(failure);
    if (failure instanceof ApiError) {
      fields.value = failure.fieldErrors;
      await focusInvalidField();
    }
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="page accounts-page">
    <h1>账号管理</h1>
    <p class="lead">创建账号后，系统会同时建立该用户的个人工作空间。</p>
    <div class="accounts-layout">
      <section class="account-create">
        <h2>创建账号</h2>
        <form class="form-stack" :aria-busy="pending" @submit.prevent="create">
          <div class="field">
            <label for="account-name">姓名</label
            ><input
              id="account-name"
              v-model="displayName"
              autocomplete="off"
              maxlength="80"
              required
              :disabled="pending"
              :aria-invalid="Boolean(fields.displayName)"
              aria-describedby="account-name-error"
            /><span v-if="fields.displayName" id="account-name-error" class="field-error">{{
              fields.displayName
            }}</span>
          </div>
          <div class="field">
            <label for="account-email">邮箱</label
            ><input
              id="account-email"
              v-model="email"
              type="email"
              autocomplete="off"
              maxlength="254"
              required
              :disabled="pending"
              :aria-invalid="Boolean(fields.email)"
              aria-describedby="account-email-error"
            /><span v-if="fields.email" id="account-email-error" class="field-error">{{
              fields.email
            }}</span>
          </div>
          <div class="field">
            <label for="account-password">初始密码</label
            ><input
              id="account-password"
              v-model="password"
              type="password"
              autocomplete="new-password"
              minlength="12"
              maxlength="128"
              required
              :disabled="pending"
              :aria-invalid="Boolean(fields.password)"
              aria-describedby="account-password-help account-password-error"
            /><span id="account-password-help" class="muted"
              >12—128 个字符，请通过安全渠道告知用户。</span
            ><span v-if="fields.password" id="account-password-error" class="field-error">{{
              fields.password
            }}</span>
          </div>
          <div class="field">
            <label for="account-role">站点角色</label
            ><select id="account-role" v-model="siteRole" :disabled="pending">
              <option value="user">普通用户</option>
              <option value="admin">站点管理员</option>
            </select>
          </div>
          <p v-if="siteRole === 'admin'" class="notice">
            站点管理员可以查看账号列表并创建其他账号。此角色不授予他人私有空间的访问权限。
          </p>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <p v-if="success" class="form-success" role="status">{{ success }}</p>
          <button type="submit" :disabled="pending">
            {{ pending ? '正在创建…' : '创建账号' }}
          </button>
        </form>
      </section>
      <section class="account-list">
        <h2>
          已有账号 <span v-if="list.data.value" class="muted">{{ list.data.value.total }} 位</span>
        </h2>
        <p v-if="list.isPending.value" role="status">正在加载账号…</p>
        <div v-else-if="list.isError.value">
          <p class="form-error" role="alert">{{ errorMessage(list.error.value) }}</p>
          <button class="secondary" @click="list.refetch()">重新加载</button>
        </div>
        <template v-else-if="list.data.value">
          <div class="table-scroll">
            <table>
              <caption class="sr-only">
                站点账号列表
              </caption>
              <thead>
                <tr>
                  <th scope="col">用户</th>
                  <th scope="col">站点角色</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="account in list.data.value.items" :key="account.id">
                  <td>
                    <strong>{{ account.displayName }}</strong><span class="account-email">{{
                      account.email
                    }}</span>
                  </td>
                  <td>{{ account.siteRole === 'admin' ? '站点管理员' : '普通用户' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="!list.data.value.items.length">这一页暂无账号。</p>
          <div class="pagination" aria-label="账号分页">
            <button
              class="secondary"
              :disabled="page === 1 || list.isFetching.value"
              @click="page--"
            >
              上一页</button
            ><span>第 {{ page }} 页</span
            ><button
              class="secondary"
              :disabled="
                page * list.data.value.pageSize >= list.data.value.total || list.isFetching.value
              "
              @click="page++"
            >
              下一页
            </button>
          </div>
        </template>
      </section>
    </div>
  </section>
</template>
