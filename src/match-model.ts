import { z } from 'zod'
import {
  matchCuisines,
  matchPreferences,
  matchRestaurants,
  matchUsers,
  type MatchUserId,
} from './match-data.js'

export const userIdSchema = z.enum(['lucas', 'marina'])
const categorySchema = z.enum(matchCuisines)
export const inviteStatusSchema = z.enum([
  'pending',
  'accepted',
  'rejected',
  'cancelled',
])
const scoreSchema = z.number().min(0).max(100)
export const userSchema = z.object({
  id: userIdSchema,
  name: z.string(),
  identifier: z.string().endsWith('@ifoodmatch.demo'),
})
export const preferenceSchema = z.object({
  userId: userIdSchema,
  category: categorySchema,
  rating: z.number().int().min(1).max(5),
})
export const restaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: categorySchema,
  image: z.string(),
  rating: z.number().min(0).max(5),
  price: z.number().nonnegative(),
  distance: z.string(),
  dining: z.literal(true),
  deliveryTime: z.string(),
  deliveryFee: z.number().nonnegative(),
  description: z.string(),
})
export const inviteSchema = z
  .object({
    id: z.string(),
    from: userIdSchema,
    to: userIdSchema,
    status: inviteStatusSchema,
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .refine((invite) => invite.from !== invite.to, 'Autoconvite inválido')
export const matchSchema = z.object({
  id: z.string(),
  inviteId: z.string(),
  compatibility: scoreSchema,
  similarity: scoreSchema,
  mutualPreference: scoreSchema,
  restaurantQuality: scoreSchema,
  algorithmVersion: z.literal('preferences-v1'),
  createdAt: z.string().datetime({ offset: true }),
})
export const recommendationSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  restaurantId: z.string(),
  score: scoreSchema,
  reason: z.string(),
})
export const databaseSchema = z
  .object({
    version: z.literal(1),
    users: z.array(userSchema),
    preferences: z.array(preferenceSchema),
    restaurants: z.array(restaurantSchema),
    invites: z.array(inviteSchema),
    matches: z.array(matchSchema),
    recommendations: z.array(recommendationSchema),
  })
  .superRefine((db, context) => {
    const fail = (message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, message })
    for (const rows of [
      db.users,
      db.restaurants,
      db.invites,
      db.matches,
      db.recommendations,
    ]) {
      if (new Set(rows.map((row) => row.id)).size !== rows.length)
        fail('Identificadores duplicados')
    }
    if (
      db.users.length !== 2 ||
      new Set(db.preferences.map((p) => `${p.userId}:${p.category}`)).size !==
        10 ||
      db.preferences.length !== 10
    )
      fail('Perfis ou preferências incompletos')
    if (new Set(db.matches.map((m) => m.inviteId)).size !== db.matches.length)
      fail('Match duplicado')
    const pending = db.invites
      .filter((i) => i.status === 'pending')
      .map((i) => [i.from, i.to].sort().join(':'))
    if (new Set(pending).size !== pending.length)
      fail('Convites pendentes duplicados')
    if (
      new Set(db.recommendations.map((r) => `${r.matchId}:${r.restaurantId}`))
        .size !== db.recommendations.length
    )
      fail('Recomendação duplicada')
    for (const invite of db.invites) {
      const results = db.matches.filter((m) => m.inviteId === invite.id)
      if ((invite.status === 'accepted' ? 1 : 0) !== results.length)
        fail('Status e resultado inconsistentes')
    }
    for (const match of db.matches)
      if (!db.invites.some((i) => i.id === match.inviteId))
        fail('Convite do match ausente')
    for (const recommendation of db.recommendations) {
      if (
        !db.matches.some((m) => m.id === recommendation.matchId) ||
        !db.restaurants.some((r) => r.id === recommendation.restaurantId)
      )
        fail('Referência de recomendação inválida')
    }
  })
export type DemoDatabase = z.infer<typeof databaseSchema>
export type MatchInvite = z.infer<typeof inviteSchema>
export type StoredMatch = z.infer<typeof matchSchema>
export type Recommendation = z.infer<typeof recommendationSchema>

export function seedDatabase(): DemoDatabase {
  return databaseSchema.parse({
    version: 1,
    users: Object.values(matchUsers),
    preferences: matchPreferences,
    restaurants: matchRestaurants,
    invites: [],
    matches: [],
    recommendations: [],
  })
}

export function getPreference(
  db: DemoDatabase,
  userId: MatchUserId,
  category: (typeof matchCuisines)[number],
) {
  const preference = db.preferences.find(
    (p) => p.userId === userId && p.category === category,
  )
  if (!preference) throw new Error('Preferência fictícia ausente.')
  return preference.rating
}

export function getMatchResult(
  first: MatchUserId,
  second: MatchUserId,
  db: DemoDatabase,
) {
  const difference = matchCuisines.reduce(
    (sum, category) =>
      sum +
      Math.abs(
        getPreference(db, first, category) -
          getPreference(db, second, category),
      ),
    0,
  )
  const minimums = matchCuisines.reduce(
    (sum, category) =>
      sum +
      Math.min(
        getPreference(db, first, category),
        getPreference(db, second, category),
      ),
    0,
  )
  const similarity = 100 * (1 - difference / (matchCuisines.length * 4))
  const mutualPreference = (100 * minimums) / (matchCuisines.length * 5)
  const shared = matchCuisines.filter(
    (category) =>
      Math.min(
        getPreference(db, first, category),
        getPreference(db, second, category),
      ) >= 3,
  )
  const recommendations = db.restaurants
    .filter((r) => shared.includes(r.category))
    .map((restaurant) => {
      const a = getPreference(db, first, restaurant.category)
      const b = getPreference(db, second, restaurant.category)
      return {
        restaurantId: restaurant.id,
        score: Math.round(
          100 *
            ((0.6 * Math.min(a, b)) / 5 +
              (0.25 * (a + b)) / 10 +
              (0.15 * restaurant.rating) / 5),
        ),
        reason: `${matchUsers[first].name}: ${a}/5 e ${matchUsers[second].name}: ${b}/5 em ${restaurant.category}. ${Math.min(a, b) >= 4 ? 'Preferência forte dos dois' : 'Atende ao mínimo de preferência dos dois'}. Avaliação fictícia: ${restaurant.rating.toFixed(1).replace('.', ',')}/5.`,
      }
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.restaurantId.localeCompare(b.restaurantId),
    )
  const restaurantQuality = recommendations.length
    ? (100 *
        recommendations.reduce(
          (sum, r) =>
            sum +
            db.restaurants.find(
              (restaurant) => restaurant.id === r.restaurantId,
            )!.rating,
          0,
        )) /
      (recommendations.length * 5)
    : 0
  return {
    compatibility: recommendations.length
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              0.7 * similarity +
                0.2 * mutualPreference +
                0.1 * restaurantQuality,
            ),
          ),
        )
      : 0,
    similarity,
    mutualPreference,
    restaurantQuality,
    shared,
    recommendations,
  }
}

export function acceptResult(db: DemoDatabase, invite: MatchInvite) {
  const result = getMatchResult(invite.from, invite.to, db)
  const match: StoredMatch = {
    id: crypto.randomUUID(),
    inviteId: invite.id,
    compatibility: result.compatibility,
    similarity: result.similarity,
    mutualPreference: result.mutualPreference,
    restaurantQuality: result.restaurantQuality,
    algorithmVersion: 'preferences-v1',
    createdAt: new Date().toISOString(),
  }
  const recommendations = result.recommendations.map((r) => ({
    ...r,
    id: crypto.randomUUID(),
    matchId: match.id,
  }))
  return { match, recommendations }
}
