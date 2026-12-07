import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  LinkIcon,
  ForkKnifeIcon,
  HeartIcon,
  PaperPlaneTiltIcon,
  SparkleIcon,
  UsersIcon,
  XCircleIcon,
} from '@phosphor-icons/react'
import { RestaurantCard, SearchField, SectionHeading } from './components'
import { image, normalize, type Restaurant } from './data'
import {
  matchCuisines,
  matchUsers,
  type MatchUser,
  type MatchUserId,
} from './match-data'
import {
  getPreference,
  type DemoDatabase,
  type MatchInvite,
} from './match-model'
import { MatchInbox, useInbox } from './match-inbox'
import {
  buildExplanationFacts,
  fallbackExplanation,
  type MatchExplanation,
} from './match-explain'
import './match.css'

function MatchExplanationCard({
  first,
  second,
  data,
}: {
  first: MatchUserId
  second: MatchUserId
  data: DemoDatabase
}) {
  const [explanation, setExplanation] = useState<MatchExplanation | null>(null)
  useEffect(() => {
    const facts = buildExplanationFacts(first, second, data)
    if (!facts) return
    let cancelled = false
    setExplanation(null)
    const fallback = (): MatchExplanation => ({
      text: fallbackExplanation(facts),
      source: 'fallback',
    })
    fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ first, second }),
    })
      .then((response) =>
        response.ok ? (response.json() as Promise<MatchExplanation>) : null,
      )
      .catch(() => null)
      .then((value) => {
        if (!cancelled) setExplanation(value?.text ? value : fallback())
      })
    return () => {
      cancelled = true
    }
    // Preferências são fixas por usuário; atualizações em tempo real do banco
    // não devem gerar novas chamadas à IA.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first, second])

  if (!buildExplanationFacts(first, second, data)) return null
  return (
    <section
      className="match-explanation"
      aria-live="polite"
      aria-busy={!explanation}
    >
      <header>
        <SparkleIcon size={18} weight="fill" />
        <h2>Por que esse match?</h2>
        {explanation && (
          <span className="match-explanation-badge">
            {explanation.source === 'ai'
              ? 'Gerado por IA'
              : 'Resumo automático'}
          </span>
        )}
      </header>
      {explanation ? (
        <p>{explanation.text}</p>
      ) : (
        <p className="match-explanation-loading">
          Analisando os gostos de vocês…
        </p>
      )}
    </section>
  )
}

export function MatchAvatar({ user }: { user: MatchUser }) {
  return (
    <img
      className="match-avatar"
      src={image(user.id)}
      alt=""
      width="72"
      height="72"
    />
  )
}

function Participants({
  first,
  second,
}: {
  first: MatchUser
  second: MatchUser
}) {
  return (
    <div className="match-participants">
      <div>
        <MatchAvatar user={first} />
        <strong>{first.name}</strong>
      </div>
      <span className="match-connection" aria-hidden="true">
        <ForkKnifeIcon size={24} />
      </span>
      <div>
        <MatchAvatar user={second} />
        <strong>{second.name}</strong>
      </div>
    </div>
  )
}

export function MatchExperience({
  active,
  currentUser,
  onUserChange,
  favorites,
  onFavorite,
  onOpen,
  onReserve,
  data,
  mode,
  busy,
  requestedInvite,
  onSend,
  onRespond,
  session,
  onReset,
  shareUrl,
}: {
  active: boolean
  currentUser: MatchUserId
  onUserChange: (id: MatchUserId) => void
  favorites: string[]
  onFavorite: (id: string) => void
  onOpen: (restaurant: Restaurant) => void
  onReserve: (restaurant: Restaurant) => void
  data: DemoDatabase | null
  mode: 'local' | 'supabase'
  busy: boolean
  requestedInvite: { id: string; analyze?: boolean } | null
  onSend: (to: MatchUserId) => Promise<MatchInvite | null>
  onRespond: (
    id: string,
    status: 'accepted' | 'rejected' | 'cancelled',
  ) => Promise<MatchInvite | null>
  session: string
  onReset?: () => Promise<void> | void
  shareUrl?: string | null
}) {
  const [draft, setDraft] = useState<'auto' | 'intro' | 'create'>('auto')
  // Links vindos do e-mail (n8n) abrem direto na análise do convite respondido.
  const [selectedInviteId, setSelectedInviteId] = useState<string | null>(() =>
    requestedInvite?.analyze ? requestedInvite.id : null,
  )
  const [analyzingId, setAnalyzingId] = useState<string | null>(() =>
    requestedInvite?.analyze ? requestedInvite.id : null,
  )
  const previousUser = useRef(currentUser)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<MatchUserId | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const inbox = useInbox(data, currentUser, session)
  const user = matchUsers[currentUser]
  const candidates = Object.values(matchUsers).filter(
    (candidate) =>
      candidate.id !== currentUser &&
      normalize(`${candidate.name} ${candidate.identifier}`).includes(
        normalize(query),
      ),
  )
  const target =
    selected && selected !== currentUser ? matchUsers[selected] : null
  const invites = [...(data?.invites ?? [])]
    .reverse()
    .filter((i) => i.from === currentUser || i.to === currentUser)
  const pending = invites.find(
    (i) => i.to === currentUser && i.status === 'pending',
  )
  const invite =
    invites.find((i) => i.id === selectedInviteId) ?? pending ?? invites[0]
  const analyzingUnloaded = Boolean(analyzingId) && !invite
  const pair = invite
    ? { first: matchUsers[invite.from], second: matchUsers[invite.to] }
    : analyzingUnloaded
      ? {
          first: matchUsers[currentUser === 'lucas' ? 'marina' : 'lucas'],
          second: matchUsers[currentUser],
        }
      : null
  const received = invite?.status === 'pending' && invite.to === currentUser
  const saved = data?.matches.find((m) => m.inviteId === invite?.id)
  const recommended =
    saved && data
      ? data.recommendations
          .filter((r) => r.matchId === saved.id)
          .sort(
            (a, b) =>
              b.score - a.score || a.restaurantId.localeCompare(b.restaurantId),
          )
          .map((r) => {
            const restaurant = data.restaurants.find(
              (restaurant) => restaurant.id === r.restaurantId,
            )!
            return { ...r, restaurant }
          })
      : []
  const result = saved
    ? {
        ...saved,
        recommendations: recommended,
        shared: [...new Set(recommended.map((r) => r.restaurant.category))],
      }
    : null
  const stage =
    draft !== 'auto'
      ? draft
      : analyzingUnloaded
        ? 'analyzing'
        : !invite
          ? 'intro'
          : analyzingId === invite.id
            ? 'analyzing'
            : invite.status === 'pending'
              ? 'pending'
              : invite.status === 'accepted'
                ? 'result'
                : 'declined'

  useEffect(() => {
    if (previousUser.current === currentUser) return
    previousUser.current = currentUser
    setSelected(null)
    setQuery('')
    setSelectedInviteId(null)
    setDraft((current) => (current === 'create' ? 'create' : 'auto'))
    setAnalyzingId(null)
  }, [currentUser])

  useEffect(() => {
    if (pending) {
      setSelectedInviteId(pending.id)
      setDraft('auto')
    }
  }, [pending?.id])
  useEffect(() => {
    if (requestedInvite && invites.some((i) => i.id === requestedInvite.id)) {
      setSelectedInviteId(requestedInvite.id)
      setDraft('auto')
    }
  }, [requestedInvite, currentUser])

  useEffect(() => {
    if (active) {
      window.scrollTo({ top: 0 })
      heading.current?.focus({ preventScroll: true })
    }
  }, [stage, active, received])

  // Quem enviou o convite também vê a análise quando a resposta chega pelo polling.
  const sentStatuses = useRef<{
    user: MatchUserId
    statuses: Map<string, MatchInvite['status']>
  } | null>(null)
  useEffect(() => {
    if (!data) return
    const sent = data.invites.filter((i) => i.from === currentUser)
    const previous =
      sentStatuses.current?.user === currentUser
        ? sentStatuses.current.statuses
        : null
    sentStatuses.current = {
      user: currentUser,
      statuses: new Map(sent.map((i) => [i.id, i.status])),
    }
    if (!previous) return
    const answered = sent.find(
      (i) =>
        previous.get(i.id) === 'pending' &&
        (i.status === 'accepted' || i.status === 'rejected'),
    )
    if (answered) {
      setSelectedInviteId(answered.id)
      setDraft('auto')
      setAnalyzingId(answered.id)
    }
  }, [data, currentUser])

  useEffect(() => {
    if (!analyzingId) return
    const delay = 3000 + Math.floor(Math.random() * 2001)
    const timer = window.setTimeout(() => setAnalyzingId(null), delay)
    return () => window.clearTimeout(timer)
  }, [analyzingId])

  const focusInvite = (id: string) => {
    setSelectedInviteId(id)
    setDraft('auto')
    setInboxOpen(false)
  }
  const acceptFromEmail = async (id: string) => {
    focusInvite(id)
    const accepted = await onRespond(id, 'accepted')
    if (accepted) setAnalyzingId(accepted.id)
  }
  const rejectFromEmail = async (id: string) => {
    focusInvite(id)
    const rejected = await onRespond(id, 'rejected')
    if (rejected) setAnalyzingId(rejected.id)
  }
  const copyShareUrl = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copie o link da demonstração:', shareUrl)
    }
  }
  const reset = async () => {
    if (!onReset) return
    await onReset()
    setSelected(null)
    setQuery('')
    setSelectedInviteId(null)
    setAnalyzingId(null)
    setInboxOpen(false)
    setDraft('intro')
  }

  const start = () => {
    setSelected(null)
    setQuery('')
    setDraft('create')
  }

  if (!active) return null

  return (
    <div className="page match-page match-experience">
      <div className="match-toolbar">
        <a className="back-link" href="#comer-fora">
          <ArrowLeftIcon size={16} /> Voltar para Comer Fora
        </a>
        <div className="match-profile-switch">
          <MatchAvatar user={user} />
          <label>
            Perfil em uso
            <select
              aria-describedby="match-demo-note"
              value={currentUser}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'lucas' || value === 'marina') onUserChange(value)
              }}
            >
              <option value="lucas">Lucas</option>
              <option value="marina">Marina</option>
            </select>
          </label>
          {received && <span className="match-invite-count">1 convite</span>}
        </div>
        <button
          className={`match-inbox-toggle${inboxOpen ? ' active' : ''}`}
          aria-expanded={inboxOpen}
          aria-label={`Caixa de entrada de ${user.name}${inbox.unread ? `, ${inbox.unread} não lido${inbox.unread > 1 ? 's' : ''}` : ''}`}
          onClick={() => setInboxOpen(!inboxOpen)}
        >
          <EnvelopeSimpleIcon size={20} />
          <span>E-mail</span>
          {inbox.unread > 0 && (
            <span className="match-inbox-badge" aria-hidden="true">
              {inbox.unread}
            </span>
          )}
        </button>
      </div>
      {inboxOpen && (
        <MatchInbox
          user={currentUser}
          data={data}
          inbox={inbox}
          busy={busy}
          onAccept={(id) => void acceptFromEmail(id)}
          onReject={(id) => void rejectFromEmail(id)}
          onView={focusInvite}
          onClose={() => setInboxOpen(false)}
        />
      )}
      <p id="match-demo-note" className="match-demo-note">
        {mode === 'local'
          ? 'Dados salvos neste navegador e sincronizados entre abas.'
          : 'Sua sessão de demonstração é salva no Supabase e atualizada automaticamente.'}{' '}
        Alterne o perfil para experimentar os dois lados do convite.
      </p>
      {(onReset || shareUrl) && (
        <div className="match-demo-tools">
          {shareUrl && (
            <button className="text-button" onClick={() => void copyShareUrl()}>
              <LinkIcon size={14} />
              {copied ? 'Link copiado' : 'Abrir em outro dispositivo'}
            </button>
          )}
          {onReset && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void reset()}
            >
              <ArrowCounterClockwiseIcon size={14} />
              Reiniciar demonstração
            </button>
          )}
        </div>
      )}
      {invites.length > 0 && (
        <label className="match-history-picker">
          Histórico de convites
          <select
            value={invite?.id ?? ''}
            onChange={(event) => {
              setSelectedInviteId(event.target.value)
              setDraft('auto')
              setAnalyzingId(null)
            }}
          >
            {invites.map((i) => (
              <option key={i.id} value={i.id}>
                {matchUsers[i.from].name} → {matchUsers[i.to].name}: {i.status}
              </option>
            ))}
          </select>
        </label>
      )}

      {stage === 'intro' && (
        <>
          <section className="match-intro">
            <div>
              <h1
                className="match-brand match-title"
                ref={heading}
                tabIndex={-1}
              >
                <HeartIcon size={24} weight="fill" />
                iFood Match
              </h1>
              <h2 className="match-headline">
                Dois gostos.
                <br />
                Uma escolha.
              </h2>
              <p className="match-description">
                Descubra restaurantes que combinam com você e com quem você quer
                compartilhar uma experiência.
              </p>
              <button
                className="button primary"
                onClick={start}
                disabled={!data || busy}
              >
                Criar um Match
                <ArrowRightIcon size={18} />
              </button>
              <p className="match-food-note">
                <ForkKnifeIcon size={17} /> Boa companhia, boa comida. Só isso.
              </p>
            </div>
            <div className="match-hero-image">
              <img
                src="/images/match-meal.svg"
                alt="Ilustração de duas pessoas compartilhando uma refeição à mesa"
                width="747"
                height="800"
                fetchPriority="high"
              />
            </div>
          </section>
          <section className="match-explanation">
            <SectionHeading
              title="Como funciona?"
              description="Da vontade de sair à escolha de um lugar em comum."
            />
            <div className="match-steps">
              <div>
                <span className="soft-icon">
                  <UsersIcon size={25} />
                </span>
                <h3>Convide alguém.</h3>
                <p>
                  Escolha com quem você quer compartilhar a próxima refeição.
                </p>
              </div>
              <div>
                <span className="soft-icon">
                  <SparkleIcon size={25} />
                </span>
                <h3>Descubra a compatibilidade gastronômica.</h3>
                <p>
                  As preferências e as avaliações ajudam a encontrar os sabores
                  em comum.
                </p>
              </div>
              <div>
                <span className="soft-icon">
                  <ForkKnifeIcon size={25} />
                </span>
                <h3>Encontre o restaurante perfeito para os dois.</h3>
                <p>Explore as recomendações e simule uma reserva para vocês.</p>
              </div>
            </div>
          </section>
        </>
      )}

      {stage === 'create' && data && (
        <section className="match-create-layout">
          <div className="match-create-copy">
            <span className="match-brand">
              <HeartIcon size={21} weight="fill" />
              iFood Match
            </span>
            <h1 ref={heading} tabIndex={-1}>
              Com quem vamos à mesa?
            </h1>
            <p>
              Convide alguém para descobrir os restaurantes que combinam com os
              gostos de vocês.
            </p>
            <div className="match-your-profile">
              <MatchAvatar user={user} />
              <div>
                <small>Você está convidando como</small>
                <strong>{user.name}</strong>
                <span>{user.identifier}</span>
              </div>
            </div>
            <div className="match-history-preview">
              <span>
                <ForkKnifeIcon size={18} />
                Suas preferências fictícias
              </span>
              <p>
                {data.preferences
                  .filter((p) => p.userId === currentUser)
                  .map((p) => `${p.category}: ${p.rating}/5`)
                  .join('; ')}
                .
              </p>
            </div>
            <button className="text-button" onClick={() => setDraft('intro')}>
              <ArrowLeftIcon size={17} />
              Voltar à apresentação
            </button>
          </div>
          <form
            className="match-invite-form"
            onSubmit={async (event) => {
              event.preventDefault()
              if (target) {
                const sent = await onSend(target.id)
                if (sent) {
                  setSelectedInviteId(sent.id)
                  setDraft('auto')
                }
              }
            }}
          >
            <h2>Quem vai com você?</h2>
            <SearchField
              showLabel
              label="Buscar pessoa por nome ou identificador"
              placeholder="Nome ou identificador fictício"
              value={query}
              onChange={(value) => {
                setQuery(value)
                setSelected(null)
              }}
            />
            <p className="match-search-help">
              Busque por Lucas ou Marina. Não é possível convidar o próprio
              perfil.
            </p>
            {target ? (
              <div className="match-selected-person">
                <span className="match-selection-label">
                  <CheckCircleIcon size={18} weight="fill" />
                  Pessoa selecionada
                </span>
                <div className="match-user-card">
                  <MatchAvatar user={target} />
                  <div>
                    <strong>{target.name}</strong>
                    <span>{target.identifier}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setSelected(null)}
                >
                  Alterar pessoa
                </button>
              </div>
            ) : (
              <div
                className="match-candidates"
                role="group"
                aria-label="Pessoas disponíveis"
              >
                {candidates.length ? (
                  candidates.map((candidate) => (
                    <button
                      type="button"
                      className="match-user-card"
                      key={candidate.id}
                      onClick={() => {
                        setSelected(candidate.id)
                        setQuery('')
                      }}
                      aria-label={`Selecionar ${candidate.name}`}
                    >
                      <MatchAvatar user={candidate} />
                      <span>
                        <strong>{candidate.name}</strong>
                        <small>{candidate.identifier}</small>
                      </span>
                      <ArrowRightIcon size={18} />
                    </button>
                  ))
                ) : (
                  <p role="status" className="match-no-person">
                    Nenhuma outra pessoa encontrada. Tente o nome ou o
                    identificador do outro perfil.
                  </p>
                )}
              </div>
            )}
            <button
              className="button primary full-width"
              type="submit"
              disabled={!target || busy}
            >
              Enviar convite
              <PaperPlaneTiltIcon size={19} />
            </button>
            <p className="demo-note">
              O convite será salvo com status pending e notificado
              automaticamente no perfil da outra pessoa. Nenhum e-mail real é
              enviado.
            </p>
          </form>
        </section>
      )}

      {stage === 'pending' && pair && invite && (
        <section className="match-invitation">
          <span className="match-brand">
            <HeartIcon size={21} weight="fill" />
            iFood Match
          </span>
          <Participants {...pair} />
          <div role="status" className="match-invitation-copy">
            <h1 ref={heading} tabIndex={-1}>
              {received
                ? `${pair.first.name} convidou você para um iFood Match!`
                : `Convite enviado para ${pair.second.name}!`}
            </h1>
            <p>
              {received
                ? 'Que tal descobrir quais restaurantes combinam com o gosto de vocês?'
                : `Agora é a vez de ${pair.second.name}. Alterne o perfil para receber e responder ao convite.`}
            </p>
          </div>
          <div className="match-invitation-actions">
            {received ? (
              <>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={async () => {
                    const accepted = await onRespond(invite.id, 'accepted')
                    if (accepted) setAnalyzingId(accepted.id)
                  }}
                >
                  Aceitar convite
                  <CheckCircleIcon size={19} />
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={async () => {
                    const rejected = await onRespond(invite.id, 'rejected')
                    if (rejected) setAnalyzingId(rejected.id)
                  }}
                >
                  Recusar convite
                </button>
              </>
            ) : (
              <button
                className="button primary"
                onClick={() => onUserChange(pair.second.id)}
              >
                Ver convite como {pair.second.name}
                <ArrowRightIcon size={18} />
              </button>
            )}
          </div>
          {!received && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                void onRespond(invite.id, 'cancelled')
              }}
            >
              Cancelar convite
            </button>
          )}
          <p className="demo-note">
            Status salvo: {invite.status}. Notificações e respostas são
            atualizadas automaticamente.
          </p>
        </section>
      )}

      {stage === 'declined' && pair && invite && (
        <section className="match-invitation">
          <span className="soft-icon">
            <XCircleIcon size={30} />
          </span>
          <h1 ref={heading} tabIndex={-1}>
            {invite.status === 'cancelled'
              ? 'Convite cancelado'
              : 'Convite recusado'}
          </h1>
          <p>
            {invite.status === 'cancelled'
              ? `${pair.first.name} cancelou o convite.`
              : `${pair.second.name} recusou o convite de ${pair.first.name}.`}{' '}
            Status salvo: {invite.status}. Nenhum match foi criado.
          </p>
          <button className="button primary" onClick={start}>
            Criar outro Match
            <ArrowRightIcon size={18} />
          </button>
          <a className="text-button" href="#comer-fora">
            Continuar no Comer Fora
          </a>
        </section>
      )}

      {stage === 'analyzing' && pair && (
        <section className="match-analyzing" aria-busy="true">
          <Participants {...pair} />
          <div className="match-analysis-orbit" aria-hidden="true">
            <SparkleIcon size={33} />
          </div>
          <h1 ref={heading} tabIndex={-1} aria-live="polite">
            {invite?.from === currentUser
              ? invite.status === 'rejected'
                ? `${pair.second.name} respondeu ao convite...`
                : `${pair.second.name} aceitou! Analisando os gostos de vocês...`
              : invite?.status === 'rejected'
                ? 'Registrando sua resposta...'
                : 'Estamos analisando os gostos de vocês...'}
          </h1>
          <p>
            {invite?.from === currentUser
              ? invite.status === 'rejected'
                ? 'Atualizando o status do seu convite.'
                : 'Compatibilidade calculada com preferências e avaliações fictícias.'
              : invite?.status === 'rejected'
                ? `A recusa foi salva e ${pair.first.name} será avisado.`
                : 'Compatibilidade calculada com preferências e avaliações fictícias. O aceite já foi salvo.'}
          </p>
          <div className="match-loading-cards" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          {invite && (
            <button
              className="text-button"
              onClick={() => setAnalyzingId(null)}
            >
              {invite.status === 'rejected'
                ? 'Continuar'
                : 'Ver resultado agora'}
            </button>
          )}
        </section>
      )}

      {stage === 'result' &&
        pair &&
        result &&
        data &&
        invite &&
        (() => {
          return (
            <>
              <section className="match-result-summary">
                <div>
                  <span className="match-brand">
                    <HeartIcon size={21} weight="fill" />
                    iFood Match
                  </span>
                  <h1 ref={heading} tabIndex={-1}>
                    Uma mesa.
                    <br />
                    Os gostos de vocês.
                  </h1>
                  <Participants {...pair} />
                  <p>
                    {result.shared.length
                      ? `Vocês compartilham o gosto por ${result.shared.join(', ')}. Uma boa combinação para a próxima saída.`
                      : 'Nenhum restaurante atende ao mínimo de preferência dos dois. Explore outras opções gastronômicas.'}
                  </p>
                  <div className="match-shared-cuisines">
                    {result.shared.map((cuisine) => (
                      <span key={cuisine}>
                        <CheckCircleIcon size={15} />
                        {cuisine}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="match-score-panel">
                  <div
                    className="match-score-ring"
                    style={{
                      background: `conic-gradient(var(--red) ${result.compatibility}%, #ffe2e8 0)`,
                    }}
                    role="img"
                    aria-label={`${result.compatibility}% de compatibilidade gastronômica simulada`}
                  >
                    <div>
                      <SparkleIcon size={23} />
                      <strong>{result.compatibility}%</strong>
                      <span>
                        compatibilidade
                        <br />
                        gastronômica
                      </span>
                    </div>
                  </div>
                  <p className="match-score-message">
                    {result.compatibility >= 90 ? (
                      'Uau, que combinação, hein?!! Parece que vocês amam comer bem. Tão bem que combinam nas escolhas! Vamos marcar o rolê?'
                    ) : (
                      <>
                        Uma combinação de sabores,
                        <br />
                        não de relacionamentos.
                      </>
                    )}
                  </p>
                </div>
              </section>
              <MatchExplanationCard
                first={pair.first.id}
                second={pair.second.id}
                data={data}
              />
              <details className="match-calculation">
                <summary>Como calculamos esta compatibilidade?</summary>
                <p>
                  Similaridade entre as cinco preferências (70% do cálculo):{' '}
                  {result.similarity.toFixed(1)}%. Afinidade mínima dos dois
                  (20%): {result.mutualPreference.toFixed(1)}%. Avaliações dos
                  restaurantes elegíveis (10%):{' '}
                  {result.restaurantQuality.toFixed(1)}%. Resultado
                  determinístico: {result.compatibility}%. Apenas culinárias com
                  preferência de pelo menos 3/5 para ambos são recomendadas.
                  Status salvo: {invite.status}; algoritmo{' '}
                  {result.algorithmVersion}.
                </p>
                <div className="match-history-table">
                  <table>
                    <caption>Preferências fictícias, de 1 a 5</caption>
                    <thead>
                      <tr>
                        <th scope="col">Culinária</th>
                        <th scope="col">{pair.first.name}</th>
                        <th scope="col">{pair.second.name}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matchCuisines.map((cuisine) => (
                        <tr key={cuisine}>
                          <th scope="row">{cuisine}</th>
                          <td>{getPreference(data, pair.first.id, cuisine)}</td>
                          <td>
                            {getPreference(data, pair.second.id, cuisine)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <section className="match-recommendations">
                <SectionHeading
                  title="Restaurantes para os dois"
                  description="Escolhas baseadas nos sabores que vocês compartilham."
                />
                <div className="match-recommendation-grid">
                  {result.recommendations.map(({ restaurant, reason }) => (
                    <div className="match-recommendation" key={restaurant.id}>
                      <RestaurantCard
                        restaurant={restaurant}
                        dining
                        favorite={favorites.includes(restaurant.id)}
                        onFavorite={() => onFavorite(restaurant.id)}
                        onOpen={() => onOpen(restaurant)}
                      />
                      <p className="match-reason">
                        <CheckCircleIcon size={17} weight="fill" />
                        {reason}
                      </p>
                      <button
                        className="button primary full-width"
                        aria-label={`Fazer uma reserva em ${restaurant.name}`}
                        onClick={() => onReserve(restaurant)}
                      >
                        Fazer uma reserva
                        <ArrowRightIcon size={17} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="match-result-actions">
                  <a className="button secondary" href="#comer-fora">
                    Explorar mais restaurantes
                    <ArrowRightIcon size={18} />
                  </a>
                  <button className="text-button" onClick={start}>
                    Criar outro Match
                  </button>
                </div>
                <p className="demo-note">
                  Compatibilidade, recomendações, avaliações e preços fictícios.
                  Reservas apenas demonstrativas.
                </p>
              </section>
            </>
          )
        })()}
    </div>
  )
}
