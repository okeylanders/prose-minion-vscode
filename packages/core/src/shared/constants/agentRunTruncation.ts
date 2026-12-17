/**
 * What the agent engine appends to a reply cut off at its output ceiling
 * (`finishReason: 'length'`): a rule, then the notice. Shared, so a reader
 * that splits a reply's tail (the Workshop's trailers) can set it aside
 * before it looks for frames, and an unclosed frame never swallows it
 * (ADR 2026-11-05, amendment 2026-12-17b).
 */
export const AGENT_RUN_TRUNCATED_NOTICE = '⚠️ Response truncated. Increase Max Tokens in settings.';

export const AGENT_RUN_TRUNCATED_SUFFIX = `\n\n---\n\n${AGENT_RUN_TRUNCATED_NOTICE}`;
