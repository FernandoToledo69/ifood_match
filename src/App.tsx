import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  ArrowRightIcon,
  CalendarBlankIcon,
  CheckCircleIcon,
  HeartIcon,
  MapPinIcon,
  ReceiptIcon,
  StarIcon,
  UsersIcon,
} from '@phosphor-icons/react'
import { BottomNav, Header, Modal, RestaurantCard } from './components'
import { DiningPage, HomePage, SearchPage, type ListingProps } from './pages'
import {
  getRoute,
  image,
  money,
  normalize,
  restaurants,
  type Category,
  type Restaurant,
} from './data'
import { MatchAvatar, MatchExperience } from './match'
import { matchRestaurants, matchUsers, type MatchUserId } from './match-data'
import { createMatchRepository, demoShareUrl } from './match-repository'
import { type MatchInvite } from './match-model'

type DialogState =
  | { type: 'profile' | 'orders' | 'location' }
  | { type: 'restaurant'; restaurant: Restaurant; dining: boolean }
  | { type: 'reservation'; restaurant: Restaurant }
  | {
      type: 'confirmed'
      restaurant: Restaurant
      date: string
      time: string
      guests: string
    }

function readEmailLanding(): { user: MatchUserId; invite: string } | null {
  const params = new URLSearchParams(window.location.search)
  const user = params.get('as')
  const invite = params.get('invite')
  if ((user !== 'lucas' && user !== 'marina') || !invite) return null
  params.delete('as')
  params.delete('invite')
  const search = params.toString()
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${search ? `?${search}` : ''}#match`,
  )
  return { user, invite }
}

function ReservationForm({
  restaurant,
  onConfirm,
}: {
  restaurant: Restaurant
  onConfirm: (date: string, time: string, guests: string) => void
}) {
  const [date, setDate] = useState('Sábado, 12 de dezembro')
  const [time, setTime] = useState('19:30')
  const [guests, setGuests] = useState('2')
  return (
    <form
      className="reservation-form"
      onSubmit={(e) => {
        e.preventDefault()
        onConfirm(date, time, guests)
      }}
    >
      <p>
        Uma mesa no <strong>{restaurant.name}</strong> para o seu próximo
        encontro.
      </p>
      <label>
        Dia
        <select value={date} onChange={(e) => setDate(e.target.value)}>
          <option>Sábado, 12 de dezembro</option>
          <option>Domingo, 13 de dezembro</option>
          <option>Sexta-feira, 18 de dezembro</option>
        </select>
      </label>
      <div className="form-row">
        <label>
          Horário
          <select value={time} onChange={(e) => setTime(e.target.value)}>
            <option>19:30</option>
            <option>20:00</option>
            <option>20:30</option>
          </select>
        </label>
        <label>
          Pessoas
          <select value={guests} onChange={(e) => setGuests(e.target.value)}>
            {[2, 3, 4, 5, 6].map((number) => (
              <option key={number} value={number}>
                {number} pessoas
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="demo-note">
        Datas fictícias. Esta simulação não cria uma reserva real.
      </p>
      <button className="button primary full-width" type="submit">
        Simular reserva
        <CalendarBlankIcon size={18} />
      </button>
    </form>
  )
}

export default function App() {
  const [route, setRoute] = useState(getRoute)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category>('Todos')
  const [favoritesByUser, setFavoritesByUser] = useState<
    Record<MatchUserId, string[]>
  >({ lucas: [], marina: [] })
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [location, setLocation] = useState('Vila Mariana, São Paulo')
  const [expanded, setExpanded] = useState(false)
  const [affordable, setAffordable] = useState(false)
  const [rated, setRated] = useState(false)
  const [searchDining, setSearchDining] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [emailLanding] = useState(readEmailLanding)
  const [currentUser, setCurrentUser] = useState<MatchUserId>(
    emailLanding?.user ?? 'lucas',
  )
  const [repository] = useState(createMatchRepository)
  const snapshot = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
  )
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [requestedInvite, setRequestedInvite] = useState<{
    id: string
    analyze?: boolean
  } | null>(() =>
    emailLanding ? { id: emailLanding.invite, analyze: true } : null,
  )
  const favorites = favoritesByUser[currentUser]
  const allRestaurants = [
    ...restaurants,
    ...(snapshot.data?.restaurants ?? matchRestaurants),
  ]
  const relatedInvites = [...(snapshot.data?.invites ?? [])]
    .reverse()
    .filter((i) => i.from === currentUser || i.to === currentUser)
  const notification =
    relatedInvites.find(
      (i) => i.to === currentUser && i.status === 'pending',
    ) ??
    (route !== 'match'
      ? relatedInvites.find((i) => i.status !== 'pending')
      : undefined)
  const perform = async (operation: () => Promise<MatchInvite>) => {
    setBusy(true)
    setActionError(null)
    try {
      return await operation()
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar esta ação.',
      )
      return null
    } finally {
      setBusy(false)
    }
  }
  const viewInvite = (id: string) => {
    setRequestedInvite({ id })
    window.location.hash = 'match'
  }

  useEffect(() => {
    const onHash = () => {
      setRoute(getRoute())
      setQuery('')
      setCategory('Todos')
      setAffordable(false)
      setRated(false)
      setDialog(null)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const titles = {
      inicio: 'Início',
      'comer-fora': 'Comer Fora',
      match: 'iFood Match',
      buscar: 'Buscar',
    }
    document.title = `${titles[route]} | Conceito independente`
  }, [route])

  const dining = route === 'comer-fora' || (route === 'buscar' && searchDining)
  const visible = restaurants.filter(
    (restaurant) =>
      (!dining || restaurant.dining) &&
      (category === 'Todos' || restaurant.category === category) &&
      (!query ||
        normalize(`${restaurant.name} ${restaurant.category}`).includes(
          normalize(query),
        )) &&
      (!dining || !affordable || restaurant.price <= 80) &&
      (!dining || !rated || restaurant.rating >= 4.8),
  )
  const toggleFavorite = (id: string) => {
    const saved = favorites.includes(id)
    setFavoritesByUser((current) => ({
      ...current,
      [currentUser]: saved
        ? current[currentUser].filter((value) => value !== id)
        : [...current[currentUser], id],
    }))
    setAnnouncement(
      `${allRestaurants.find((restaurant) => restaurant.id === id)?.name} ${saved ? 'removido dos' : 'salvo nos'} favoritos`,
    )
  }
  const clear = () => {
    setQuery('')
    setCategory('Todos')
    setAffordable(false)
    setRated(false)
  }
  const listing: ListingProps = {
    query,
    onQuery: setQuery,
    category,
    onCategory: setCategory,
    restaurants: visible,
    favorites,
    onFavorite: toggleFavorite,
    onOpen: (restaurant, isDining) =>
      setDialog({ type: 'restaurant', restaurant, dining: isDining }),
    onClear: clear,
  }
  const close = () => setDialog(null)

  return (
    <>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >
        Pular para o conteúdo
      </a>
      <Header
        route={route}
        location={location}
        onLocation={() => setDialog({ type: 'location' })}
        onProfile={() => setDialog({ type: 'profile' })}
      />
      <main id="main-content" className="main-container" tabIndex={-1}>
        <p className="prototype-notice">
          Protótipo demonstrativo — dados fictícios
        </p>
        {(snapshot.error || actionError) && (
          <div className="match-storage-error" role="alert">
            <p>{snapshot.error ?? actionError}</p>
            <button
              className="button secondary"
              onClick={() => {
                setActionError(null)
                repository.retry()
              }}
            >
              Tentar novamente
            </button>
            {repository.reset && (
              <button
                className="text-button"
                onClick={() => {
                  setActionError(null)
                  void repository.reset?.()
                }}
              >
                Restaurar dados fictícios
              </button>
            )}
          </div>
        )}
        {notification && (
          <aside
            className="match-notification"
            role="status"
            aria-label="Notificações iFood Match"
          >
            <HeartIcon size={24} />
            <div>
              <strong>
                {notification.status === 'pending'
                  ? `${matchUsers[notification.from].name} enviou um convite para você`
                  : notification.status === 'accepted'
                    ? 'O resultado do iFood Match está pronto para vocês'
                    : notification.status === 'rejected'
                      ? 'O convite foi recusado'
                      : 'O convite foi cancelado'}
              </strong>
              <p>
                Status salvo: {notification.status}. Atualização automática.
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => viewInvite(notification.id)}
            >
              {notification.status === 'accepted'
                ? 'Ver resultado'
                : 'Ver convite'}
            </button>
          </aside>
        )}
        {route === 'inicio' && (
          <HomePage
            {...listing}
            expanded={expanded}
            onExpand={() => setExpanded(!expanded)}
          />
        )}
        {route === 'comer-fora' && (
          <DiningPage
            {...listing}
            affordable={affordable}
            onAffordable={() => setAffordable(!affordable)}
            rated={rated}
            onRated={() => setRated(!rated)}
            onExperience={() =>
              setDialog({
                type: 'reservation',
                restaurant: restaurants.find(
                  (restaurant) => restaurant.id === 'quintal',
                )!,
              })
            }
          />
        )}
        {route === 'buscar' && (
          <SearchPage
            {...listing}
            dining={searchDining}
            onDining={setSearchDining}
          />
        )}
        <MatchExperience
          active={route === 'match'}
          currentUser={currentUser}
          onUserChange={setCurrentUser}
          data={snapshot.data}
          mode={repository.mode}
          busy={busy || snapshot.loading}
          requestedInvite={requestedInvite}
          onSend={(to) => perform(() => repository.sendInvite(currentUser, to))}
          onRespond={(id, status) =>
            perform(() => repository.respond(id, currentUser, status))
          }
          session={repository.session ?? 'local'}
          shareUrl={
            repository.session ? demoShareUrl(repository.session) : null
          }
          onReset={
            repository.reset
              ? async () => {
                  setActionError(null)
                  setRequestedInvite(null)
                  await repository.reset?.()
                }
              : undefined
          }
          favorites={favorites}
          onFavorite={toggleFavorite}
          onOpen={(restaurant) => listing.onOpen(restaurant, true)}
          onReserve={(restaurant) =>
            setDialog({ type: 'reservation', restaurant })
          }
        />
        <footer className="concept-footer">
          <span className="footer-brand">
            ifood <small>conceito</small>
          </span>
          <p>
            Protótipo independente para demonstração. Não é um aplicativo
            oficial do iFood.
            <br />
            Restaurantes, avaliações, preços, ofertas e endereços são fictícios.
            Fotografias ilustrativas.
            <br />
            <a
              href="https://commons.wikimedia.org/wiki/File:Feijoada_2008.JPG"
              target="_blank"
              rel="noreferrer"
            >
              Foto de feijoada: gildemax
            </a>{' '}
            (
            <a
              href="https://creativecommons.org/licenses/by-sa/2.0/de/deed.pt"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 2.0 DE
            </a>
            ). Exibição com recorte.
          </p>
        </footer>
      </main>
      <BottomNav
        route={route}
        dialog={dialog?.type}
        onOrders={() => setDialog({ type: 'orders' })}
        onProfile={() => setDialog({ type: 'profile' })}
      />
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
      {dialog?.type === 'location' && (
        <Modal title="Onde vamos descobrir sabores?" onClose={close}>
          <p className="modal-description">
            Escolha uma localização fictícia para a demonstração. Os
            restaurantes não representam estabelecimentos reais.
          </p>
          <div className="location-options">
            {[
              'Vila Mariana, São Paulo',
              'Pinheiros, São Paulo',
              'Moema, São Paulo',
            ].map((value) => (
              <button
                key={value}
                onClick={() => {
                  setLocation(value)
                  close()
                }}
              >
                <MapPinIcon size={23} />
                <span>
                  {value}
                  <small>Localização de demonstração</small>
                </span>
                {location === value && (
                  <CheckCircleIcon size={21} weight="fill" />
                )}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {dialog?.type === 'orders' && (
        <Modal title="Seus pedidos" onClose={close}>
          <div className="empty-state modal-empty">
            <span className="soft-icon">
              <ReceiptIcon size={34} />
            </span>
            <h3>Um novo favorito espera por você</h3>
            <p>
              Nenhum pedido por aqui. Este protótipo permite explorar
              restaurantes, mas não realizar compras.
            </p>
            <button
              className="button primary"
              onClick={() => {
                window.location.hash = 'buscar'
                close()
              }}
            >
              Explorar restaurantes
              <ArrowRightIcon size={18} />
            </button>
          </div>
        </Modal>
      )}
      {dialog?.type === 'profile' && (
        <Modal title="Seu perfil" onClose={close} className="profile-modal">
          <div className="profile-summary">
            <MatchAvatar user={matchUsers[currentUser]} />
            <div>
              <h3>Olá, {matchUsers[currentUser].name}!</h3>
              <p>Perfil fictício de demonstração</p>
            </div>
          </div>
          <label className="match-global-profile">
            Trocar perfil de demonstração
            <select
              value={currentUser}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'lucas' || value === 'marina')
                  setCurrentUser(value)
              }}
            >
              <option value="lucas">Lucas</option>
              <option value="marina">Marina</option>
            </select>
          </label>
          <h3 className="favorites-heading">
            <HeartIcon size={21} />
            Seus lugares favoritos <span>{favorites.length}</span>
          </h3>
          {favorites.length ? (
            <div className="favorites-grid">
              {allRestaurants
                .filter((restaurant) => favorites.includes(restaurant.id))
                .map((restaurant) => (
                  <RestaurantCard
                    key={restaurant.id}
                    restaurant={restaurant}
                    dining={restaurant.dining}
                    favorite
                    onFavorite={() => toggleFavorite(restaurant.id)}
                    onOpen={() =>
                      setDialog({
                        type: 'restaurant',
                        restaurant,
                        dining: restaurant.dining,
                      })
                    }
                  />
                ))}
            </div>
          ) : (
            <div className="empty-state modal-empty">
              <HeartIcon size={34} />
              <h3>Guarde os lugares que você adora</h3>
              <p>
                Toque no coração de um restaurante. Seus favoritos ficam aqui
                durante esta visita.
              </p>
              <button className="button secondary" onClick={close}>
                Continuar explorando
              </button>
            </div>
          )}
        </Modal>
      )}
      {dialog?.type === 'restaurant' && (
        <Modal
          title={dialog.restaurant.name}
          onClose={close}
          className="restaurant-modal"
        >
          <img
            className="detail-photo"
            src={image(dialog.restaurant.image)}
            alt={`Fotografia ilustrativa de ${dialog.restaurant.name}`}
            width="700"
            height="400"
          />
          <div className="detail-meta">
            <span className="rating">
              <StarIcon size={16} weight="fill" />
              {dialog.restaurant.rating.toFixed(1).replace('.', ',')}
            </span>
            <span>{dialog.restaurant.category}</span>
            <span>
              <MapPinIcon size={16} />
              {dialog.restaurant.distance}
            </span>
          </div>
          <p className="detail-description">{dialog.restaurant.description}</p>
          <div className="detail-price">
            <span>
              {dialog.dining
                ? 'Preço médio por pessoa'
                : 'Tempo estimado ilustrativo'}
            </span>
            <strong>
              {dialog.dining
                ? money(dialog.restaurant.price)
                : dialog.restaurant.deliveryTime}
            </strong>
          </div>
          <p className="demo-note">
            Restaurante fictício.{' '}
            {dialog.dining
              ? 'Reservas disponíveis apenas como simulação.'
              : 'Pedidos e pagamentos não estão disponíveis neste conceito.'}
          </p>
          <div className="detail-actions">
            <button
              className="button secondary"
              onClick={() => toggleFavorite(dialog.restaurant.id)}
            >
              <HeartIcon
                size={19}
                weight={
                  favorites.includes(dialog.restaurant.id) ? 'fill' : 'regular'
                }
              />
              {favorites.includes(dialog.restaurant.id)
                ? 'Salvo nos favoritos'
                : 'Salvar lugar'}
            </button>
            {dialog.dining && (
              <button
                className="button primary"
                onClick={() =>
                  setDialog({
                    type: 'reservation',
                    restaurant: dialog.restaurant,
                  })
                }
              >
                Reservar uma mesa
                <ArrowRightIcon size={18} />
              </button>
            )}
          </div>
        </Modal>
      )}
      {dialog?.type === 'reservation' && (
        <Modal title="Seu próximo encontro" onClose={close}>
          <ReservationForm
            restaurant={dialog.restaurant}
            onConfirm={(date, time, guests) =>
              setDialog({
                type: 'confirmed',
                restaurant: dialog.restaurant,
                date,
                time,
                guests,
              })
            }
          />
        </Modal>
      )}
      {dialog?.type === 'confirmed' && (
        <Modal title="Reserva simulada" onClose={close}>
          <div className="confirmation">
            <span className="confirmation-icon">
              <CheckCircleIcon size={48} weight="fill" />
            </span>
            <h3>Uma boa experiência começa aqui</h3>
            <p>
              Você concluiu a simulação. Nenhuma reserva foi enviada ao
              restaurante.
            </p>
            <div className="confirmation-summary">
              <strong>{dialog.restaurant.name}</strong>
              <span>
                <CalendarBlankIcon size={18} />
                {dialog.date}, às {dialog.time}
              </span>
              <span>
                <UsersIcon size={18} />
                {dialog.guests} pessoas
              </span>
            </div>
            <button className="button primary full-width" onClick={close}>
              Continuar descobrindo
              <ArrowRightIcon size={18} />
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
