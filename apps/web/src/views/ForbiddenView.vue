<script setup lang="ts">
import { RouterLink } from 'vue-router';
</script>
<template>
  <section class="page">
    <h1>你没有访问此页面的权限</h1>
    <p>账号管理仅对站点管理员开放。</p>
    <RouterLink to="/">返回工作空间</RouterLink>
  </section>
</template>
