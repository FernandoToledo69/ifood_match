import { handleExplainRequest } from '../server/explain-handler.js'

export const POST = (request: Request) =>
  handleExplainRequest(request, process.env)
