import { defineConfig } from 'vite';

// 将 three.js 拆为 core / 渲染器 / addons，并把后处理插件单独成包，
// 使每个 chunk 都在 Vite 的 500 kB 告警线以下（不靠调高 chunkSizeWarningLimit 掩盖）。
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/\/three\/examples\/jsm\/(postprocessing|shaders)\//.test(id)) return 'postprocessing';
          if (/\/node_modules\/three\/build\/three\.core(\.min)?\.js$/.test(id)) return 'three-core';
          if (/\/node_modules\/three\/build\//.test(id)) return 'three';
          if (/\/node_modules\/three\//.test(id)) return 'three-addons';
          return undefined;
        },
      },
    },
  },
});
