import { handleMatchRequest } from '../server/match-handler.js'

const handle = (request: Request) => handleMatchRequest(request, process.env)

export const GET = handle
export const POST = handle
