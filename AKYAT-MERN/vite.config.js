import { defineConfig } from "vite";
// The UI can't be framed (clickjacking) or have its files sniffed as another type.
const headers = { "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" };
export default defineConfig({
  server: { port: 5180, strictPort: true, proxy: { "/api": "http://127.0.0.1:4100" }, headers },
  preview: { headers },
});
