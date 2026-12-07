import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'

function matchApi(mode: string): Plugin {
  const routes = {
    '/api/match': async (request: Request, env: Record<string, string>) =>
      (
        (await server!.ssrLoadModule(
          '/server/match-handler.ts',
        )) as typeof import('./server/match-handler')
      ).handleMatchRequest(request, env),
    '/api/explain': async (request: Request, env: Record<string, string>) =>
      (
        (await server!.ssrLoadModule(
          '/server/explain-handler.ts',
        )) as typeof import('./server/explain-handler')
      ).handleExplainRequest(request, env),
  }
  let server: ViteDevServer | null = null
  return {
    name: 'match-api-dev',
    configureServer(devServer) {
      server = devServer
      const env = loadEnv(mode, process.cwd(), [
        'SUPABASE_',
        'GROQ_',
        'EXPLAIN_',
      ])
      for (const [path, handle] of Object.entries(routes))
        devServer.middlewares.use(path, async (req, res) => {
          try {
            const chunks: Buffer[] = []
            for await (const chunk of req) chunks.push(chunk as Buffer)
            const headers = new Headers()
            for (const [key, value] of Object.entries(req.headers))
              if (typeof value === 'string') headers.set(key, value)
            const url = new URL(
              req.originalUrl ?? path,
              `http://${req.headers.host ?? '127.0.0.1'}`,
            )
            const response = await handle(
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
            console.error(`Falha na API local ${path}:`, error)
            res.statusCode = 503
            res.end(JSON.stringify({ error: 'API indisponível.' }))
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
