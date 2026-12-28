/**
 * What the agent engine appends to a reply cut off at its output ceiling
 * (`finishReason: 'length'`): a rule, then the notice. Shared, so a reader
 * that splits a reply's tail (the Workshop's trailers) can set it aside
 * before it looks for frames, and an unclosed frame never swallows it
 * (ADR 2026-11-05, amendment 2026-12-17b).
 */
export const AGENT_RUN_TRUNCATED_NOTICE = '⚠️ Response truncated. Increase Max Tokens in settings.';

export const AGENT_RUN_TRUNCATED_SUFFIX = `\n\n---\n\n${AGENT_RUN_TRUNCATED_NOTICE}`;

/** The same, for a ceiling that isn't the writer's setting (`maxTokensIsSetting` absent): Max Tokens can't help. */
export const AGENT_RUN_TRUNCATED_FIXED_SUFFIX = '\n\n---\n\n⚠️ Response truncated. It reached this request’s fixed length limit.';

/** The engine's notice at the end of a reply, whichever it wrote. */
export function agentRunTruncationSuffixOf(reply: string): string | undefined {
  return [AGENT_RUN_TRUNCATED_SUFFIX, AGENT_RUN_TRUNCATED_FIXED_SUFFIX].find((suffix) => reply.endsWith(suffix));
}

/**
 * The host's line for a reply that reached its output ceiling with no words
 * in it (ADR 2026-07-10, addendum 2026-12-22 T7). It names thinking only when
 * the provider reported it as more than half the output, as Draft Edit's own
 * line does, and the settings that give the reply more room: Max Tokens only
 * when the ceiling came from it (`fromSetting`).
 */
export function noReplyAtCeilingNotice(spent: { outputTokens?: number; reasoningTokens?: number }, fromSetting = false): string {
  const { outputTokens: output, reasoningTokens: thinking } = spent;
  const cause = thinking !== undefined && output !== undefined && thinking * 2 > output
    ? `The model spent ${thinking.toLocaleString('en-US')} of its ${output.toLocaleString('en-US')} output tokens thinking and reached its limit before it wrote a reply.`
    : 'The model reached its output limit before it wrote a reply.';
  return `${cause} Lower its Reasoning in the model picker${fromSetting ? ', raise Max Tokens in settings,' : ''} or choose another model.`;
}

/**
 * What retained history keeps in the place of a reply the host had to write
 * (`replySource: 'host-fallback'`; ADR 2026-07-10, addendum 2026-12-22b T9):
 * never the host's line, which a later request would show the model as its
 * own words. One fixed text. Nothing reads it back: whether the host wrote a
 * turn is the run's own fact, never a match on this.
 */
export const AGENT_RUN_NO_REPLY_NOTE = '[Note from the app, not a reply: no reply was written to the message above.]';
