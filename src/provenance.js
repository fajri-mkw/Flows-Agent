/**
 * provenance.js — jejak asal ("dihasilkan AI") untuk setiap hasil kerja.
 *
 * Setiap output AI menyimpan provenance di result.aiGenerated sehingga
 * mutu dapat diaudit mundur: model apa, penyedia apa, mode apa, kapan,
 * versi prompt berapa.
 */

export const AGENT_VERSION = '4.0.0'

/**
 * Bangun objek provenance.
 * @returns {{agent:string, agentVersion:string, role:string, model:string,
 *   provider:string, mode:string, promptVersion:string, generatedAt:string}}
 */
export function buildProvenance({ role, model, provider, mode, promptVersion }) {
  return {
    agent: 'flows-agent',
    agentVersion: AGENT_VERSION,
    role,
    model,
    provider,
    mode,
    promptVersion,
    generatedAt: new Date().toISOString(),
  }
}

/** Tandai hasil kerja dengan provenance (salinan baru). */
export function withProvenance(result, provenance) {
  return { ...result, aiGenerated: provenance }
}

/** Apakah sebuah hasil kerja dihasilkan AI. */
export function isAiGenerated(result) {
  return Boolean(result && result.aiGenerated && result.aiGenerated.agent === 'flows-agent')
}
