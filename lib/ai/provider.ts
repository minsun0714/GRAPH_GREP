import type { LanguageModel } from 'ai'

const provider = process.env.AI_PROVIDER
const chatModel = process.env.AI_MODEL
const extractModel = process.env.AI_EXTRACT_MODEL ?? process.env.AI_MODEL

if (!provider) throw new Error('AI_PROVIDER is required (anthropic | openai)')
if (!chatModel) throw new Error('AI_MODEL is required')

export function getModel(type: 'chat' | 'extract' = 'chat'): LanguageModel {
  const modelId = type === 'extract' ? extractModel! : chatModel!

  if (provider === 'anthropic') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { anthropic } = require('@ai-sdk/anthropic')
    return anthropic(modelId)
  }

  if (provider === 'openai') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { openai } = require('@ai-sdk/openai')
    return openai(modelId)
  }

  throw new Error(`Unknown AI_PROVIDER: ${provider}. Use 'anthropic' or 'openai'.`)
}
