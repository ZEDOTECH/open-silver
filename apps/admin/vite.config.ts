import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
/** Path the admin is served under: `/` in development, `/admin/` behind the Docker proxy. */
function adminBase(value = '/') {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}
export default defineConfig(({ mode }) => ({
  base: adminBase(loadEnv(mode, process.cwd(), 'VITE_').VITE_ADMIN_BASE),
  plugins: [react()],
  server: { port: 5173 },
}));
