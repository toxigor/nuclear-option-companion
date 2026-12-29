import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { alias: { vue: 'vue/dist/vue.esm-bundler.js' } },
  server: {
    proxy: {
      '/stream': {
        // WebSocket Origin is the HTTP page's origin. Rewrite it only for
        // the local dev page. Never proxy the plugin's settings endpoint.
        target: 'http://127.0.0.1:8788', ws: true, changeOrigin: true, rewriteWsOrigin: true,
        bypass(req) {
          const host = req.headers.host ?? ''
          if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host) || req.headers.origin !== 'http://' + host) return false
        }
      }
    }
  }
})
