import type { AiProvider } from '@/types/aiConfig'

const PROVIDER_REQUEST_BUDGET: Record<AiProvider, number> = {
  openrouter: 20000,
  openai: 20000,
  anthropic: 18000,
  groq: 12000,
  together: 16000,
  stepfun: 16000,
  custom: 20000,
}

const PROVIDER_OUTPUT_CAP: Record<AiProvider, number> = {
  openrouter: 6000,
  openai: 6000,
  anthropic: 4096,
  groq: 2048,
  together: 4096,
  stepfun: 4096,
  custom: 6000,
}

function modelRequestBudget(provider: AiProvider, model: string): number {
  const lower = model.toLowerCase()

  if (provider === 'groq') {
    if (lower.includes('llama-3.3-70b-versatile')) return 12000
    if (lower.includes('llama-3.1-8b-instant')) return 10000
    return 10000
  }

  return PROVIDER_REQUEST_BUDGET[provider]
}

function modelOutputCap(provider: AiProvider, model: string): number {
  const lower = model.toLowerCase()

  if (provider === 'groq') {
    if (lower.includes('llama-3.3-70b-versatile')) return 1800
    if (lower.includes('llama-3.1-8b-instant')) return 1200
    return 1400
  }

  if (provider === 'openai' && lower.includes('gpt-4o-mini')) return 5000
  if (provider === 'anthropic' && lower.includes('haiku')) return 3072

  return PROVIDER_OUTPUT_CAP[provider]
}

export function estimateTextTokens(text = ''): number {
  return Math.ceil(String(text).length / 4)
}

export function computeDynamicMaxTokens({
  provider,
  model,
  systemPrompt = '',
  userPrompt = '',
  requestedMaxTokens = 2048,
  reserveTokens = 256,
}: {
  provider: AiProvider
  model: string
  systemPrompt?: string
  userPrompt?: string
  requestedMaxTokens?: number
  reserveTokens?: number
}) {
  const promptTokens = estimateTextTokens(systemPrompt) + estimateTextTokens(userPrompt)
  const requestBudget = modelRequestBudget(provider, model)
  const outputCap = modelOutputCap(provider, model)
  const remainingBudget = Math.max(512, requestBudget - promptTokens - reserveTokens)
  const maxTokens = Math.max(512, Math.min(requestedMaxTokens, outputCap, remainingBudget))

  return {
    maxTokens,
    promptTokens,
    requestBudget,
    outputCap,
  }
}

export function shouldRetryWithLowerMaxTokens(status: number, errorText = ''): boolean {
  if (status === 413) return true
  const lower = errorText.toLowerCase()
  return (
    lower.includes('request too large') ||
    lower.includes('context length') ||
    lower.includes('maximum context') ||
    lower.includes('tokens per minute') ||
    lower.includes('prompt is too long')
  )
}

export function reduceMaxTokens(currentMaxTokens: number): number {
  return Math.max(512, Math.floor(currentMaxTokens * 0.6))
}
