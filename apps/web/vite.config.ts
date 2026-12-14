import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url));
  const environment = loadEnv(mode, envDir, '');
  return {
    plugins: [vue()],
    build: {
      rollupOptions: {
        input: {
          index: fileURLToPath(new URL('./index.html', import.meta.url)),
          personal: fileURLToPath(new URL('./personal.html', import.meta.url)),
        },
      },
    },
    envDir,
    // Only VITE_* variables are exposed to client code. DATABASE_URL stays private.
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: `http://127.0.0.1:${environment.API_PORT || 3000}` } },
    },
  };
});
