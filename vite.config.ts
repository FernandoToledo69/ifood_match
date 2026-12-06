import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function matchApi(mode: string): Plugin {
  return {
    name: 'match-api-dev',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), 'SUPABASE_')
      server.middlewares.use('/api/match', async (req, res) => {
        try {
          const { handleMatchRequest } = (await server.ssrLoadModule(
            '/server/match-handler.ts',
          )) as typeof import('./server/match-handler')
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const headers = new Headers()
          for (const [key, value] of Object.entries(req.headers))
            if (typeof value === 'string') headers.set(key, value)
          const url = new URL(
            req.originalUrl ?? '/api/match',
            `http://${req.headers.host ?? '127.0.0.1'}`,
          )
          const response = await handleMatchRequest(
            new Request(url, {
              method: req.method,
              headers,
              body:
                req.method === 'GET' || req.method === 'HEAD'
                  ? undefined
                  : Buffer.concat(chunks),
            }),
            env,
          )
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          console.error('Falha na API Match local:', error)
          res.statusCode = 503
          res.end(JSON.stringify({ error: 'API Match indisponível.' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), matchApi(mode)],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
    env: { VITE_MATCH_PROVIDER: 'local' },
  },
}))
