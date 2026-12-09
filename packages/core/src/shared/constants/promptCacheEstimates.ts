/** User-facing guideline; Meta does not guarantee an in-memory cache lifetime. */
export const META_MUSE_CACHE_ESTIMATE_SECONDS = 300;

const META_MUSE_CACHE_ESTIMATE_MODELS = new Set([
  'meta/muse-spark-1.1',
  'meta/muse-spark-1.2',
  'meta/muse-spark-1.3',
  'meta/muse-wonder'
]);

/** Keep the estimate policy and its visible disclaimer on the same model set. */
export function isMetaMuseCacheEstimateModel(model: string): boolean {
  return META_MUSE_CACHE_ESTIMATE_MODELS.has(model.replace(/^~/, '').split(':')[0]);
}

/** Observed in repeat requests through Vertex and Google AI Studio, 2026-11-29. */
export const GOOGLE_IMPLICIT_CACHE_ESTIMATE_SECONDS = 180;
const GOOGLE_IMPLICIT_CACHE_ESTIMATE_MODELS = new Set(['google/gemini-4-neon']);

export function isGoogleImplicitCacheEstimateModel(model: string): boolean {
  return GOOGLE_IMPLICIT_CACHE_ESTIMATE_MODELS.has(model.replace(/^~/, '').split(':')[0]);
}

/** Display guideline for GLM 5.4. Its serving providers do not publish a common lifetime. */
export const GLM_5_4_CACHE_ESTIMATE_SECONDS = 300;
const GLM_5_4_CACHE_ESTIMATE_MODELS = new Set(['z-ai/glm-5.4', 'z-ai/glm-5.4-20261202']);

export function isGlm54CacheEstimateModel(model: string): boolean {
  return GLM_5_4_CACHE_ESTIMATE_MODELS.has(model.replace(/^~/, '').split(':')[0]);
}
