import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const { CAMPUS_HTTPS_CERT: cert, CAMPUS_HTTPS_KEY: key } = process.env;
if (Boolean(cert) !== Boolean(key)) throw new Error('Set both CAMPUS_HTTPS_CERT and CAMPUS_HTTPS_KEY to enable HTTPS.');
const https = cert && key ? { cert: readFileSync(cert), key: readFileSync(key) } : undefined;
const proxy = { '/api': 'http://127.0.0.1:8080' };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, https, proxy },
  preview: { port: 4173, strictPort: true, https, proxy },
});
