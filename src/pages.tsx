import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarBlankIcon,
  CheckIcon,
  ForkKnifeIcon,
  MapPinIcon,
  SparkleIcon,
  UsersIcon,
} from '@phosphor-icons/react'
import {
  CategoryPicker,
  EmptyResults,
  MatchBanner,
  RestaurantCard,
  SearchField,
  SectionHeading,
} from './components'
import { image, type Category, type Restaurant } from './data'

export interface ListingProps {
  query: string
  onQuery: (value: string) => void
  category: Category
  onCategory: (value: Category) => void
  restaurants: Restaurant[]
  favorites: string[]
  onFavorite: (id: string) => void
  onOpen: (restaurant: Restaurant, dining: boolean) => void
  onClear: () => void
}

function Cards({
  restaurants,
  favorites,
  onFavorite,
  onOpen,
  onClear,
  dining = false,
}: ListingProps & { dining?: boolean }) {
  return restaurants.length ? (
    <div className="restaurant-grid">
      {restaurants.map((restaurant) => (
        <RestaurantCard
          key={restaurant.id}
          restaurant={restaurant}
          dining={dining}
          favorite={favorites.includes(restaurant.id)}
          onFavorite={() => onFavorite(restaurant.id)}
          onOpen={() => onOpen(restaurant, dining)}
        />
      ))}
    </div>
  ) : (
    <EmptyResults onClear={onClear} />
  )
}

export function HomePage(
  props: ListingProps & { expanded: boolean; onExpand: () => void },
) {
  const filtered = props.query !== '' || props.category !== 'Todos'
  return (
    <div className="page home-page">
      <div className="home-intro">
        <div>
          <p className="greeting">A sua próxima descoberta</p>
          <h1>O que vai ser hoje?</h1>
        </div>
        <span className="intro-note">
          <ForkKnifeIcon size={18} />
          Boa comida, do seu jeito.
        </span>
      </div>
      <SearchField value={props.query} onChange={props.onQuery} />
      <div className="mobile-experiences">
        <a href="#inicio" className="selected">
          Delivery
        </a>
        <a href="#comer-fora">
          Comer Fora
          <ArrowUpRightIcon size={16} />
        </a>
      </div>
      <CategoryPicker selected={props.category} onSelect={props.onCategory} />
      {!filtered && (
        <div className="home-promotions">
          <section className="delivery-promo">
            <div className="promo-copy">
              <span className="promo-label">Uma boa pedida para hoje</span>
              <h2>
                Hoje pede
                <br />
                comida boa.
              </h2>
              <p>Sabores para deixar seu dia mais gostoso.</p>
              <a href="#buscar" className="button white">
                Explorar sabores
                <ArrowRightIcon size={17} />
              </a>
            </div>
            <img
              src={image('burger')}
              alt="Hambúrguer artesanal com queijo e salada"
              width="650"
              height="500"
              fetchPriority="high"
            />
            <span className="promo-decoration" aria-hidden="true" />
          </section>
          <a href="#comer-fora" className="dining-promo">
            <img
              src={image('restaurant')}
              alt="Restaurante acolhedor com mesas e plantas"
              width="600"
              height="500"
            />
            <div>
              <span>
                <MapPinIcon size={16} />
                Comer Fora
              </span>
              <h2>
                O melhor do encontro
                <br />é estar à mesa.
              </h2>
              <p>
                Descubra seu próximo lugar favorito
                <ArrowUpRightIcon size={20} />
              </p>
            </div>
          </a>
        </div>
      )}
      <section className="restaurants-section">
        <SectionHeading
          title={
            filtered
              ? 'Encontramos para você'
              : 'Seu próximo favorito está aqui'
          }
          description={
            filtered
              ? `${props.restaurants.length} ${props.restaurants.length === 1 ? 'restaurante encontrado' : 'restaurantes encontrados'}`
              : 'Boas escolhas para deixar seu dia mais gostoso.'
          }
          action={
            !filtered ? (props.expanded ? 'Ver menos' : 'Ver todos') : undefined
          }
          onAction={props.onExpand}
        />
        <Cards
          {...props}
          restaurants={
            filtered || props.expanded
              ? props.restaurants
              : props.restaurants.slice(0, 4)
          }
        />
      </section>
      {!filtered && (
        <a className="home-match-link" href="#comer-fora">
          <span className="soft-icon">
            <UsersIcon size={23} />
          </span>
          <div>
            <strong>Boa companhia pede um lugar especial.</strong>
            <p>Conheça Comer Fora e encontre experiências para compartilhar.</p>
          </div>
          <ArrowRightIcon size={22} />
        </a>
      )}
    </div>
  )
}

export function DiningPage(
  props: ListingProps & {
    affordable: boolean
    onAffordable: () => void
    rated: boolean
    onRated: () => void
    onExperience: () => void
  },
) {
  return (
    <div className="page dining-page">
      <div className="dining-intro">
        <span className="page-eyebrow">
          <MapPinIcon size={16} />
          Perto de você, longe do óbvio
        </span>
        <h1>
          Comer Fora
          <span className="heading-period" aria-hidden="true">
            .
          </span>
        </h1>
        <p>Descubra lugares incríveis para sua próxima experiência</p>
      </div>
      <div className="dining-search">
        <SearchField value={props.query} onChange={props.onQuery} dining />
        <span className="location-hint">
          <MapPinIcon size={16} />
          São Paulo, SP
        </span>
      </div>
      <CategoryPicker
        selected={props.category}
        onSelect={props.onCategory}
        compact
      />
      <MatchBanner />
      <section className="restaurants-section">
        <SectionHeading
          title="Lugares que merecem um encontro"
          description="Da mesa de todo dia àquele jantar especial."
        />
        <div className="filter-bar">
          <span>{props.restaurants.length} lugares para descobrir</span>
          <div>
            <button
              onClick={props.onAffordable}
              aria-pressed={props.affordable}
              className={
                props.affordable ? 'filter-chip selected' : 'filter-chip'
              }
            >
              Até R$ 80{props.affordable && <CheckIcon size={14} />}
            </button>
            <button
              onClick={props.onRated}
              aria-pressed={props.rated}
              className={props.rated ? 'filter-chip selected' : 'filter-chip'}
            >
              Nota 4,8+{props.rated && <CheckIcon size={14} />}
            </button>
          </div>
        </div>
        <Cards {...props} dining />
      </section>
      <section className="experience-section">
        <SectionHeading
          title="Mais do que uma mesa"
          description="Reserve um tempo para viver algo diferente."
        />
        <div className="experience-grid">
          <button className="experience-card" onClick={props.onExperience}>
            <img
              src={image('bistro')}
              alt="Prato servido à mesa de um bistrô"
              width="600"
              height="400"
              loading="lazy"
            />
            <div>
              <span>
                <CalendarBlankIcon size={18} />
                Reservas
              </span>
              <h3>Um lugar já reservado para vocês</h3>
              <p>Escolha o horário. Deixe o resto para o encontro.</p>
              <span className="text-link">
                Explorar reservas
                <ArrowRightIcon size={17} />
              </span>
            </div>
          </button>
          <button className="experience-card" onClick={props.onExperience}>
            <img
              src={image('quintal')}
              alt="Ambiente acolhedor para uma experiência gastronômica"
              width="600"
              height="400"
              loading="lazy"
            />
            <div>
              <span>
                <SparkleIcon size={18} />
                Experiências
              </span>
              <h3>Novos sabores, boas histórias</h3>
              <p>Conheça lugares que transformam uma refeição.</p>
              <span className="text-link">
                Descobrir experiências
                <ArrowRightIcon size={17} />
              </span>
            </div>
          </button>
        </div>
      </section>
    </div>
  )
}

export function SearchPage(
  props: ListingProps & { dining: boolean; onDining: (value: boolean) => void },
) {
  return (
    <div className="page search-page">
      <div className="simple-intro">
        <h1>Encontre o que combina com você</h1>
        <p>Uma vontade, um sabor ou aquele restaurante que você adora.</p>
      </div>
      <SearchField value={props.query} onChange={props.onQuery} autoFocus />
      <div className="search-mode" role="group" aria-label="Tipo de busca">
        <button
          className={!props.dining ? 'selected' : ''}
          aria-pressed={!props.dining}
          onClick={() => props.onDining(false)}
        >
          Delivery
        </button>
        <button
          className={props.dining ? 'selected' : ''}
          aria-pressed={props.dining}
          onClick={() => props.onDining(true)}
        >
          Comer Fora
        </button>
      </div>
      <CategoryPicker
        compact
        selected={props.category}
        onSelect={props.onCategory}
      />
      <section className="restaurants-section">
        <SectionHeading
          title={
            props.query
              ? `Resultados para “${props.query}”`
              : 'Explore os restaurantes'
          }
          description={`${props.restaurants.length} opções ${props.dining ? 'para sair da rotina' : 'para pedir e aproveitar'}`}
        />
        <Cards {...props} dining={props.dining} />
      </section>
    </div>
  )
}
