import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { acceptResult, databaseSchema, userIdSchema } from '../src/match-model.js'

export interface MatchServerEnv {
  SUPABASE_URL?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
}

const sessionSchema = z.string().uuid()
const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('send'),
    session: sessionSchema,
    from: userIdSchema,
    to: userIdSchema,
  }),
  z.object({
    action: z.literal('respond'),
    session: sessionSchema,
    inviteId: z.string().uuid(),
    actor: userIdSchema,
    status: z.enum(['accepted', 'rejected', 'cancelled']),
  }),
  z.object({ action: z.literal('reset'), session: sessionSchema }),
])

class RpcError extends Error {}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })

let cached: { url: string; key: string; client: SupabaseClient } | null = null
function client(env: MatchServerEnv) {
  const url = env.SUPABASE_URL
  const key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  if (cached?.url !== url || cached.key !== key)
    cached = {
      url,
      key,
      client: createClient(z.string().url().parse(url), key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    }
  return cached.client
}

async function rpc(
  supabase: SupabaseClient,
  name: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new RpcError(error.message)
  return data as unknown
}

const snapshot = async (supabase: SupabaseClient, session: string) =>
  databaseSchema.parse(
    await rpc(supabase, 'demo_match_snapshot', { p_session: session }),
  )

async function readBody(request: Request) {
  const text = await request.text()
  if (text.length > 16384) throw new SyntaxError('Corpo muito grande.')
  return JSON.parse(text) as unknown
}

export async function handleMatchRequest(
  request: Request,
  env: MatchServerEnv,
): Promise<Response> {
  const url = new URL(request.url)
  const origin = request.headers.get('origin')
  const host =
    request.headers.get('x-forwarded-host') ??
    request.headers.get('host') ??
    url.host
  if (origin && new URL(origin).host !== host)
    return json(403, { error: 'Origem não autorizada.' })
  if (request.headers.get('x-match-demo') !== '1')
    return json(403, { error: 'Requisição de demonstração inválida.' })
  const supabase = client(env)
  if (!supabase)
    return json(503, {
      error:
        'Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente do servidor.',
    })
  try {
    if (request.method === 'GET') {
      const session = sessionSchema.parse(url.searchParams.get('session'))
      return json(200, await snapshot(supabase, session))
    }
    if (request.method !== 'POST')
      return json(405, { error: 'Método não permitido.' })
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return json(415, { error: 'Envie JSON.' })
    const input = actionSchema.parse(await readBody(request))
    let inviteId: string | null = null
    if (input.action === 'send') {
      inviteId = z.string().uuid().parse(
        await rpc(supabase, 'demo_send_invite', {
          p_session: input.session,
          p_from: input.from,
          p_to: input.to,
        }),
      )
    } else if (input.action === 'respond') {
      const database = await snapshot(supabase, input.session)
      const invitation = database.invites.find((i) => i.id === input.inviteId)
      if (!invitation) return json(404, { error: 'Convite não encontrado.' })
      const result =
        input.status === 'accepted' ? acceptResult(database, invitation) : null
      inviteId = z.string().uuid().parse(
        await rpc(supabase, 'demo_respond_invite', {
          p_session: input.session,
          p_id: input.inviteId,
          p_actor: input.actor,
          p_status: input.status,
          p_match: result?.match ?? null,
          p_recommendations: result?.recommendations ?? [],
        }),
      )
    } else {
      await rpc(supabase, 'demo_reset_session', { p_session: input.session })
    }
    return json(200, {
      database: await snapshot(supabase, input.session),
      inviteId,
    })
  } catch (error) {
    if (error instanceof RpcError) return json(409, { error: error.message })
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return json(400, { error: 'Dados da requisição inválidos.' })
    console.error('Falha na API Match:', error)
    return json(503, {
      error:
        'Não foi possível processar a ação. Verifique a conexão Supabase do backend.',
    })
  }
}
