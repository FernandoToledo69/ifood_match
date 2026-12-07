import { z } from 'zod'
import { userIdSchema, seedDatabase } from '../src/match-model.js'
import {
  buildExplanationFacts,
  buildExplanationPrompt,
  fallbackExplanation,
  validateExplanation,
  type MatchExplanation,
} from '../src/match-explain.js'

export interface ExplainServerEnv {
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
  EXPLAIN_AI_MAX_CALLS_PER_MINUTE?: string
}

const DEFAULT_MODEL = 'openai/gpt-oss-20b'
const TIMEOUT_MS = 6000
const DEFAULT_MAX_CALLS_PER_MINUTE = 10
const AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const FAILURE_CACHE_TTL_MS = 60 * 1000

// Proteção de cota: os fatos são determinísticos, então o mesmo prompt
// reaproveita a resposta e só chamadas novas consomem o limite por minuto.
// Fica em memória (por instância serverless); em produção, usar Redis/KV.
const responseCache = new Map<
  string,
  { explanation: MatchExplanation; expiresAt: number }
>()
let recentAiCalls: number[] = []

export function resetExplainGuards() {
  responseCache.clear()
  recentAiCalls = []
}

function takeAiCallSlot(env: ExplainServerEnv, now: number) {
  const limit =
    Number(env.EXPLAIN_AI_MAX_CALLS_PER_MINUTE) || DEFAULT_MAX_CALLS_PER_MINUTE
  recentAiCalls = recentAiCalls.filter((time) => now - time < 60_000)
  if (recentAiCalls.length >= limit) return false
  recentAiCalls.push(now)
  return true
}

const bodySchema = z
  .object({ first: userIdSchema, second: userIdSchema })
  .refine((body) => body.first !== body.second)

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })

async function askGroq(prompt: string, env: ExplainServerEnv) {
  const response = await fetch(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.GROQ_MODEL || DEFAULT_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.4,
        max_tokens: 300,
        reasoning_effort: 'low',
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  )
  if (!response.ok) throw new Error(`Groq respondeu ${response.status}`)
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  return data.choices?.[0]?.message?.content ?? ''
}

export async function handleExplainRequest(
  request: Request,
  env: ExplainServerEnv,
): Promise<Response> {
  if (request.method !== 'POST')
    return json(405, { error: 'Método não suportado.' })
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json(400, { error: 'Dados inválidos.' })

  // Os fatos são recalculados no servidor a partir dos dados fictícios;
  // o cliente não envia texto livre para o prompt.
  const facts = buildExplanationFacts(
    parsed.data.first,
    parsed.data.second,
    seedDatabase(),
  )
  if (!facts) return json(404, { error: 'Sem restaurante recomendado.' })

  const fallback: MatchExplanation = {
    text: fallbackExplanation(facts),
    source: 'fallback',
  }
  if (!env.GROQ_API_KEY) return json(200, fallback)

  const prompt = buildExplanationPrompt(facts)
  const now = Date.now()
  const cached = responseCache.get(prompt)
  if (cached && cached.expiresAt > now) return json(200, cached.explanation)
  if (!takeAiCallSlot(env, now)) {
    console.warn('Limite de chamadas à IA atingido; usando fallback.')
    return json(200, fallback)
  }

  const remember = (explanation: MatchExplanation, ttl: number) => {
    responseCache.set(prompt, { explanation, expiresAt: now + ttl })
    return json(200, explanation)
  }
  try {
    const text = validateExplanation(await askGroq(prompt, env), facts)
    if (!text) {
      console.warn('Explicação da IA reprovada na validação; usando fallback.')
      return remember(fallback, FAILURE_CACHE_TTL_MS)
    }
    return remember({ text, source: 'ai' }, AI_CACHE_TTL_MS)
  } catch (error) {
    console.warn('Falha ao gerar explicação com IA; usando fallback.', error)
    return remember(fallback, FAILURE_CACHE_TTL_MS)
  }
}
