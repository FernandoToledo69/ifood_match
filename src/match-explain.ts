import { matchUsers, type MatchUserId } from './match-data.js'
import {
  getMatchResult,
  getPreference,
  type DemoDatabase,
} from './match-model.js'

export const EXPLANATION_MAX_LENGTH = 320

export interface ExplanationFacts {
  first: string
  second: string
  compatibility: number
  shared: string[]
  restaurant: {
    name: string
    category: string
    rating: number
    price: number
    distance: string
    description: string
  }
  ratings: { first: number; second: number }
  forbidden: string[]
}

export interface MatchExplanation {
  text: string
  source: 'ai' | 'fallback'
}

// Os fatos vêm sempre do algoritmo determinístico: a IA só explica, nunca escolhe.
export function buildExplanationFacts(
  first: MatchUserId,
  second: MatchUserId,
  db: DemoDatabase,
): ExplanationFacts | null {
  const result = getMatchResult(first, second, db)
  const top = result.recommendations[0]
  if (!top) return null
  const restaurant = db.restaurants.find((r) => r.id === top.restaurantId)!
  return {
    first: matchUsers[first].name,
    second: matchUsers[second].name,
    compatibility: result.compatibility,
    shared: result.shared,
    restaurant: {
      name: restaurant.name,
      category: restaurant.category,
      rating: restaurant.rating,
      price: restaurant.price,
      distance: restaurant.distance,
      description: restaurant.description,
    },
    ratings: {
      first: getPreference(db, first, restaurant.category),
      second: getPreference(db, second, restaurant.category),
    },
    forbidden: db.restaurants
      .filter((r) => r.id !== restaurant.id)
      .map((r) => r.name),
  }
}

const money = (value: number) => `R$ ${value.toFixed(0)}`
const stars = (value: number) => value.toFixed(1).replace('.', ',')

// Prompt v3: dados estruturados + limite de tamanho + proibição de inventar.
export function buildExplanationPrompt(facts: ExplanationFacts) {
  const { restaurant: r } = facts
  return [
    'Você é o assistente do iFood Match, que ajuda duas pessoas a escolher onde comer fora juntas.',
    'Escreva em português do Brasil, tom amigável e direto, no máximo 2 frases e 280 caracteres.',
    'Explique por que o restaurante escolhido combina com as duas pessoas.',
    'Regras obrigatórias:',
    '- Use SOMENTE os dados abaixo. Não invente pratos, preços, horários, promoções ou endereços.',
    `- Cite o restaurante "${r.name}" pelo nome exato e não recomende nenhum outro restaurante.`,
    '- Não use emojis, listas, markdown nem aspas.',
    '- Responda apenas com o texto final.',
    '',
    'Dados:',
    `- Pessoas: ${facts.first} e ${facts.second}`,
    `- Compatibilidade gastronômica: ${facts.compatibility}%`,
    `- Culinárias que os dois gostam: ${facts.shared.join(', ')}`,
    `- Restaurante escolhido: ${r.name} (${r.category})`,
    `- Nota de ${facts.first} para ${r.category}: ${facts.ratings.first}/5; nota de ${facts.second}: ${facts.ratings.second}/5`,
    `- Avaliação do restaurante: ${stars(r.rating)}/5; preço médio por pessoa: ${money(r.price)}; distância: ${r.distance}`,
    `- Descrição: ${r.description}`,
  ].join('\n')
}

export function fallbackExplanation(facts: ExplanationFacts) {
  const { restaurant: r, ratings } = facts
  const affinity =
    Math.min(ratings.first, ratings.second) >= 4
      ? `${facts.first} e ${facts.second} adoram ${r.category.toLowerCase()}`
      : `${r.category} agrada ${facts.first} e ${facts.second}`
  return `${r.name} é a escolha de vocês: ${affinity} (${ratings.first}/5 e ${ratings.second}/5). Avaliação ${stars(r.rating)}, cerca de ${money(r.price)} por pessoa e a ${r.distance} daqui.`
}

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// Guarda-corpo: só aceita a resposta da IA se ela respeitar os fatos.
export function validateExplanation(
  raw: string,
  facts: ExplanationFacts,
): string | null {
  const text = raw
    .replace(/[*_#`"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length < 40 || text.length > EXPLANATION_MAX_LENGTH) return null
  const normalized = normalizeText(text)
  if (!normalized.includes(normalizeText(facts.restaurant.name))) return null
  if (facts.forbidden.some((name) => normalized.includes(normalizeText(name))))
    return null
  const prices = [...text.matchAll(/R\$\s?(\d+)/g)].map((m) => Number(m[1]))
  if (prices.some((price) => price !== facts.restaurant.price)) return null
  return text
}
