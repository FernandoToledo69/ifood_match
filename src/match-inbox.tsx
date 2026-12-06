import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  EnvelopeSimpleOpenIcon,
  XIcon,
} from '@phosphor-icons/react'
import { matchUsers, type MatchUserId } from './match-data'
import type { DemoDatabase, MatchInvite } from './match-model'

export interface InboxEmail {
  id: string
  invite: MatchInvite
  kind: 'invite' | 'result' | 'rejected' | 'cancelled'
  subject: string
  preview: string
  date: string
}

const SENDER = 'iFood Match <convites@ifoodmatch.demo>'

export function inboxEmails(
  data: DemoDatabase | null,
  user: MatchUserId,
): InboxEmail[] {
  const emails: InboxEmail[] = []
  for (const invite of data?.invites ?? []) {
    const from = matchUsers[invite.from]
    const to = matchUsers[invite.to]
    const match = data?.matches.find((m) => m.inviteId === invite.id)
    if (invite.to === user)
      emails.push({
        id: `${invite.id}:invite`,
        invite,
        kind: 'invite',
        subject: `${from.name} convidou você para um iFood Match!`,
        preview:
          'Que tal descobrir quais restaurantes combinam com o gosto de vocês?',
        date: invite.createdAt,
      })
    if (invite.status === 'accepted' && match)
      emails.push({
        id: `${invite.id}:result`,
        invite,
        kind: 'result',
        subject: `${from.name} e ${to.name}: ${match.compatibility}% de compatibilidade`,
        preview:
          'O resultado está pronto, com restaurantes que agradam aos dois.',
        date: invite.updatedAt,
      })
    if (invite.status === 'rejected' && invite.from === user)
      emails.push({
        id: `${invite.id}:rejected`,
        invite,
        kind: 'rejected',
        subject: `${to.name} recusou o convite`,
        preview: 'Você pode enviar um novo convite quando quiser.',
        date: invite.updatedAt,
      })
    if (invite.status === 'cancelled' && invite.to === user)
      emails.push({
        id: `${invite.id}:cancelled`,
        invite,
        kind: 'cancelled',
        subject: `${from.name} cancelou o convite`,
        preview: 'Este convite não está mais disponível.',
        date: invite.updatedAt,
      })
  }
  return emails.sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  )
}

const readKey = (session: string, user: MatchUserId) =>
  `ifood-match-inbox-read-v1:${session}:${user}`

function loadRead(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === 'string')
      : []
  } catch {
    return []
  }
}

export function useInbox(
  data: DemoDatabase | null,
  user: MatchUserId,
  session: string,
) {
  const key = readKey(session, user)
  const [read, setRead] = useState<string[]>(() => loadRead(key))
  useEffect(() => setRead(loadRead(key)), [key])
  const emails = useMemo(() => inboxEmails(data, user), [data, user])
  const markRead = (id: string) => {
    if (read.includes(id)) return
    const next = [...read, id]
    setRead(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // O estado de leitura é apenas visual.
    }
  }
  const unread = emails.filter((email) => !read.includes(email.id)).length
  return { emails, read, unread, markRead }
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

export function MatchInbox({
  user,
  data,
  inbox,
  busy,
  onAccept,
  onReject,
  onView,
  onClose,
}: {
  user: MatchUserId
  data: DemoDatabase | null
  inbox: ReturnType<typeof useInbox>
  busy: boolean
  onAccept: (id: string) => void
  onReject: (id: string) => void
  onView: (id: string) => void
  onClose: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = inbox.emails.find((email) => email.id === openId) ?? null
  const recipient = matchUsers[user]
  useEffect(() => setOpenId(null), [user])
  const select = (email: InboxEmail) => {
    setOpenId(email.id)
    inbox.markRead(email.id)
  }
  const match = open
    ? data?.matches.find((m) => m.inviteId === open.invite.id)
    : undefined

  return (
    <section className="match-inbox" aria-label="Caixa de entrada simulada">
      <header className="match-inbox-header">
        <div>
          <strong>Caixa de entrada</strong>
          <span>{recipient.identifier}</span>
        </div>
        <button
          className="icon-button"
          aria-label="Fechar caixa de entrada"
          onClick={onClose}
        >
          <XIcon size={18} />
        </button>
      </header>
      <p className="match-inbox-disclaimer">
        E-mail simulado dentro do protótipo. Nenhuma mensagem real é enviada.
      </p>
      <div className={`match-inbox-body${open ? ' is-reading' : ''}`}>
        <ul className="match-inbox-list">
          {inbox.emails.length === 0 && (
            <li className="match-inbox-empty">
              Nenhum e-mail por aqui. Os convites do iFood Match chegam nesta
              caixa automaticamente.
            </li>
          )}
          {inbox.emails.map((email) => {
            const unread = !inbox.read.includes(email.id)
            return (
              <li key={email.id}>
                <button
                  className={`match-inbox-item${unread ? ' unread' : ''}${email.id === openId ? ' selected' : ''}`}
                  aria-label={`${unread ? 'Não lido: ' : ''}${email.subject}`}
                  onClick={() => select(email)}
                >
                  {unread ? (
                    <EnvelopeSimpleIcon size={18} />
                  ) : (
                    <EnvelopeSimpleOpenIcon size={18} />
                  )}
                  <span>
                    <strong>{email.subject}</strong>
                    <small>{email.preview}</small>
                  </span>
                  <time dateTime={email.date}>{formatDate(email.date)}</time>
                </button>
              </li>
            )
          })}
        </ul>
        {open && (
          <article className="match-email" aria-label={open.subject}>
            <button className="text-button" onClick={() => setOpenId(null)}>
              <ArrowLeftIcon size={14} /> Voltar à caixa de entrada
            </button>
            <h3>{open.subject}</h3>
            <dl>
              <dt>De</dt>
              <dd>{SENDER}</dd>
              <dt>Para</dt>
              <dd>{recipient.identifier}</dd>
              <dt>Data</dt>
              <dd>{formatDate(open.date)}</dd>
            </dl>
            <div className="match-email-content">
              <p className="match-email-brand">iFood Match</p>
              {open.kind === 'invite' && (
                <>
                  <p>Olá, {recipient.name}!</p>
                  <p>
                    <strong>
                      {matchUsers[open.invite.from].name} convidou você para um
                      iFood Match!
                    </strong>{' '}
                    Que tal descobrir quais restaurantes combinam com o gosto
                    de vocês?
                  </p>
                  {open.invite.status === 'pending' ? (
                    <div className="match-email-actions">
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => onAccept(open.invite.id)}
                      >
                        Aceitar convite <CheckCircleIcon size={18} />
                      </button>
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => onReject(open.invite.id)}
                      >
                        Recusar convite
                      </button>
                    </div>
                  ) : (
                    <p className="match-email-status">
                      {open.invite.status === 'accepted'
                        ? 'Você já aceitou este convite.'
                        : open.invite.status === 'rejected'
                          ? 'Você recusou este convite.'
                          : 'Este convite foi cancelado.'}
                    </p>
                  )}
                </>
              )}
              {open.kind === 'result' && (
                <>
                  <p>Olá, {recipient.name}!</p>
                  <p>
                    A compatibilidade gastronômica de{' '}
                    {matchUsers[open.invite.from].name} e{' '}
                    {matchUsers[open.invite.to].name} é de{' '}
                    <strong>{match?.compatibility ?? '—'}%</strong>. Separamos
                    restaurantes que agradam aos dois.
                  </p>
                  <div className="match-email-actions">
                    <button
                      className="button primary"
                      onClick={() => onView(open.invite.id)}
                    >
                      Ver resultado
                    </button>
                  </div>
                </>
              )}
              {open.kind === 'rejected' && (
                <p>
                  {matchUsers[open.invite.to].name} recusou o convite desta
                  vez. Você pode enviar um novo convite quando quiser.
                </p>
              )}
              {open.kind === 'cancelled' && (
                <p>
                  {matchUsers[open.invite.from].name} cancelou o convite. Nenhuma
                  ação é necessária.
                </p>
              )}
            </div>
          </article>
        )}
      </div>
    </section>
  )
}
