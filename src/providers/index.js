/**
 * providers/index.js — pabrik penyedia AI sesuai konfigurasi.
 */

import { createOpenAICompatibleProvider } from './openai-compatible.js'
import { createMockProvider } from './mock.js'

/**
 * Buat penyedia dari konfigurasi (config.ai).
 * @param {{provider:string, baseUrl:string, apiKey:string,
 *   timeoutMs?:number, fetchImpl?:typeof fetch, mockResponses?:any[],
 *   mockFailFirst?:number}} aiCfg
 */
export function createProvider(aiCfg) {
  switch (aiCfg.provider) {
    case 'mock':
      return createMockProvider({
        responses: aiCfg.mockResponses || [],
        failFirst: aiCfg.mockFailFirst || 0,
      })
    case 'zai':
    case 'openai':
    case 'custom':
      return createOpenAICompatibleProvider({
        name: aiCfg.provider,
        baseUrl: aiCfg.baseUrl,
        apiKey: aiCfg.apiKey,
        timeoutMs: aiCfg.timeoutMs,
        fetchImpl: aiCfg.fetchImpl,
      })
    default:
      throw new Error(`Penyedia tidak dikenal: ${aiCfg.provider}`)
  }
}

export { extractJson, ProviderError } from './openai-compatible.js'
