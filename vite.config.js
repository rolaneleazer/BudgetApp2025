import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const isPlaceholder = (v) =>
  !v || /your-(supabase-)?project|your-(supabase-)?(anon|service).*key|placeholder/i.test(v);

const resolvedPublicSupabaseUrl = !isPlaceholder(process.env.VITE_SUPABASE_URL)
  ? process.env.VITE_SUPABASE_URL.trim()
  : !isPlaceholder(process.env.SUPABASE_URL)
    ? process.env.SUPABASE_URL.trim()
    : undefined;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  define: resolvedPublicSupabaseUrl
    ? { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(resolvedPublicSupabaseUrl) }
    : undefined,
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    maxHeaderSize: 65536,
  }
})
