import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'web', plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: {
      three: ['three'],
      workbench: ['@momo/workbench/react', '@momo/workbench/dock', '@momo/workbench/appearance'],
    } } },
  },
});
