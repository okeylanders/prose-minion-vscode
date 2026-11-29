import type { TokenUsage } from '@messages';

export const WINDOW_TOKEN_USAGE_LABEL = 'Tokens Processed';

export function windowTokenUsageDescription(usage: TokenUsage): [string, string] {
  return [
    'Total tokens processed by every Prose Minion request in this VS Code window, across all turns, tabs and tools. ' +
      "It isn't what's cached, and it isn't this room's context.",
    `Prompt ${usage.promptTokens.toLocaleString()} · completion ${usage.completionTokens.toLocaleString()}. ` +
      'Retained history is counted again each time it is sent.'
  ];
}
