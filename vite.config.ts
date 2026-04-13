import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            // Core React
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            // Charts
            'vendor-charts': ['recharts'],
            // Drag & drop (Kanban)
            'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
            // Flow builder (XY Flow)
            'vendor-flow': ['@xyflow/react'],
            // Icons
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
    server: {
      hmr: true,
      watch: {
        ignored: [
          '**/*.db',
          '**/*.db-journal',
          '**/*.db-shm',
          '**/*.db-wal',
          '**/sellia.db*'
        ],
      },
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
      },
    },
  };
});
