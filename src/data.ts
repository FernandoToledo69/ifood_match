export type Category =
  | 'Todos'
  | 'Hambúrguer'
  | 'Pizza'
  | 'Japonesa'
  | 'Brasileira'
  | 'Saudável'
  | 'Doces'
export type Route = 'inicio' | 'comer-fora' | 'match' | 'buscar'

export interface Restaurant {
  id: string
  name: string
  category:
    Exclude<Category, 'Todos'> | 'Italiana' | 'Nordestina' | 'Vegetariana'
  image: string
  rating: number
  deliveryTime: string
  deliveryFee: number
  distance: string
  price: number
  dining: boolean
  description: string
}

export const categories: { name: Exclude<Category, 'Todos'>; image: string }[] =
  [
    { name: 'Hambúrguer', image: 'burger' },
    { name: 'Pizza', image: 'pizza' },
    { name: 'Japonesa', image: 'sushi' },
    { name: 'Brasileira', image: 'feijoada' },
    { name: 'Saudável', image: 'salad' },
    { name: 'Doces', image: 'dessert' },
  ]

export const restaurants: Restaurant[] = [
  {
    id: 'brasa',
    name: 'Brasa & Pão',
    category: 'Hambúrguer',
    image: 'burger',
    rating: 4.9,
    deliveryTime: '25-35 min',
    deliveryFee: 0,
    distance: '0,8 km',
    price: 58,
    dining: true,
    description:
      'Pão artesanal, hambúrguer na brasa e aquela mesa que dá vontade de ficar. Um lugar descontraído para reunir quem você gosta.',
  },
  {
    id: 'napoli',
    name: 'Casa Napoli',
    category: 'Pizza',
    image: 'pizza',
    rating: 4.8,
    deliveryTime: '30-45 min',
    deliveryFee: 5.9,
    distance: '1,2 km',
    price: 76,
    dining: true,
    description:
      'Massa de longa fermentação, forno a lenha e receitas para compartilhar. Uma pequena cantina com muito sabor.',
  },
  {
    id: 'nori',
    name: 'Nori Sushi',
    category: 'Japonesa',
    image: 'sushi',
    rating: 4.9,
    deliveryTime: '35-50 min',
    deliveryFee: 0,
    distance: '1,6 km',
    price: 112,
    dining: true,
    description:
      'Peixes frescos, combinações delicadas e um balcão acolhedor. Para transformar um jantar em uma experiência.',
  },
  {
    id: 'verde',
    name: 'Verde & Grão',
    category: 'Saudável',
    image: 'salad',
    rating: 4.7,
    deliveryTime: '20-30 min',
    deliveryFee: 4.9,
    distance: '0,6 km',
    price: 48,
    dining: false,
    description:
      'Ingredientes de estação e bowls coloridos, preparados com cuidado. Comida leve sem abrir mão do sabor.',
  },
  {
    id: 'quintal',
    name: 'Quintal da Vila',
    category: 'Brasileira',
    image: 'quintal',
    rating: 4.9,
    deliveryTime: '30-40 min',
    deliveryFee: 0,
    distance: '0,9 km',
    price: 68,
    dining: true,
    description:
      'Comida brasileira, mesas ao ar livre e encontros sem pressa. Nosso convite é simples: venha com fome e boa companhia.',
  },
  {
    id: 'mesa',
    name: 'Mesa de Casa',
    category: 'Brasileira',
    image: 'bistro',
    rating: 4.8,
    deliveryTime: '25-40 min',
    deliveryFee: 6.9,
    distance: '2,1 km',
    price: 89,
    dining: true,
    description:
      'Receitas afetivas em um ambiente intimista. Uma cozinha de bairro para descobrir novos sabores juntos.',
  },
  {
    id: 'doce',
    name: 'Doce Encontro',
    category: 'Doces',
    image: 'dessert',
    rating: 4.8,
    deliveryTime: '20-35 min',
    deliveryFee: 3.9,
    distance: '1,1 km',
    price: 42,
    dining: false,
    description:
      'Doces feitos em pequenos lotes, café fresco e uma pausa bem merecida no seu dia.',
  },
  {
    id: 'jardim',
    name: 'Jardim Bistrô',
    category: 'Saudável',
    image: 'restaurant',
    rating: 4.7,
    deliveryTime: '35-45 min',
    deliveryFee: 7.9,
    distance: '2,4 km',
    price: 94,
    dining: true,
    description:
      'Um refúgio verde na cidade, com cozinha de estação e um salão cheio de luz. Ideal para uma ocasião especial.',
  },
]

export const image = (name: string) => `/images/${name}.jpg`
export const money = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export const getRoute = (): Route => {
  const hash = window.location.hash.slice(1)
  return hash === 'comer-fora' || hash === 'match' || hash === 'buscar'
    ? hash
    : 'inicio'
}
