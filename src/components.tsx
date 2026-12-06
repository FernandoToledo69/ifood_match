import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BowlFoodIcon,
  CakeIcon,
  CaretDownIcon,
  HamburgerIcon,
  HeartIcon,
  HouseIcon,
  LeafIcon,
  MapPinIcon,
  PizzaIcon,
  ReceiptIcon,
  MagnifyingGlassIcon,
  StarIcon,
  UserIcon,
  XIcon,
  ForkKnifeIcon,
} from '@phosphor-icons/react'
import {
  categories,
  image,
  money,
  type Category,
  type Restaurant,
  type Route,
} from './data'

export function Brand() {
  return (
    <a className="brand" href="#inicio" aria-label="iFood conceito, início">
      <span>ifood</span>
      <span className="concept-tag">conceito</span>
    </a>
  )
}

export function Header({
  location,
  route,
  onLocation,
  onProfile,
}: {
  location: string
  route: Route
  onLocation: () => void
  onProfile: () => void
}) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav className="desktop-navigation" aria-label="Experiência">
          <a
            href="#inicio"
            className={route === 'inicio' || route === 'buscar' ? 'active' : ''}
          >
            Delivery
          </a>
          <a
            href="#comer-fora"
            className={
              route === 'comer-fora' || route === 'match' ? 'active' : ''
            }
          >
            Comer Fora <span className="new-tag">novo</span>
          </a>
        </nav>
        <button className="location-button" onClick={onLocation}>
          <MapPinIcon size={21} />
          <span>
            <small>Você está em</small>
            <strong>{location}</strong>
          </span>
          <CaretDownIcon size={14} />
        </button>
        <button
          className="profile-button icon-button"
          onClick={onProfile}
          aria-label="Abrir perfil"
        >
          <UserIcon size={24} />
        </button>
      </div>
    </header>
  )
}

export function BottomNav({
  route,
  dialog,
  onOrders,
  onProfile,
}: {
  route: Route
  dialog: string | undefined
  onOrders: () => void
  onProfile: () => void
}) {
  const home = route !== 'buscar' && !dialog
  return (
    <nav className="bottom-navigation" aria-label="Navegação principal">
      <a
        href="#inicio"
        className={home ? 'active' : ''}
        aria-current={home ? 'page' : undefined}
      >
        <HouseIcon size={24} weight={home ? 'fill' : 'regular'} />
        <span>Início</span>
      </a>
      <a
        href="#buscar"
        className={route === 'buscar' && !dialog ? 'active' : ''}
        aria-current={route === 'buscar' && !dialog ? 'page' : undefined}
      >
        <MagnifyingGlassIcon size={24} />
        <span>Buscar</span>
      </a>
      <button
        onClick={onOrders}
        className={dialog === 'orders' ? 'active' : ''}
      >
        <ReceiptIcon size={24} />
        <span>Pedidos</span>
      </button>
      <button
        onClick={onProfile}
        className={dialog === 'profile' ? 'active' : ''}
      >
        <UserIcon size={24} />
        <span>Perfil</span>
      </button>
    </nav>
  )
}

export function SearchField({
  value,
  onChange,
  dining = false,
  autoFocus = false,
  label,
  placeholder,
  showLabel = false,
}: {
  value: string
  onChange: (value: string) => void
  dining?: boolean
  autoFocus?: boolean
  label?: string
  placeholder?: string
  showLabel?: boolean
}) {
  const id = useId()
  return (
    <>
      <label className={showLabel ? 'field-label' : 'sr-only'} htmlFor={id}>
        {label ??
          (dining
            ? 'Pesquisar restaurantes para comer fora'
            : 'Pesquisar restaurantes e comidas')}
      </label>
      <div className="search-field">
        <MagnifyingGlassIcon size={23} />
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            placeholder ??
            (dining
              ? 'Qual restaurante vamos descobrir hoje?'
              : 'O que você está procurando?')
          }
          autoFocus={autoFocus}
          type="search"
        />
        {value && (
          <button
            className="icon-button"
            aria-label="Limpar pesquisa"
            onClick={() => onChange('')}
          >
            <XIcon size={18} />
          </button>
        )}
      </div>
    </>
  )
}

export function CategoryPicker({
  selected,
  onSelect,
  compact = false,
}: {
  selected: Category
  onSelect: (value: Category) => void
  compact?: boolean
}) {
  const icons = {
    Hambúrguer: HamburgerIcon,
    Pizza: PizzaIcon,
    Japonesa: BowlFoodIcon,
    Brasileira: ForkKnifeIcon,
    Saudável: LeafIcon,
    Doces: CakeIcon,
  }
  return (
    <div
      className={compact ? 'category-chips' : 'category-grid'}
      role="group"
      aria-label="Categorias gastronômicas"
    >
      {compact && (
        <button
          className={selected === 'Todos' ? 'selected' : ''}
          aria-pressed={selected === 'Todos'}
          onClick={() => onSelect('Todos')}
        >
          <ForkKnifeIcon size={17} />
          Todos
        </button>
      )}
      {categories.map((category) => {
        const Icon = icons[category.name]
        return (
          <button
            key={category.name}
            className={selected === category.name ? 'selected' : ''}
            aria-pressed={selected === category.name}
            onClick={() =>
              onSelect(selected === category.name ? 'Todos' : category.name)
            }
          >
            {!compact && (
              <span className={`category-image category-${category.image}`}>
                <img
                  src={image(category.image)}
                  alt=""
                  width="100"
                  height="100"
                />
                <span className="category-arrow">
                  <ArrowUpRightIcon size={15} />
                </span>
              </span>
            )}
            {compact && (
              <img src={image(category.image)} alt="" width="24" height="24" />
            )}
            <span className="category-label">
              {!compact && <Icon size={14} aria-hidden="true" />}
              {category.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function SectionHeading({
  title,
  description,
  action,
  onAction,
}: {
  title: string
  description?: string
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && (
        <button className="text-button" onClick={onAction}>
          {action}
          <ArrowRightIcon size={17} />
        </button>
      )}
    </div>
  )
}

export function RestaurantCard({
  restaurant,
  dining = false,
  favorite,
  onFavorite,
  onOpen,
}: {
  restaurant: Restaurant
  dining?: boolean
  favorite: boolean
  onFavorite: () => void
  onOpen: () => void
}) {
  return (
    <article className="restaurant-card">
      <button
        className="restaurant-open"
        onClick={onOpen}
        aria-label={`Ver ${restaurant.name}`}
      >
        <div className="restaurant-image">
          <img
            src={image(restaurant.image)}
            alt={
              dining &&
              ['restaurant', 'bistro', 'quintal'].includes(restaurant.image)
                ? `Ambiente ilustrativo de ${restaurant.name}`
                : `Prato ilustrativo de ${restaurant.name}`
            }
            width="600"
            height="400"
            loading="lazy"
          />
        </div>
        <div className="restaurant-info">
          <div className="restaurant-title">
            <h3>{restaurant.name}</h3>
            <span className="rating">
              <StarIcon size={14} weight="fill" />
              {restaurant.rating.toFixed(1).replace('.', ',')}
            </span>
          </div>
          <p>
            {restaurant.category}
            <span className="metadata-separator" />
            {dining ? restaurant.distance : restaurant.deliveryTime}
          </p>
          <div className="restaurant-meta">
            {dining ? (
              <span>
                <strong>{money(restaurant.price)}</strong> por pessoa
              </span>
            ) : (
              <span
                className={restaurant.deliveryFee === 0 ? 'free-delivery' : ''}
              >
                {restaurant.deliveryFee === 0
                  ? 'Entrega grátis'
                  : `Entrega ${money(restaurant.deliveryFee)}`}
              </span>
            )}
            <span className="card-arrow">
              <ArrowUpRightIcon size={18} />
            </span>
          </div>
        </div>
      </button>
      <button
        className={`favorite-button ${favorite ? 'saved' : ''}`}
        aria-label={`${favorite ? 'Remover' : 'Salvar'} ${restaurant.name} ${favorite ? 'dos' : 'nos'} favoritos`}
        aria-pressed={favorite}
        onClick={onFavorite}
      >
        <HeartIcon size={20} weight={favorite ? 'fill' : 'regular'} />
      </button>
    </article>
  )
}

export function EmptyResults({ onClear }: { onClear: () => void }) {
  return (
    <div className="empty-state">
      <MagnifyingGlassIcon size={36} />
      <h3>Nenhum restaurante por aqui</h3>
      <p>Tente outro nome ou remova os filtros para descobrir mais sabores.</p>
      <button className="button secondary" onClick={onClear}>
        Limpar filtros
      </button>
    </div>
  )
}

export function MatchBanner() {
  return (
    <section className="match-banner" aria-labelledby="match-banner-heading">
      <div className="match-copy">
        <span className="match-brand">
          <HeartIcon size={19} weight="fill" />
          iFood Match <span className="new-tag">nova experiência</span>
        </span>
        <h2 id="match-banner-heading">
          Com quem você vai compartilhar sua próxima experiência?
        </h2>
        <p>Descubra restaurantes que combinam com o gosto de vocês dois.</p>
        <a className="button primary" href="#match">
          Experimentar iFood Match
          <ArrowRightIcon size={18} />
        </a>
      </div>
      <div className="match-art" aria-hidden="true">
        <img
          className="match-photo first"
          src={image('pizza')}
          alt=""
          width="190"
          height="190"
        />
        <img
          className="match-photo second"
          src={image('sushi')}
          alt=""
          width="190"
          height="190"
        />
        <span className="match-heart">
          <HeartIcon size={31} weight="fill" />
        </span>
        <span className="match-note">Dois gostos. Um encontro.</span>
      </div>
    </section>
  )
}

export function Modal({
  title,
  children,
  onClose,
  className = '',
}: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = ref.current
    const opener = document.activeElement
    if (element && !element.open) element.showModal()
    return () => {
      if (element?.open) element.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  return (
    <dialog
      className={`modal ${className}`}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-header">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Fechar">
          <XIcon size={22} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
