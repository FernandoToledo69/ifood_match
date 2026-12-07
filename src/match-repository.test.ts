import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMatchResult, seedDatabase } from './match-model'
import {
  createHttpMatchRepository,
  createLocalMatchRepository,
  getDemoSession,
  MATCH_STORAGE_KEY,
  respondLocalInvite,
  sendLocalInvite,
} from './match-repository'

class MemoryStorage implements Storage {
  values = new Map<string, string>()
  get length() {
    return this.values.size
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  clear() {
    this.values.clear()
  }
}
const subscriptions: (() => void)[] = []
afterEach(() => {
  subscriptions.splice(0).forEach((stop) => stop())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Match persistente', () => {
  it('salva pending, notifica outro repositório e persiste accepted com um único resultado', async () => {
    const storage = new MemoryStorage()
    const lucas = createLocalMatchRepository(storage)
    const marina = createLocalMatchRepository(storage)
    const changed = vi.fn()
    subscriptions.push(marina.subscribe(changed))
    const [first, duplicate] = await Promise.all([
      lucas.sendInvite('lucas', 'marina'),
      lucas.sendInvite('lucas', 'marina'),
    ])
    expect(first.id).toBe(duplicate.id)
    expect(marina.getSnapshot().data?.invites).toHaveLength(1)
    expect(marina.getSnapshot().data?.invites[0].status).toBe('pending')
    expect(changed).toHaveBeenCalled()
    await marina.respond(first.id, 'marina', 'accepted')
    await marina.respond(first.id, 'marina', 'accepted')
    const restored = createLocalMatchRepository(storage).getSnapshot().data!
    expect(restored.invites[0].status).toBe('accepted')
    expect(restored.matches).toHaveLength(1)
    expect(restored.matches[0].compatibility).toBe(92)
    expect(restored.recommendations).toHaveLength(3)
    expect(
      restored.recommendations.every((r) =>
        /Lucas: \d\/5 e Marina: \d\/5/.test(r.reason),
      ),
    ).toBe(true)
  })
  it('impede autoconvite, respostas pelo remetente e a reversão de um aceite', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const repository = createLocalMatchRepository(new MemoryStorage())
    await expect(repository.sendInvite('lucas', 'lucas')).rejects.toThrow(
      'próprio perfil',
    )
    const invitation = await repository.sendInvite('lucas', 'marina')
    await expect(
      repository.respond(invitation.id, 'lucas', 'accepted'),
    ).rejects.toThrow('perfil responsável')
    await repository.respond(invitation.id, 'marina', 'accepted')
    await expect(
      repository.respond(invitation.id, 'marina', 'rejected'),
    ).rejects.toThrow('já foi respondido')
    expect(repository.getSnapshot().data?.invites[0].status).toBe('accepted')
  })
  it('salva rejected e cancelled sem gerar matches ou recomendações', async () => {
    const repository = createLocalMatchRepository(new MemoryStorage())
    const rejected = await repository.sendInvite('lucas', 'marina')
    await repository.respond(rejected.id, 'marina', 'rejected')
    const cancelled = await repository.sendInvite('lucas', 'marina')
    await repository.respond(cancelled.id, 'lucas', 'cancelled')
    expect(repository.getSnapshot().data?.invites.map((i) => i.status)).toEqual(
      ['rejected', 'cancelled'],
    )
    expect(repository.getSnapshot().data?.matches).toEqual([])
    expect(repository.getSnapshot().data?.recommendations).toEqual([])
  })
  it('expõe falha de persistência sem salvar um aceite apenas em memória', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const storage = new MemoryStorage()
    const repository = createLocalMatchRepository(storage)
    const invitation = await repository.sendInvite('lucas', 'marina')
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('Sem espaço para salvar')
    })
    await expect(
      repository.respond(invitation.id, 'marina', 'accepted'),
    ).rejects.toThrow('Sem espaço')
    expect(repository.getSnapshot().error).toContain('Sem espaço')
    const persisted = JSON.parse(storage.getItem(MATCH_STORAGE_KEY)!)
    expect(persisted.invites[0].status).toBe('pending')
    expect(persisted.matches).toHaveLength(0)
  })
  it('rejeita dados corrompidos recebidos por storage e só restaura por ação explícita', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const storage = new MemoryStorage()
    const repository = createLocalMatchRepository(storage)
    subscriptions.push(repository.subscribe(() => {}))
    storage.setItem(MATCH_STORAGE_KEY, '{"invalido":true}')
    window.dispatchEvent(
      new StorageEvent('storage', { key: MATCH_STORAGE_KEY }),
    )
    expect(repository.getSnapshot().data).toBeNull()
    expect(repository.getSnapshot().error).toContain('Dados locais inválidos')
    expect(storage.getItem(MATCH_STORAGE_KEY)).toBe('{"invalido":true}')
    repository.reset?.()
    expect(repository.getSnapshot().data?.preferences).toHaveLength(10)
  })
  it('expõe armazenamento bloqueado sem interromper a inicialização da interface', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const blocked = vi
      .spyOn(window, 'localStorage', 'get')
      .mockImplementation(() => {
        throw new Error('Armazenamento bloqueado')
      })
    const repository = createLocalMatchRepository()
    blocked.mockRestore()
    expect(repository.getSnapshot().data).toBeNull()
    expect(repository.getSnapshot().error).toBe('Armazenamento bloqueado')
    repository.retry()
    expect(repository.getSnapshot().data?.preferences).toHaveLength(10)
  })
  it('calcula limites, simetria, contribuição das avaliações e apenas gostos compartilhados', () => {
    const database = seedDatabase()
    const result = getMatchResult('lucas', 'marina', database)
    expect([
      result.similarity,
      result.mutualPreference,
      Math.round(result.restaurantQuality),
      result.compatibility,
    ]).toEqual([95, 80, 96, 92])
    expect(getMatchResult('marina', 'lucas', database).compatibility).toBe(
      result.compatibility,
    )
    expect(result.shared).toEqual([
      'Italiana',
      'Japonesa',
      'Hambúrguer',
      'Nordestina',
    ])
    database.restaurants.forEach((r) => {
      r.rating = 0
    })
    expect(getMatchResult('lucas', 'marina', database).compatibility).toBe(83)
    database.preferences.forEach((p) => {
      p.rating = 1
    })
    expect(getMatchResult('lucas', 'marina', database).recommendations).toEqual(
      [],
    )
    expect(getMatchResult('lucas', 'marina', database).compatibility).toBe(0)
    database.preferences.forEach((p) => {
      p.rating = 5
    })
    database.restaurants.forEach((r) => {
      r.rating = 5
    })
    expect(getMatchResult('lucas', 'marina', database).compatibility).toBe(100)
  })
})

const SESSION = '0b6f9a4e-2c3d-4e5f-8a9b-1c2d3e4f5a6b'
it('consulta o backend por sessão em polling e envia ações sem expor chaves', async () => {
  vi.useFakeTimers()
  const database = seedDatabase()
  const responses: unknown[] = [database]
  const fetchMock = vi.fn(
    async (..._args: unknown[]) =>
      new Response(JSON.stringify(responses.shift() ?? database), {
        status: 200,
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  const repository = createHttpMatchRepository({
    session: SESSION,
    intervalMs: 1000,
  })
  subscriptions.push(repository.subscribe(() => {}))
  await vi.waitFor(() => expect(repository.getSnapshot().data).not.toBeNull())
  expect(fetchMock.mock.calls[0]).toEqual([
    `/api/match?session=${SESSION}`,
    {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Match-Demo': '1' },
    },
  ])
  const updated = seedDatabase()
  const invitation = sendLocalInvite(updated, 'lucas', 'marina')
  respondLocalInvite(updated, invitation.id, 'marina', 'accepted')
  responses.push(updated)
  await vi.advanceTimersByTimeAsync(1000)
  expect(repository.getSnapshot().data?.matches[0].compatibility).toBe(92)

  fetchMock.mockImplementationOnce(
    async () =>
      new Response(JSON.stringify({ error: 'offline' }), { status: 503 }),
  )
  await vi.advanceTimersByTimeAsync(1000)
  expect(repository.getSnapshot().error).toContain('Tentando novamente')
  await vi.advanceTimersByTimeAsync(1000)
  expect(repository.getSnapshot().error).toBeNull()

  responses.push({ database: seedDatabase(), inviteId: null })
  await repository.reset?.()
  const resetCall = fetchMock.mock.calls.find(
    ([, init]) => (init as RequestInit).method === 'POST',
  )!
  expect(JSON.parse((resetCall[1] as RequestInit).body as string)).toEqual({
    action: 'reset',
    session: SESSION,
  })
  expect(repository.getSnapshot().data?.invites).toHaveLength(0)
  vi.useRealTimers()
})

it('reaproveita a sessão salva e permite compartilhá-la pelo parâmetro demo', () => {
  const storage = new MemoryStorage()
  const first = getDemoSession(storage, '')
  expect(getDemoSession(storage, '')).toBe(first)
  expect(getDemoSession(storage, `?demo=${SESSION}`)).toBe(SESSION)
  expect(getDemoSession(storage, '?demo=invalido')).toBe(SESSION)
})

it('não fica preso em carregamento quando a inscrição é refeita durante a requisição', async () => {
  let release!: () => void
  const firstCall = new Promise<void>((resolve) => (release = resolve))
  const fetchMock = vi.fn(async () => {
    if (fetchMock.mock.calls.length === 1) await firstCall
    return new Response(JSON.stringify(seedDatabase()), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const repository = createHttpMatchRepository({ session: SESSION })
  repository.subscribe(() => {})()
  subscriptions.push(repository.subscribe(() => {}))
  release()
  await vi.waitFor(() => expect(repository.getSnapshot().loading).toBe(false))
})
