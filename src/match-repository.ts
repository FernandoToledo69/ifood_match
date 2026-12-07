import { z } from 'zod'
import {
  acceptResult,
  databaseSchema,
  seedDatabase,
  userIdSchema,
  type DemoDatabase,
  type MatchInvite,
} from './match-model'
import { type MatchUserId } from './match-data'

export const MATCH_STORAGE_KEY = 'ifood-match-demo-v1'
const CHANGE_EVENT = 'ifood-match-data-changed'
export interface RepositorySnapshot {
  data: DemoDatabase | null
  error: string | null
  loading: boolean
}
export interface MatchRepository {
  mode: 'local' | 'supabase'
  getSnapshot: () => RepositorySnapshot
  subscribe: (listener: () => void) => () => void
  sendInvite: (from: MatchUserId, to: MatchUserId) => Promise<MatchInvite>
  respond: (
    id: string,
    actor: MatchUserId,
    status: 'accepted' | 'rejected' | 'cancelled',
  ) => Promise<MatchInvite>
  retry: () => void
  reset?: () => void | Promise<void>
  session?: string
}

export function sendLocalInvite(
  db: DemoDatabase,
  from: MatchUserId,
  to: MatchUserId,
): MatchInvite {
  userIdSchema.parse(from)
  userIdSchema.parse(to)
  if (from === to) throw new Error('Não é possível convidar o próprio perfil.')
  const pending = db.invites.find(
    (i) =>
      i.status === 'pending' &&
      [i.from, i.to].includes(from) &&
      [i.from, i.to].includes(to),
  )
  if (pending) {
    if (pending.from !== from)
      throw new Error(
        'Você já recebeu um convite desta pessoa. Responda ao convite existente.',
      )
    return pending
  }
  const timestamp = new Date().toISOString()
  const invite: MatchInvite = {
    id: crypto.randomUUID(),
    from,
    to,
    status: 'pending',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  db.invites.push(invite)
  return invite
}

export function respondLocalInvite(
  db: DemoDatabase,
  id: string,
  actor: MatchUserId,
  status: 'accepted' | 'rejected' | 'cancelled',
): MatchInvite {
  const invite = db.invites.find((i) => i.id === id)
  if (!invite) throw new Error('Convite não encontrado.')
  if ((status === 'cancelled' ? invite.from : invite.to) !== actor)
    throw new Error(
      'Somente o perfil responsável pode responder a este convite.',
    )
  if (invite.status === status) return invite
  if (invite.status !== 'pending')
    throw new Error('Este convite já foi respondido ou cancelado.')
  if (status === 'accepted') {
    const result = acceptResult(db, invite)
    db.matches.push(result.match)
    db.recommendations.push(...result.recommendations)
  }
  invite.status = status
  invite.updatedAt = new Date().toISOString()
  return invite
}

export function createLocalMatchRepository(storage?: Storage): MatchRepository {
  const getStorage = () => storage ?? window.localStorage
  let snapshot: RepositorySnapshot = { data: null, error: null, loading: false }
  let cachedRaw: string | null | undefined
  const listeners = new Set<() => void>()
  let channel: BroadcastChannel | null = null
  const publish = () => listeners.forEach((listener) => listener())
  const report = (error: unknown) => {
    const invalid = error instanceof z.ZodError || error instanceof SyntaxError
    const message = invalid
      ? 'Dados locais inválidos. Restaure os dados fictícios para continuar.'
      : error instanceof Error
        ? error.message
        : 'Falha no armazenamento local.'
    console.error('Falha no repositório Match:', message)
    snapshot = {
      ...snapshot,
      ...(invalid ? { data: null } : {}),
      error: message,
      loading: false,
    }
    publish()
  }
  const read = (): DemoDatabase => {
    const store = getStorage()
    const raw = store.getItem(MATCH_STORAGE_KEY)
    if (raw === null) {
      const seed = seedDatabase()
      store.setItem(MATCH_STORAGE_KEY, JSON.stringify(seed))
      return seed
    }
    return databaseSchema.parse(JSON.parse(raw))
  }
  const load = () => {
    try {
      const store = getStorage()
      const raw = store.getItem(MATCH_STORAGE_KEY)
      if (raw === cachedRaw && snapshot.data && !snapshot.error) return
      const data = read()
      cachedRaw = store.getItem(MATCH_STORAGE_KEY)
      snapshot = { data, error: null, loading: false }
      publish()
    } catch (error) {
      report(error)
    }
  }
  const changed = () => {
    window.dispatchEvent(new Event(CHANGE_EVENT))
    channel?.postMessage('changed')
  }
  const commit = (data: DemoDatabase) => {
    const validated = databaseSchema.parse(data)
    const raw = JSON.stringify(validated)
    getStorage().setItem(MATCH_STORAGE_KEY, raw)
    cachedRaw = raw
    snapshot = { data: validated, error: null, loading: false }
    publish()
    changed()
  }
  const mutate = async (operation: (db: DemoDatabase) => MatchInvite) => {
    const transaction = () => {
      const data = read()
      const invite = operation(data)
      commit(data)
      return invite
    }
    try {
      return navigator.locks
        ? await navigator.locks.request(MATCH_STORAGE_KEY, transaction)
        : transaction()
    } catch (error) {
      report(error)
      throw error
    }
  }
  const storageListener = (event: StorageEvent) => {
    if (event.key === MATCH_STORAGE_KEY || event.key === null) load()
  }
  load()
  return {
    mode: 'local',
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      if (listeners.size === 1) {
        window.addEventListener('storage', storageListener)
        window.addEventListener(CHANGE_EVENT, load)
        if ('BroadcastChannel' in window) {
          channel = new window.BroadcastChannel(MATCH_STORAGE_KEY)
          channel.onmessage = load
        }
        load()
      }
      return () => {
        listeners.delete(listener)
        if (!listeners.size) {
          window.removeEventListener('storage', storageListener)
          window.removeEventListener(CHANGE_EVENT, load)
          channel?.close()
          channel = null
        }
      }
    },
    sendInvite: (from, to) => mutate((db) => sendLocalInvite(db, from, to)),
    respond: (id, actor, status) =>
      mutate((db) => respondLocalInvite(db, id, actor, status)),
    retry: () => {
      cachedRaw = undefined
      load()
    },
    reset: () => {
      try {
        commit(seedDatabase())
      } catch (error) {
        report(error)
      }
    },
  }
}

export const MATCH_SESSION_KEY = 'ifood-match-session-v1'
const sessionIdSchema = z.string().uuid()

export function getDemoSession(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  search = typeof window === 'undefined' ? '' : window.location.search,
): string {
  const shared = sessionIdSchema.safeParse(
    new URLSearchParams(search).get('demo'),
  )
  let stored: string | null = null
  try {
    stored = storage?.getItem(MATCH_SESSION_KEY) ?? null
  } catch {
    stored = null
  }
  const session = shared.success
    ? shared.data
    : sessionIdSchema.safeParse(stored).success
      ? (stored as string)
      : crypto.randomUUID()
  try {
    if (session !== stored) storage?.setItem(MATCH_SESSION_KEY, session)
  } catch {
    // A sessão continua válida enquanto a página estiver aberta.
  }
  return session
}

function safeStorage() {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function demoShareUrl(session: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('demo', session)
  url.hash = 'match'
  return url.toString()
}

export function createHttpMatchRepository({
  session = getDemoSession(),
  intervalMs = 2500,
}: { session?: string; intervalMs?: number } = {}): MatchRepository {
  let snapshot: RepositorySnapshot = { data: null, error: null, loading: true }
  let lastPayload = ''
  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let generation = 0
  let inFlight = false
  const publish = () => listeners.forEach((listener) => listener())
  const report = (message: string) => {
    snapshot = { ...snapshot, error: message, loading: false }
    publish()
  }
  const setData = (data: unknown) => {
    const serialized = JSON.stringify(data)
    if (serialized === lastPayload && !snapshot.error && !snapshot.loading)
      return
    lastPayload = serialized
    snapshot = { data: databaseSchema.parse(data), error: null, loading: false }
    publish()
  }
  const request = async (body?: unknown): Promise<unknown> => {
    const response = await fetch(
      body ? '/api/match' : `/api/match?session=${encodeURIComponent(session)}`,
      {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Match-Demo': '1' },
        ...(body ? { body: JSON.stringify({ ...body, session }) } : {}),
      },
    )
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null)
      const parsed = z.object({ error: z.string() }).safeParse(payload)
      throw new Error(
        parsed.success ? parsed.data.error : 'Falha na API de demonstração.',
      )
    }
    return response.json()
  }
  const hidden = () =>
    typeof document !== 'undefined' && document.visibilityState === 'hidden'
  const schedule = () => {
    if (timer) clearTimeout(timer)
    timer = null
    if (listeners.size && !hidden()) timer = setTimeout(poll, intervalMs)
  }
  const poll = async () => {
    if (inFlight) return
    const current = generation
    inFlight = true
    try {
      const data = await request()
      if (current === generation && listeners.size) setData(data)
    } catch (error) {
      if (current !== generation) return
      console.error('Falha na API Match', error)
      report(
        snapshot.data
          ? 'Conexão com o backend interrompida. Tentando novamente...'
          : 'Não foi possível conectar ao backend Supabase. Verifique a configuração e tente novamente.',
      )
    } finally {
      inFlight = false
      if (current === generation) schedule()
      // Uma nova inscrição ocorreu durante a requisição (ex.: StrictMode):
      // busca de novo em vez de ficar presa em "carregando".
      else if (listeners.size) void poll()
    }
  }
  const wake = () => {
    if (!hidden()) void poll()
    else schedule()
  }
  const command = async (body: Record<string, unknown>) => {
    try {
      const payload = z
        .object({ database: databaseSchema, inviteId: z.string().nullable() })
        .parse(await request(body))
      setData(payload.database)
      return payload
    } catch (error) {
      report(
        error instanceof Error ? error.message : 'Falha ao salvar convite.',
      )
      throw error
    }
  }
  const inviteCommand = async (body: Record<string, unknown>) => {
    const payload = await command(body)
    const invite = payload.database.invites.find(
      (i) => i.id === payload.inviteId,
    )
    if (!invite) throw new Error('A API não retornou o convite atualizado.')
    return invite
  }
  return {
    mode: 'supabase',
    session,
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      if (listeners.size === 1) {
        generation++
        document.addEventListener('visibilitychange', wake)
        window.addEventListener('focus', wake)
        void poll()
      }
      return () => {
        listeners.delete(listener)
        if (!listeners.size) {
          generation++
          if (timer) clearTimeout(timer)
          timer = null
          document.removeEventListener('visibilitychange', wake)
          window.removeEventListener('focus', wake)
        }
      }
    },
    sendInvite: (from, to) => inviteCommand({ action: 'send', from, to }),
    respond: (inviteId, actor, status) =>
      inviteCommand({ action: 'respond', inviteId, actor, status }),
    retry: () => {
      void poll()
    },
    reset: async () => {
      await command({ action: 'reset' }).catch(() => undefined)
    },
  }
}

export function createMatchRepository(): MatchRepository {
  return import.meta.env.VITE_MATCH_PROVIDER === 'supabase'
    ? createHttpMatchRepository()
    : createLocalMatchRepository()
}
