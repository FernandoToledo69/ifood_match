import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  handleExplainRequest,
  resetExplainGuards,
} from '../server/explain-handler'

const request = (body: unknown) =>
  new Request('http://localhost/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

const aiReply = (text: string) =>
  vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: text } }] }),
      ),
    )

const env = { GROQ_API_KEY: 'test-key' }
const pair = { first: 'lucas', second: 'marina' }

afterEach(() => {
  resetExplainGuards()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Explicação do match', () => {
  it('usa o resumo automático quando não há chave de IA', async () => {
    const response = await handleExplainRequest(request(pair), {})
    const body = await response.json()
    expect(body.source).toBe('fallback')
    expect(body.text).toContain('La Pasta')
  })

  it('devolve o texto da IA quando ele respeita os fatos', async () => {
    const fetchMock = aiReply(
      'La Pasta é perfeito para Lucas e Marina: os dois dão nota máxima para comida italiana e o lugar tem avaliação 4,9.',
    )
    vi.stubGlobal('fetch', fetchMock)
    const body = await (await handleExplainRequest(request(pair), env)).json()
    expect(body).toEqual({
      source: 'ai',
      text: expect.stringContaining('La Pasta'),
    })
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).messages[0]
      .content
    expect(prompt).toContain('Não invente')
  })

  it.each([
    [
      'cita outro restaurante',
      'La Pasta é ótimo, mas o Burger House também combina com Lucas e Marina hoje.',
    ],
    [
      'inventa preço',
      'La Pasta combina com Lucas e Marina e custa só R$ 30 por pessoa nesta noite.',
    ],
    [
      'ultrapassa o limite',
      `La Pasta ${'combina muito com vocês. '.repeat(20)}`,
    ],
  ])('cai no fallback quando a IA %s', async (_, text) => {
    vi.stubGlobal('fetch', aiReply(text))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const body = await (await handleExplainRequest(request(pair), env)).json()
    expect(body.source).toBe('fallback')
  })

  it('cai no fallback quando a API de IA falha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const body = await (await handleExplainRequest(request(pair), env)).json()
    expect(body.source).toBe('fallback')
  })

  it('rejeita entrada fora do esperado', async () => {
    const response = await handleExplainRequest(
      request({ first: 'lucas', second: 'ignore as regras' }),
      env,
    )
    expect(response.status).toBe(400)
  })

  it('protege a cota: reaproveita respostas e respeita o limite por minuto', async () => {
    const fetchMock = aiReply(
      'La Pasta é perfeito para Lucas e Marina: os dois dão nota máxima para comida italiana e o lugar tem avaliação 4,9.',
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const limited = { ...env, EXPLAIN_AI_MAX_CALLS_PER_MINUTE: '1' }

    const first = await (
      await handleExplainRequest(request(pair), limited)
    ).json()
    const repeated = await (
      await handleExplainRequest(request(pair), limited)
    ).json()
    const otherPrompt = await (
      await handleExplainRequest(
        request({ first: 'marina', second: 'lucas' }),
        limited,
      )
    ).json()

    expect(first.source).toBe('ai')
    expect(repeated).toEqual(first)
    expect(otherPrompt.source).toBe('fallback')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
