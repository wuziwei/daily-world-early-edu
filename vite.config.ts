import { defineConfig } from 'vite';

export default defineConfig({
  // 使用相对基准路径，确保无论部署在根域名或 GitHub Pages 子路径下资源均正常加载
  base: './',
  server: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (id.includes('/src/data/packs/')) {
            return 'catalog-packs';
          }
          return undefined;
        },
      },
    },
  },
});
