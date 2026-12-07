import type { Restaurant } from './data'

export type MatchUserId = 'lucas' | 'marina'
export const matchCuisines = [
  'Italiana',
  'Japonesa',
  'Hambúrguer',
  'Nordestina',
  'Vegetariana',
] as const
export type MatchCuisine = (typeof matchCuisines)[number]

export interface MatchUser {
  id: MatchUserId
  name: string
  identifier: string
}

export interface Preference {
  userId: MatchUserId
  category: MatchCuisine
  rating: number
}

export const matchUsers: Record<MatchUserId, MatchUser> = {
  lucas: {
    id: 'lucas',
    name: 'Lucas',
    identifier: 'lucas@ifoodmatch.demo',
  },
  marina: {
    id: 'marina',
    name: 'Marina',
    identifier: 'marina@ifoodmatch.demo',
  },
}

export const matchPreferences: Preference[] = [
  { userId: 'lucas', category: 'Italiana', rating: 5 },
  { userId: 'lucas', category: 'Japonesa', rating: 5 },
  { userId: 'lucas', category: 'Hambúrguer', rating: 4 },
  { userId: 'lucas', category: 'Nordestina', rating: 5 },
  { userId: 'lucas', category: 'Vegetariana', rating: 2 },
  { userId: 'marina', category: 'Italiana', rating: 5 },
  { userId: 'marina', category: 'Japonesa', rating: 4 },
  { userId: 'marina', category: 'Hambúrguer', rating: 4 },
  { userId: 'marina', category: 'Nordestina', rating: 5 },
  { userId: 'marina', category: 'Vegetariana', rating: 2 },
]

export const matchRestaurants: (Restaurant & { category: MatchCuisine })[] = [
  {
    id: 'match-pasta',
    name: 'La Pasta',
    category: 'Italiana',
    image: 'pasta',
    rating: 4.9,
    price: 82,
    distance: '1,3 km',
    dining: true,
    deliveryTime: '30-40 min',
    deliveryFee: 0,
    description:
      'Massas frescas, receitas italianas e uma mesa para compartilhar. Uma cantina fictícia para uma boa conversa entre amigos.',
  },
  {
    id: 'match-nordestina',
    name: 'Casa Nordestina',
    category: 'Nordestina',
    image: 'quintal',
    rating: 4.8,
    price: 64,
    distance: '0,9 km',
    dining: true,
    deliveryTime: '30-45 min',
    deliveryFee: 0,
    description:
      'Baião de dois, sabores regionais e hospitalidade à mesa. Um restaurante fictício inspirado na cozinha do Nordeste.',
  },
  {
    id: 'match-burger',
    name: 'Burger House',
    category: 'Hambúrguer',
    image: 'burger',
    rating: 4.7,
    price: 56,
    distance: '1,7 km',
    dining: true,
    deliveryTime: '25-35 min',
    deliveryFee: 0,
    description:
      'Hambúrgueres artesanais e um ambiente descontraído. Um lugar fictício para quem gosta de reunir a turma.',
  },
]
