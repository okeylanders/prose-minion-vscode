/**
 * OpenRouter Models
 * Fetches and manages available models from OpenRouter API
 */

import { LogSink } from '@/platform';
import type { InferenceTokenRates } from '@shared/utils/inferenceCost';

export interface OpenRouterModel {
  id: string;
  name: string;
  description?: string;
  created?: number;
  family?: string;
  knowledge_cutoff?: string;
  expiration_date?: string;
  isFallback?: boolean;
  pricing: {
    prompt: string;
    completion: string;
    /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter catalog field names. */
    /** Read only through `getCachedTokenRates`; absent for a model with no cache pricing. */
    input_cache_read?: string;
    input_cache_write?: string;
    input_cache_write_1h?: string;
    /* eslint-enable @typescript-eslint/naming-convention */
  };
  context_length: number;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter catalog field names.
  top_provider?: { max_completion_tokens?: number | null; context_length?: number | null } | null;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire field.
  supported_parameters?: unknown;
  /**
   * The model's reasoning options, as the catalog gives them; read only
   * through `getCachedAlwaysReasons`. `mandatory: true` marks a model that
   * always reasons and rejects `effort: 'none'` (PR #181 F-01).
   */
  reasoning?: unknown;
  /**
   * What the model takes and gives, as the catalog states it; read only
   * through `getCachedSeesImages` (`input_modalities`, ADR 2026-12-09 D9).
   */
  architecture?: unknown;
}

export interface OpenRouterModelsResponse {
  data: OpenRouterModel[];
}

export interface CuratedOpenRouterModel {
  id: string;
  name: string;
  family: string;
  description: string;
}

/**
 * Curated list of models for Category Search.
 * Includes both direct and reasoning models for
 * semantic matching; the selected model owns its own reasoning behavior.
 */
export const CATEGORY_MODELS: CuratedOpenRouterModel[] = [
  {
    id: 'meta/muse-spark-1.1',
    name: 'Muse Spark 1.1',
    family: 'Muse',
    description: 'Meta\'s multimodal reasoning model with 1M context; increasingly strong for nuanced category matching and context-heavy editorial search'
  },
  {
    id: 'meta/muse-spark-1.2',
    name: 'Muse Spark 1.2',
    family: 'Muse',
    description: 'Meta\'s newer 1M-context multimodal Muse checkpoint, with stronger coding and agentic execution while 1.1 remains available for its distinct editorial voice'
  },
  {
    id: 'meta/muse-spark-1.3',
    name: 'Muse Spark 1.3',
    family: 'Muse',
    description: 'Meta\'s 1M-context multimodal Muse Spark checkpoint for context-heavy editorial search'
  },
  {
    id: 'meta/muse-wonder',
    name: 'Muse Wonder',
    family: 'Muse',
    description: 'Premium 1M-context Meta reasoner for complex editorial search; prose quality in Prose Minion is unverified'
  },
  {
    id: 'meta/muse-ember',
    name: 'Muse Ember',
    family: 'Muse',
    description: 'Low-cost 1M-context reasoning model for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'meta/muse-glimmer-1.5',
    name: 'Muse Glimmer 1.5',
    family: 'Muse',
    description: 'Open-weight 1M-context reasoner for structured category matching.'
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    name: 'Claude Sonnet 4.5',
    family: 'Claude Sonnet',
    description: 'High-quality category matching with strong instruction following and nuanced prose judgment'
  },
  {
    id: 'anthropic/claude-sonnet-4.6',
    name: 'Claude Sonnet 4.6',
    family: 'Claude Sonnet',
    description: 'Anthropic\'s latest Sonnet model with stronger coding, agentic reliability, and long-context performance'
  },
  {
    id: 'anthropic/claude-sonnet-5',
    name: 'Claude Sonnet 5',
    family: 'Claude Sonnet',
    description: '1M-context Sonnet model with adaptive reasoning for professional writing and agentic work'
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    name: 'Claude Sonnet 5.5',
    family: 'Claude Sonnet',
    description: '1M-context Sonnet model for everyday prose analysis, writing assistance, and long-context editorial work'
  },
  {
    id: 'anthropic/claude-sonnet-5.6',
    name: 'Claude Sonnet 5.6',
    family: 'Claude Sonnet',
    description: '1M-context Anthropic model with mandatory reasoning for category matching across long passages.'
  },
  {
    id: 'anthropic/claude-haiku-4.5',
    name: 'Claude Haiku 4.5',
    family: 'Claude Haiku',
    description: 'Anthropic\'s fastest and most efficient model with frontier-level capabilities'
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    family: 'Claude Haiku',
    description: 'Fast 1M-context Anthropic model with adjustable reasoning for responsive category matching'
  },
  {
    id: 'anthropic/claude-opus-4.5',
    name: 'Claude Opus 4.5',
    family: 'Claude Opus',
    description: 'Anthropic\'s frontier reasoning model for complex tasks and agentic workflows'
  },
  {
    id: 'anthropic/claude-opus-4.6',
    name: 'Claude Opus 4.6',
    family: 'Claude Opus',
    description: 'Anthropic\'s strongest model for complex agentic workflows and extended sessions'
  },
  {
    id: 'anthropic/claude-opus-4.8',
    name: 'Claude Opus 4.8',
    family: 'Claude Opus',
    description: 'Anthropic\'s newest Opus model with 1M context, stronger agentic reasoning, and premium long-form analysis quality'
  },
  {
    id: 'anthropic/claude-opus-5.5',
    name: 'Claude Opus 5.5',
    family: 'Claude Opus',
    description: '1M-context premium reasoner for difficult category matching and long editorial inputs'
  },
  {
    id: 'anthropic/claude-opus-5.6',
    name: 'Claude Opus 5.6',
    family: 'Claude Opus',
    description: '1M-context flagship with mandatory reasoning for complex category matching.'
  },
  {
    id: 'anthropic/claude-fable-5.2',
    name: 'Claude Fable 5.2',
    family: 'Claude Fable',
    description: 'Premium 1M-context model with mandatory reasoning for complex category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'openai/gpt-5.4-mini',
    name: 'GPT-5.4 Mini',
    family: 'GPT-5.4',
    description: 'Cost-efficient OpenAI model for structured category matching and high-throughput utility tasks'
  },
  {
    id: 'openai/gpt-5.4-nano',
    name: 'GPT-5.4 Nano',
    family: 'GPT-5.4',
    description: 'Fast, low-cost OpenAI model for lightweight category matching'
  },
  {
    id: 'openai/gpt-5.5-pro',
    name: 'GPT-5.5 Pro',
    family: 'GPT-5.5',
    description: 'Premium GPT-5.5 variant for high-accuracy category matching on difficult/ambiguous inputs'
  },
  {
    id: 'openai/gpt-6-luna',
    name: 'GPT-6 Luna',
    family: 'GPT-6',
    description: 'Fast, low-cost GPT-6 tier with 1.05M context for high-volume category matching'
  },
  {
    id: 'openai/gpt-6-luna-pro',
    name: 'GPT-6 Luna Pro',
    family: 'GPT-6',
    description: 'GPT-6 Luna with Pro reasoning mode for more difficult category matching at Luna token rates'
  },
  {
    id: 'openai/gpt-6-sol',
    name: 'GPT-6 Sol',
    family: 'GPT-6',
    description: 'Cost-efficient high-end GPT-6 tier with 1.05M context for demanding category matching'
  },
  {
    id: 'openai/gpt-6-sol-pro',
    name: 'GPT-6 Sol Pro',
    family: 'GPT-6',
    description: 'GPT-6 Sol with Pro reasoning mode for complex and ambiguous category matching'
  },
  {
    id: 'openai/gpt-6.1-terra',
    name: 'GPT-6.1 Terra',
    family: 'GPT-6.1',
    description: 'Mid-tier 1.05M-context model with optional reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'openai/gpt-6.1-terra-pro',
    name: 'GPT-6.1 Terra Pro',
    family: 'GPT-6.1',
    description: 'Terra 6.1 with mandatory Pro reasoning for difficult category matching; may use more output tokens at the same token rates'
  },
  {
    id: 'openai/gpt-6.1-sol',
    name: 'GPT-6.1 Sol',
    family: 'GPT-6.1',
    description: 'Updated Sol reasoning model with 1.05M context for demanding category matching'
  },
  {
    id: 'openai/gpt-6.1-sol-pro',
    name: 'GPT-6.1 Sol Pro',
    family: 'GPT-6.1',
    description: 'GPT-6.1 Sol with Pro reasoning mode for complex and ambiguous category matching'
  },
  {
    id: 'openai/gpt-6-astra',
    name: 'GPT-6 Astra',
    family: 'GPT-6',
    description: 'OpenAI frontier reasoning model with 1.05M context and structured-output support for complex category matching'
  },
  {
    id: 'openai/gpt-6-astra-pro',
    name: 'GPT-6 Astra Pro',
    family: 'GPT-6',
    description: 'Premium 1.05M-context reasoning model for complex category matching'
  },
  {
    id: 'openai/gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    family: 'GPT-6.2',
    description: 'Lower-cost GPT-6.2 tier for category matching. 1.05M context and mandatory reasoning.'
  },
  {
    id: 'openai/gpt-6.2-sol-pro',
    name: 'GPT-6.2 Sol Pro',
    family: 'GPT-6.2',
    description: 'Sol served in Pro reasoning mode. May use substantially more output tokens at the same token rates.'
  },
  {
    id: 'openai/gpt-6.2-astra',
    name: 'GPT-6.2 Astra',
    family: 'GPT-6.2',
    description: 'Flagship GPT-6.2 tier for complex category matching. 1.05M context and mandatory reasoning.'
  },
  {
    id: 'openai/gpt-6.2-astra-pro',
    name: 'GPT-6.2 Astra Pro',
    family: 'GPT-6.2',
    description: 'Astra served in Pro reasoning mode. May use substantially more output tokens at the same token rates.'
  },
  {
    id: 'openai/gpt-6.3-astra',
    name: 'GPT-6.3 Astra',
    family: 'GPT-6.3',
    description: 'Flagship GPT-6.3 model with 1.05M context for complex category matching.'
  },
  {
    id: 'openai/gpt-oss-120b:nitro',
    name: 'GPT-OSS 120B Nitro',
    family: 'GPT-OSS',
    description: 'Default for Category Search; OpenAI\'s open-weight reasoner routed to the highest-throughput available provider for extremely fast semantic matching'
  },
  {
    id: 'upstage/solar-mini4',
    name: 'Solar Mini 4',
    family: 'Solar',
    description: 'Low-cost 524K-context text model for high-volume category matching and utility analysis'
  },
  {
    id: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    family: 'Gemini 2.5',
    description: 'Google\'s fast model'
  },
  {
    id: 'google/gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    family: 'Gemini 2.5',
    description: 'Google advanced model'
  },
  {
    id: 'google/gemini-3-flash-preview',
    name: 'Gemini 3 Flash Preview',
    family: 'Gemini 3',
    description: 'High-speed thinking model for agentic workflows with near Pro-level reasoning at lower latency'
  },
  {
    id: 'google/gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro Preview',
    family: 'Gemini 3.1',
    description: 'Google\'s flagship frontier model'
  },
  {
    id: 'google/gemini-3.1-flash-lite-preview',
    name: 'Gemini 3.1 Flash Lite Preview',
    family: 'Gemini 3.1',
    description: 'High-efficiency Gemini model for large category lists and high-volume matching'
  },
  {
    id: 'google/gemini-3.5-flash',
    name: 'Gemini 3.5 Flash',
    family: 'Gemini 3.5',
    description: 'Latest Gemini 3.5 fast tier — strong reasoning at high throughput for large category lists'
  },
  {
    id: 'google/gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    family: 'Gemini 3.6',
    description: 'Newest Gemini fast tier — quick, low-cost matching with long context for large category lists'
  },
  {
    id: 'google/gemini-3.7-flash',
    name: 'Gemini 3.7 Flash',
    family: 'Gemini 3.7',
    description: 'Google\'s newest 1M-context Flash model for responsive multimodal reasoning and reliable multi-step category matching'
  },
  {
    id: 'google/gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    family: 'Gemini 3.8',
    description: 'Google\'s most intelligent 1M-context Flash model for responsive multimodal reasoning and complex multi-step category matching'
  },
  {
    id: 'google/gemini-4-argon',
    name: 'Gemini 4 Argon',
    family: 'Gemini 4',
    description: 'Google\'s flagship 1M-context reasoning model for complex category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'google/gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    family: 'Gemini 4',
    description: '1M-context model with mandatory reasoning for complex category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'google/gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    family: 'Gemini 4',
    description: '1M-context multimodal model with mandatory reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'google/gemini-helium',
    name: 'Gemini Helium',
    family: 'Gemini',
    description: '1M-context successor to Gemini Hydrogen with mandatory reasoning and structured output for category matching.'
  },
  {
    id: 'google/gemini-4-neon',
    name: 'Gemini 4 Neon',
    family: 'Gemini 4',
    description: '1M-context model with mandatory reasoning and structured output for complex category matching. Prose quality in Prose Minion is unverified.'
  },
  {
    id: 'deepseek/deepseek-v4-flash',
    name: 'DeepSeek V4 Flash',
    family: 'DeepSeek V4',
    description: 'Low-cost 1M-context model for fast category matching over larger inputs'
  },
  {
    id: 'deepseek/deepseek-v4-flash-0731',
    name: 'DeepSeek V4 Flash 0731',
    family: 'DeepSeek V4',
    description: 'Updated 1.31M-context Flash checkpoint with strong tool use and structured-output support for fast, inexpensive category matching'
  },
  {
    id: 'deepseek/deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    family: 'DeepSeek V4',
    description: '1M-context multimodal Flash model for inexpensive category matching'
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    name: 'DeepSeek V4.1 Flash 1017',
    family: 'DeepSeek V4',
    description: 'October 17 Flash snapshot with 1M context and optional reasoning for inexpensive category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    family: 'Kimi K3',
    description: '1M-context multimodal model with optional reasoning for complex category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'minimax/minimax-m3.1-flash',
    name: 'MiniMax M3.1 Flash',
    family: 'MiniMax',
    description: 'Low-cost 1M-context multimodal model with mandatory reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'minimax/minimax-m4',
    name: 'MiniMax M4',
    family: 'MiniMax',
    description: '1M-context multimodal flagship with mandatory reasoning for complex category matching'
  },
  {
    id: 'amazon/ergo-1.0',
    name: 'Amazon Ergo',
    family: 'Amazon Ergo',
    description: '1M-context text model with mandatory reasoning for complex category matching'
  },
  {
    id: 'tencent/hy4',
    name: 'Hy4',
    family: 'Tencent Hy',
    description: '1M-context model with optional reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'tencent/hy4-flash',
    name: 'Hy4 Flash',
    family: 'Tencent Hy',
    description: 'Low-cost 1M-context model with optional reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'tencent/hy4.1-flash',
    name: 'Hy4.1 Flash',
    family: 'Tencent Hy',
    description: 'Low-cost 1M-context model with optional reasoning for category matching.'
  },
  {
    id: 'subquadratic/subq-savant-1.5',
    name: 'SubQ Savant 1.5',
    family: 'SubQ',
    description: '4.19M-context model with mandatory reasoning for searching across long documents. OpenRouter requires allowing provisional providers.'
  },
  {
    id: 'prime-intellect/intellect-4',
    name: 'INTELLECT-4',
    family: 'INTELLECT',
    description: 'Open-weight 1M-context text reasoner for structured category matching.'
  },
  {
    id: 'inclusionai/ling-3.2-flash:free',
    name: 'Ling 3.2 Flash (free)',
    family: 'Ling',
    description: 'Rate-limited free route with 1M context and optional reasoning for category matching.'
  },
  {
    id: 'stepfun/step-3.7-flash',
    name: 'Step 3.7 Flash',
    family: 'Step',
    description: 'Fast multimodal StepFun model with strong throughput for category matching, quick rewrites, and utility analysis'
  },
  {
    id: 'stepfun/step-5-preview',
    name: 'Step 5 Preview',
    family: 'Step',
    description: '1M-context StepFun preview for long-document category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'qwen/qwen3.6-flash',
    name: 'Qwen3.6 Flash',
    family: 'Qwen3.6',
    description: 'Fast 1M-context model for inexpensive category search and utility tasks'
  },
  {
    id: 'qwen/qwen3.7-max',
    name: 'Qwen3.7 Max',
    family: 'Qwen3.7',
    description: 'Flagship Qwen3.7 model with 1M context and strong agentic instruction following'
  },
  {
    id: 'qwen/qwen3.8-flash',
    name: 'Qwen3.8 Flash',
    family: 'Qwen3.8',
    description: 'Fast 1M-context multimodal model for responsive category matching and inexpensive utility analysis'
  },
  {
    id: 'qwen/qwen3.8-max-0902',
    name: 'Qwen3.8 Max 0902',
    family: 'Qwen3.8',
    description: '1M-context multimodal reasoner for complex category matching'
  },
  {
    id: 'qwen/qwen3.8-max-prime',
    name: 'Qwen3.8 Max Prime',
    family: 'Qwen3.8',
    description: 'Higher-throughput 1M-context multimodal reasoner for complex category matching at a higher token price'
  },
  {
    id: 'qwen/qwen4-max',
    name: 'Qwen4 Max',
    family: 'Qwen4',
    description: '1M-context flagship model with optional reasoning for category matching; prose quality in Prose Minion is unverified'
  },
  {
    id: 'mistralai/mistral-small-2603',
    name: 'Mistral Small 4',
    family: 'Mistral Small',
    description: 'Current low-cost Mistral model with strong general instruction following'
  },
  {
    id: 'mistralai/mistral-medium-3-5',
    name: 'Mistral Medium 3.5',
    family: 'Mistral Medium',
    description: 'Mid-premium Mistral model for more complex category matching and structured prose analysis'
  },
  {
    id: 'mistralai/mistral-5-flash',
    name: 'Mistral 5 Flash',
    family: 'Mistral 5',
    description: 'Low-cost 1M-context model with mandatory reasoning and structured output for category matching.'
  },
  {
    id: 'mistralai/mistral-5-nano',
    name: 'Mistral 5 Nano',
    family: 'Mistral 5',
    description: 'Low-cost 1M-context model with mandatory reasoning for high-volume category matching.'
  },
  {
    id: 'openai/gpt-5.2',
    name: 'GPT-5.2',
    family: 'GPT-5.2',
    description: 'Latest frontier-grade model with adaptive reasoning for dynamic complexity handling'
  },
  {
    id: 'openai/gpt-5.2-pro',
    name: 'GPT-5.2 Pro',
    family: 'GPT-5.2',
    description: '$$$ OpenAI\'s most advanced model (~6x Opus price) for complex agentic tasks'
  },
  {
    id: 'openai/gpt-5.4',
    name: 'GPT-5.4',
    family: 'GPT-5.4',
    description: 'OpenAI\'s latest frontier model for professional work with stronger tool use and long-context performance'
  },
  {
    id: 'openai/gpt-5.4-pro',
    name: 'GPT-5.4 Pro',
    family: 'GPT-5.4',
    description: '$$$ Maximum-capability GPT-5.4 variant for complex, high-stakes multi-step tasks'
  },
  {
    id: 'openai/gpt-chat-latest',
    name: 'GPT Chat Latest',
    family: 'GPT Chat',
    description: 'OpenAI stable chat alias that tracks the latest Instant chat model for conversational utility work'
  },
  {
    id: 'mistralai/mistral-large-2407',
    name: 'Mistral Large 2407',
    family: 'Mistral Large',
    description: 'Available 131K-context Mistral Large checkpoint for multilingual category matching'
  },
  {
    id: 'mistralai/mistral-large-4-0',
    name: 'Mistral Large 4',
    family: 'Mistral Large',
    description: 'Long-context Mistral model with text and image input, reasoning, and structured output for complex category matching'
  },
  {
    id: 'z-ai/glm-4.7',
    name: 'GLM 4.7',
    family: 'GLM 4',
    description: 'Z.AI\'s latest flagship model with enhanced programming and stable multi-step reasoning for complex agent tasks'
  },
  {
    id: 'z-ai/glm-4.7-flash',
    name: 'GLM 4.7 Flash',
    family: 'GLM 4',
    description: 'Fast variant of GLM 4.7 — low-latency category matching with the same reasoning lineage'
  },
  {
    id: 'z-ai/glm-5.1',
    name: 'GLM 5.1',
    family: 'GLM 5',
    description: 'Z.AI\'s newest flagship for predictable structured matching with improved reliability'
  },
  {
    id: 'z-ai/glm-5.2',
    name: 'GLM 5.2',
    family: 'GLM 5',
    description: 'Z.AI\'s GLM 5.2 flagship with 1M context and stronger long-horizon reasoning for structured category matching'
  },
  {
    id: 'z-ai/glm-5.3-prime',
    name: 'GLM 5.3 Prime',
    family: 'GLM 5',
    description: 'Higher-throughput 1M-context text reasoner for complex category matching at a higher token price'
  },
  {
    id: 'z-ai/glm-5.3-flash',
    name: 'GLM 5.3 Flash',
    family: 'GLM 5',
    description: 'Fast 1.31M-context multimodal model with structured-output support for responsive, low-cost category matching'
  },
  {
    id: 'z-ai/glm-5.3-flashx',
    name: 'GLM 5.3 FlashX',
    family: 'GLM 5',
    description: 'High-speed 1M-context multimodal GLM variant for responsive category matching'
  },
  {
    id: 'z-ai/glm-5.4',
    name: 'GLM 5.4',
    family: 'GLM 5',
    description: '1M-context GLM flagship with structured output for complex category matching'
  },
  {
    id: 'x-ai/grok-4.7',
    name: 'Grok 4.7',
    family: 'Grok 4',
    description: '500K-context frontier reasoner for complex category matching'
  },
  {
    id: 'xiaomi/mimo-v2.6-flash',
    name: 'MiMo V2.6 Flash',
    family: 'MiMo V2.6',
    description: 'Low-cost 1M-context multimodal model for category matching'
  },
  {
    id: 'xiaomi/mimo-v2.6-pro',
    name: 'MiMo V2.6 Pro',
    family: 'MiMo V2.6',
    description: '1M-context multimodal model for complex category matching'
  },
  {
    id: 'xiaomi/mimo-v2.6-pro-ultraspeed',
    name: 'MiMo V2.6 Pro UltraSpeed',
    family: 'MiMo V2.6',
    description: 'Higher-throughput 1M-context Pro route for responsive category matching'
  },
];

/**
 * Curated list of recommended models for prose analysis ( Prose Excerpt Assistant )
 * Updated as of 2026
 * Grouped by provider family and version progression
 */
export const RECOMMENDED_MODELS: CuratedOpenRouterModel[] = [
  {
    id: 'meta/muse-spark-1.1',
    name: 'Muse Spark 1.1',
    family: 'Muse',
    description: 'Meta\'s multimodal reasoning model with 1M context. A strong fit for manuscript-scale critique, mixed-media context, and exploratory editorial work.'
  },
  {
    id: 'meta/muse-spark-1.2',
    name: 'Muse Spark 1.2',
    family: 'Muse',
    description: 'Meta\'s newer 1M-context multimodal Muse checkpoint. Stronger coding and agentic execution, retained alongside 1.1 so writers can choose between their distinct voices.'
  },
  {
    id: 'meta/muse-spark-1.3',
    name: 'Muse Spark 1.3',
    family: 'Muse',
    description: 'Meta\'s 1M-context multimodal Muse Spark checkpoint for sustained manuscript work and editorial planning.'
  },
  {
    id: 'meta/muse-wonder',
    name: 'Muse Wonder',
    family: 'Muse',
    description: 'Premium 1M-context Meta reasoning model for complex, long-running work. Accepts text, images, video, audio, and PDFs; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'meta/muse-ember',
    name: 'Muse Ember',
    family: 'Muse',
    description: 'Low-cost 1M-context multimodal model with mandatory reasoning. An opt-in choice for editorial and utility work; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'meta/muse-glimmer-1.5',
    name: 'Muse Glimmer 1.5',
    family: 'Muse',
    description: 'Open-weight 30B model with 1M context and mandatory reasoning. Try it for structured feedback and mixed-media context.'
  },
  {
    id: 'anthropic/claude-opus-4.1',
    name: 'Claude Opus 4.1',
    family: 'Claude Opus',
    description: 'The creative heavyweight. Unequalled nuance and depth in storytelling; writes with a distinctive, sophisticated voice.'
  },
  {
    id: 'anthropic/claude-haiku-4.5',
    name: 'Claude Haiku 4.5',
    family: 'Claude Haiku',
    description: 'Anthropic\'s fastest efficient model. Perfect for quick grammar checks, style flag detection, and word frequency analysis.'
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    family: 'Claude Haiku',
    description: 'Fast 1M-context Anthropic model with adjustable reasoning. An opt-in choice for quick checks, dictionary work, and high-volume editorial tasks.'
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    name: 'Claude Sonnet 4.5',
    family: 'Claude Sonnet',
    description: 'Top-tier powerhouse. Exceptional at natural prose, deep subtext, and complex narrative construction. (Recommended)'
  },
  {
    id: 'anthropic/claude-sonnet-4.6',
    name: 'Claude Sonnet 4.6',
    family: 'Claude Sonnet',
    description: 'Most capable Sonnet generation with improved coding, reasoning consistency, and 1M-context readiness for long workflows.'
  },
  {
    id: 'anthropic/claude-sonnet-5',
    name: 'Claude Sonnet 5',
    family: 'Claude Sonnet',
    description: '1M-context Sonnet model with adaptive reasoning for prose analysis, coding, agents, and professional writing workflows.'
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    name: 'Claude Sonnet 5.5',
    family: 'Claude Sonnet',
    description: 'Anthropic\'s Sonnet model with 1M context and mandatory reasoning for everyday prose analysis, writing assistance, and sustained editorial conversations.'
  },
  {
    id: 'anthropic/claude-sonnet-5.6',
    name: 'Claude Sonnet 5.6',
    family: 'Claude Sonnet',
    description: '1M-context Sonnet with mandatory reasoning. Try it for everyday prose analysis and sustained editorial conversations.'
  },
  {
    id: 'anthropic/claude-fable-5',
    name: 'Claude Fable 5',
    family: 'Claude Fable',
    description: 'Anthropic\'s Mythos-class model for autonomous knowledge work and coding. 1M context with reasoning support for deep prose analysis, manuscript-scale critique, and complex revision planning.'
  },
  {
    id: 'anthropic/claude-fable-5.1',
    name: 'Claude Fable 5.1',
    family: 'Claude Fable',
    description: 'Anthropic\'s upgraded Fable model with 1M context, more concise planning, and stronger long-running knowledge work. Retained alongside Fable 5 so writers can compare their editorial voices.'
  },
  {
    id: 'anthropic/claude-fable-5.2',
    name: 'Claude Fable 5.2',
    family: 'Claude Fable',
    description: 'Premium 1M-context model with mandatory reasoning for demanding editorial work. Retained alongside earlier Fable choices; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'anthropic/claude-opus-4.5',
    name: 'Claude Opus 4.5',
    family: 'Claude Opus',
    description: 'Anthropic\'s frontier reasoning model optimized for complex software engineering and agentic workflows. Strong multimodal capabilities with improved robustness. Supports extended context and multi-step planning.'
  },
  {
    id: 'anthropic/claude-opus-4.6',
    name: 'Claude Opus 4.6',
    family: 'Claude Opus',
    description: 'Anthropic\'s strongest model for sustained knowledge work. Exceptional coherence across long outputs and extended sessions. Near-production-ready prose in a single pass with deep contextual understanding.'
  },
  {
    id: 'anthropic/claude-opus-4.7',
    name: 'Claude Opus 4.7',
    family: 'Claude Opus',
    description: 'Anthropic\'s latest Opus model for long-running reasoning, sustained context, and premium prose analysis workflows.'
  },
  {
    id: 'anthropic/claude-opus-4.8',
    name: 'Claude Opus 4.8',
    family: 'Claude Opus',
    description: 'Anthropic\'s newest Opus model. 1M context, improved agentic reasoning, and premium long-form prose analysis for difficult scenes and manuscript-scale critique.'
  },
  {
    id: 'anthropic/claude-opus-5',
    name: 'Claude Opus 5',
    family: 'Claude Opus',
    description: 'Anthropic\'s most capable model. Careful, sustained work on a long manuscript — deep revision passes, structural analysis, and feedback that holds together across a whole chapter. Slower and pricier, strongest judgment.'
  },
  {
    id: 'anthropic/claude-opus-5.5',
    name: 'Claude Opus 5.5',
    family: 'Claude Opus',
    description: 'Premium 1M-context reasoner for sustained manuscript critique and complex editorial work.'
  },
  {
    id: 'anthropic/claude-opus-5.6',
    name: 'Claude Opus 5.6',
    family: 'Claude Opus',
    description: '1M-context Anthropic flagship with mandatory reasoning. Try it for manuscript critique and revision planning.'
  },
  {
    id: 'upstage/solar-mini4',
    name: 'Solar Mini 4',
    family: 'Solar',
    description: 'Compact 35B-parameter mixture-of-experts model with 3B active parameters and 524K context. An opt-in low-cost choice for dictionary alternatives, category search, and exploratory prose work.'
  },
  {
    id: 'deepseek/deepseek-v3.1-terminus',
    name: 'DeepSeek V3.1 Terminus',
    family: 'DeepSeek V3',
    description: 'Optimized for complex tasks. Strong general reasoning for structured text analysis and coding.'
  },
  {
    id: 'deepseek/deepseek-v3.2-exp',
    name: 'DeepSeek V3.2 Exp',
    family: 'DeepSeek V3',
    description: 'Experimental sparse attention model. Good for long-context chapter analysis.'
  },
  {
    id: 'deepseek/deepseek-v3.2',
    name: 'DeepSeek V3.2',
    family: 'DeepSeek V3',
    description: 'Stable V3.2 release. Sparse-attention long-context model suited to manuscript-scale critique and consistency checks.'
  },
  {
    id: 'deepseek/deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    family: 'DeepSeek V4',
    description: 'Large MoE model with 1M context. Strong value option for deep structural critique, long manuscript context, and reasoning-heavy writing tasks.'
  },
  {
    id: 'deepseek/deepseek-v4-pro-0813',
    name: 'DeepSeek V4 Pro 0813',
    family: 'DeepSeek V4',
    description: 'Production/GA V4 Pro checkpoint with 1M context and 384K maximum output. Substantially improved for tool use, agents, and production workflows while retaining the V4 Pro foundation.'
  },
  {
    id: 'deepseek/deepseek-v4-flash',
    name: 'DeepSeek V4 Flash',
    family: 'DeepSeek V4',
    description: 'Efficiency-focused 1M-context model. Good for fast dictionary work, rewrites, and budget long-context analysis.'
  },
  {
    id: 'deepseek/deepseek-v4-flash-0731',
    name: 'DeepSeek V4 Flash 0731',
    family: 'DeepSeek V4',
    description: 'Updated 1.31M-context Flash checkpoint with excellent value for fast, structured long-context analysis and utility rewriting.'
  },
  {
    id: 'deepseek/deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    family: 'DeepSeek V4',
    description: 'Low-cost 1M-context multimodal model for long-context critique and utility rewriting.'
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    name: 'DeepSeek V4.1 Flash 1017',
    family: 'DeepSeek V4',
    description: 'October 17 Flash snapshot with 1M context, optional reasoning, tools, and structured outputs. An opt-in choice for low-cost long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'minimax/minimax-m3.1-flash',
    name: 'MiniMax M3.1 Flash',
    family: 'MiniMax',
    description: 'Low-cost 1M-context multimodal model with mandatory reasoning, tools, and structured outputs. An opt-in choice for editorial analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'minimax/minimax-m4',
    name: 'MiniMax M4',
    family: 'MiniMax',
    description: '1M-context flagship with text, image, and video input, mandatory reasoning, and tools. Try it for long-document analysis.'
  },
  {
    id: 'amazon/ergo-1.0',
    name: 'Amazon Ergo',
    family: 'Amazon Ergo',
    description: '1M-context text model with mandatory reasoning and tool support on compatible routes. Try it for multi-step editorial analysis.'
  },
  {
    id: 'tencent/hy4',
    name: 'Hy4',
    family: 'Tencent Hy',
    description: '1M-context text and image model with optional reasoning and structured output. An opt-in choice for editorial work; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'tencent/hy4-flash',
    name: 'Hy4 Flash',
    family: 'Tencent Hy',
    description: 'Low-cost 1M-context text and image model with optional reasoning and structured output. An opt-in choice for editorial work; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'tencent/hy4.1-flash',
    name: 'Hy4.1 Flash',
    family: 'Tencent Hy',
    description: 'Low-cost 1M-context Tencent model with text and image input and optional reasoning. Try it for frequent editorial checks.'
  },
  {
    id: 'subquadratic/subq-savant-1.5',
    name: 'SubQ Savant 1.5',
    family: 'SubQ',
    description: '4.19M context and 32K maximum output, with mandatory reasoning. Try it for questions across long documents. OpenRouter requires allowing provisional providers.'
  },
  {
    id: 'prime-intellect/intellect-4',
    name: 'INTELLECT-4',
    family: 'INTELLECT',
    description: 'Open-weight 1M-context text model with mandatory reasoning. Try it for multi-step analysis and long-document questions.'
  },
  {
    id: 'inclusionai/ling-3.2-flash:free',
    name: 'Ling 3.2 Flash (free)',
    family: 'Ling',
    description: 'Rate-limited free route with 1M context, optional reasoning, tools, and structured outputs.'
  },
  {
    id: 'stepfun/step-3.7-flash',
    name: 'Step 3.7 Flash',
    family: 'Step',
    description: 'StepFun\'s latest Flash model with 256K context. Fast, inexpensive option for quick critique, dictionary alternatives, and utility rewriting.'
  },
  {
    id: 'stepfun/step-5-preview',
    name: 'Step 5 Preview',
    family: 'Step',
    description: 'StepFun\'s 1M-context preview model for long documents and multi-step work. Accepts text, images, and video; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    family: 'Gemini 2.5',
    description: 'High-speed workhorse. Good for rapid critiques and checking large batches of text.'
  },
  {
    id: 'google/gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    family: 'Gemini 2.5',
    description: 'Advanced reasoning with thinking capabilities. A strong option for complex prose tasks.'
  },
  {
    id: 'google/gemini-3-flash-preview',
    name: 'Gemini 3 Flash Preview',
    family: 'Gemini 3',
    description: 'High-speed thinking model with near Pro-level reasoning. Great for rapid critiques, multi-turn dialogue, and agentic writing workflows (1M context).'
  },
  {
    id: 'google/gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro Preview',
    family: 'Gemini 3.1',
    description: 'A master of scale and style. Excellent at weaving complex plot threads into cohesive, engaging prose over massive contexts (1M+).'
  },
  {
    id: 'google/gemini-3.1-flash-lite-preview',
    name: 'Gemini 3.1 Flash Lite Preview',
    family: 'Gemini 3.1',
    description: 'High-efficiency Gemini model with 1M context. Useful for quick dictionary work, large batches, and low-cost category-style reasoning.'
  },
  {
    id: 'google/gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash Lite',
    family: 'Gemini 3.1',
    description: 'Stable release of Flash Lite. Same 1M-context efficiency profile without preview-channel churn — good default for high-volume utility work.'
  },
  {
    id: 'google/gemini-3.5-flash',
    name: 'Gemini 3.5 Flash',
    family: 'Gemini 3.5',
    description: 'Latest Gemini fast tier. Stronger reasoning than 3-flash with high throughput — good for rapid prose critique and dictionary alternatives.'
  },
  {
    id: 'google/gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    family: 'Gemini 3.6',
    description: 'Google\'s fast, inexpensive workhorse. Quick answers, long context, low cost — best for rapid line checks, summaries, and dictionary-style lookups.'
  },
  {
    id: 'google/gemini-3.7-flash',
    name: 'Gemini 3.7 Flash',
    family: 'Gemini 3.7',
    description: 'Google\'s newest Flash model. Fast multimodal reasoning with 1M context for responsive critique, large-document analysis, and multi-step writing workflows.'
  },
  {
    id: 'google/gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    family: 'Gemini 3.8',
    description: 'Google\'s most intelligent Flash model with 1M context and 65K output. Responsive multimodal reasoning for long-document critique, dictionary alternatives, and multi-step writing workflows.'
  },
  {
    id: 'google/gemini-4-argon',
    name: 'Gemini 4 Argon',
    family: 'Gemini 4',
    description: 'Google\'s flagship reasoning model with 1M context, multimodal input, and structured-output support. An opt-in choice for long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'google/gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    family: 'Gemini 4',
    description: '1M-context multimodal model with mandatory reasoning and structured output. An opt-in choice for long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'google/gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    family: 'Gemini 4',
    description: '1M-context multimodal model with mandatory reasoning and structured output. An opt-in choice for long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'google/gemini-helium',
    name: 'Gemini Helium',
    family: 'Gemini',
    description: '1M-context successor to Gemini Hydrogen with mandatory reasoning and multimodal input. Try it for document analysis and Workshop conversations.'
  },
  {
    id: 'google/gemini-4-neon',
    name: 'Gemini 4 Neon',
    family: 'Gemini 4',
    description: '1M-context multimodal model with mandatory reasoning and structured output. An opt-in choice for long-document analysis and Workshop conversations. Prose quality in Prose Minion is unverified.'
  },
  {
    id: 'z-ai/glm-4.5',
    name: 'GLM 4.5',
    family: 'GLM 4',
    description: 'Strong agentic model. Good for multi-step editing workflows.'
  },
  {
    id: 'z-ai/glm-4.6',
    name: 'GLM 4.6',
    family: 'GLM 4',
    description: 'Latest iteration with improved reasoning. Reliable for general writing assistance.'
  },
  {
    id: 'z-ai/glm-4.7',
    name: 'GLM 4.7',
    family: 'GLM 4',
    description: 'Z.AI\'s latest flagship model with enhanced programming capabilities and more stable multi-step reasoning/execution. Significant improvements in complex agent tasks with natural conversational experiences.'
  },
  {
    id: 'z-ai/glm-4.7-flash',
    name: 'GLM 4.7 Flash',
    family: 'GLM 4',
    description: 'Fast variant of GLM 4.7. Lower-latency option for utility rewrites and quick critiques on the GLM 4.7 reasoning lineage.'
  },
  {
    id: 'z-ai/glm-5',
    name: 'GLM 5',
    family: 'GLM 5',
    description: 'Major GLM version bump. Improved instruction following and creative coherence over GLM 4.7.'
  },
  {
    id: 'z-ai/glm-5.1',
    name: 'GLM 5.1',
    family: 'GLM 5',
    description: 'Z.AI\'s newest flagship. Refines GLM 5 with stronger long-context reasoning and more reliable multi-step prose generation.'
  },
  {
    id: 'z-ai/glm-5.2',
    name: 'GLM 5.2',
    family: 'GLM 5',
    description: 'Z.AI\'s latest flagship (1M context). Builds on GLM 5.1 with stronger long-horizon reasoning for manuscript-scale critique and reliable multi-step prose generation.'
  },
  {
    id: 'z-ai/glm-5.3',
    name: 'GLM 5.3',
    family: 'GLM 5',
    description: 'Z.AI\'s 1M-context reasoning model. A premium GLM option for complex manuscript analysis and extended editorial planning.'
  },
  {
    id: 'z-ai/glm-5.3-prime',
    name: 'GLM 5.3 Prime',
    family: 'GLM 5',
    description: 'Higher-throughput GLM 5.3 route with 1M context and mandatory reasoning. An opt-in, higher-priced choice for responsive long-form critique and editorial planning.'
  },
  {
    id: 'z-ai/glm-5.3-flash',
    name: 'GLM 5.3 Flash',
    family: 'GLM 5',
    description: 'Fast 1.31M-context multimodal model with structured outputs. Excellent value for responsive critique, large-context analysis, and utility rewrites.'
  },
  {
    id: 'z-ai/glm-5.3-flashx',
    name: 'GLM 5.3 FlashX',
    family: 'GLM 5',
    description: 'High-speed 1M-context multimodal GLM variant for responsive critique and utility work.'
  },
  {
    id: 'z-ai/glm-5.4',
    name: 'GLM 5.4',
    family: 'GLM 5',
    description: 'Z.AI\'s 1M-context multimodal flagship with text, image, and video input. An opt-in choice for manuscript-scale analysis and editorial planning.'
  },
  {
    id: 'openai/gpt-4.1',
    name: 'GPT-4.1',
    family: 'GPT-4',
    description: 'Highly reliable legacy frontier model. Consistent instruction following for specific formatting needs.'
  },
  {
    id: 'openai/gpt-oss-120b:nitro',
    name: 'GPT-OSS 120B Nitro',
    family: 'GPT-OSS',
    description: 'OpenAI\'s open-weight 120B reasoner with 131K context, routed to OpenRouter\'s highest-throughput provider. Exceptionally fast for category search, utility analysis, and iterative prose work.'
  },
  {
    id: 'openai/gpt-5.1',
    name: 'GPT-5.1',
    family: 'GPT-5.1',
    description: 'The adaptable virtuoso. Capable of mastering diverse tones and styles, from punchy thrillers to literary fiction.'
  },
  {
    id: 'openai/gpt-5.1-codex',
    name: 'GPT-5.1 Codex',
    family: 'GPT-5.1',
    description: 'Coding specialist. Use for scripting or complex formatting tasks.'
  },
  {
    id: 'openai/gpt-5.1-codex-max',
    name: 'GPT-5.1 Codex Max',
    family: 'GPT-5.1',
    description: 'Premium GPT-5.1 Codex variant for advanced formatting scripts and heavier technical edit workflows.'
  },
  {
    id: 'openai/gpt-5.2',
    name: 'GPT-5.2',
    family: 'GPT-5.2',
    description: 'Latest frontier-grade model with adaptive reasoning that allocates more depth to complex tasks. Consistent gains across math, coding, and tool calling with more coherent long-form answers. Great for creative writing.'
  },
  {
    id: 'openai/gpt-5.2-codex',
    name: 'GPT-5.2 Codex',
    family: 'GPT-5.2',
    description: 'GPT-5.2 Codex tier. Improved tool use and code reasoning over 5.1 Codex for technical scripting and structured-text tooling.'
  },
  {
    id: 'openai/gpt-5.2-pro',
    name: 'GPT-5.2 Pro',
    family: 'GPT-5.2',
    description: '$$$ OpenAI\'s most advanced model (~6x Opus price). Major improvements in agentic coding and long context over GPT-5 Pro. Optimized for step-by-step reasoning, reduced hallucination/sycophancy, and accuracy in high-stakes use cases.'
  },
  {
    id: 'openai/gpt-5.3-codex',
    name: 'GPT-5.3 Codex',
    family: 'GPT-5.3',
    description: 'Newest Codex variant. Strongest tool-use and structured-edit performance in the Codex line.'
  },
  {
    id: 'openai/gpt-5.4',
    name: 'GPT-5.4',
    family: 'GPT-5.4',
    description: 'OpenAI\'s latest frontier model, unifying GPT and Codex strengths with stronger coding, document reasoning, and tool-use performance.'
  },
  {
    id: 'openai/gpt-5.4-pro',
    name: 'GPT-5.4 Pro',
    family: 'GPT-5.4',
    description: '$$$ Highest-capability GPT-5.4 variant for difficult, high-stakes work that needs deeper reasoning and maximum reliability.'
  },
  {
    id: 'openai/gpt-5.4-mini',
    name: 'GPT-5.4 Mini',
    family: 'GPT-5.4',
    description: 'Efficient GPT-5.4 family model. Good for dictionary rewrites, style alternatives, and responsive utility workflows.'
  },
  {
    id: 'openai/gpt-5.4-nano',
    name: 'GPT-5.4 Nano',
    family: 'GPT-5.4',
    description: 'Fastest GPT-5.4 family option. Best for low-cost dictionary lookups and short rewrite suggestions.'
  },
  {
    id: 'openai/gpt-5.5',
    name: 'GPT-5.5',
    family: 'GPT-5.5',
    description: 'OpenAI frontier model with 1M+ context and stronger reasoning. Premium option for complex prose analysis, context-heavy rewrites, and chapter-scale work.'
  },
  {
    id: 'openai/gpt-5.5-pro',
    name: 'GPT-5.5 Pro',
    family: 'GPT-5.5',
    description: '$$$ Premium GPT-5.5 variant for the deepest reasoning, longest context, and highest-stakes prose work.'
  },
  {
    id: 'openai/gpt-5.6-luna',
    name: 'GPT-5.6 Luna',
    family: 'GPT-5.6',
    description: 'Fast, cost-efficient GPT-5.6 tier with 1M context. Good for high-volume assistant conversations, dictionary checks, and lightweight editorial workflows.'
  },
  {
    id: 'openai/gpt-5.6-terra',
    name: 'GPT-5.6 Terra',
    family: 'GPT-5.6',
    description: 'Balanced GPT-5.6 tier with 1M context. Strong choice for everyday prose analysis, rewrites, and context-aware writing work.'
  },
  {
    id: 'openai/gpt-5.6-sol',
    name: 'GPT-5.6 Sol',
    family: 'GPT-5.6',
    description: 'Flagship GPT-5.6 tier with 1M context. Premium option for difficult structural critique, complex reasoning, and multi-step revision planning.'
  },
  {
    id: 'openai/gpt-6-luna',
    name: 'GPT-6 Luna',
    family: 'GPT-6',
    description: 'Fast, low-cost GPT-6 tier with 1.05M context. Strong fit for high-volume assistant conversations, dictionary checks, and responsive editorial workflows.'
  },
  {
    id: 'openai/gpt-6-luna-pro',
    name: 'GPT-6 Luna Pro',
    family: 'GPT-6',
    description: 'GPT-6 Luna served with Pro reasoning mode for harder analysis while retaining Luna token rates.'
  },
  {
    id: 'openai/gpt-6-sol',
    name: 'GPT-6 Sol',
    family: 'GPT-6',
    description: 'Cost-efficient high-end GPT-6 tier with 1.05M context. Suited to demanding prose analysis, revision planning, and sustained Workshop conversations.'
  },
  {
    id: 'openai/gpt-6-sol-pro',
    name: 'GPT-6 Sol Pro',
    family: 'GPT-6',
    description: 'GPT-6 Sol served with Pro reasoning mode for difficult structural critique and long-running editorial work.'
  },
  {
    id: 'openai/gpt-6.1-terra',
    name: 'GPT-6.1 Terra',
    family: 'GPT-6.1',
    description: 'Mid-tier 1.05M-context model with optional reasoning, tools, and structured outputs. An opt-in choice for editorial conversations and analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'openai/gpt-6.1-terra-pro',
    name: 'GPT-6.1 Terra Pro',
    family: 'GPT-6.1',
    description: 'Terra 6.1 served with mandatory Pro reasoning at the same token rates; may use substantially more output tokens. Prose quality in Prose Minion is unverified.'
  },
  {
    id: 'openai/gpt-6.1-sol',
    name: 'GPT-6.1 Sol',
    family: 'GPT-6.1',
    description: 'Updated Sol reasoning model with 1.05M context for demanding prose analysis, revision planning, and sustained Workshop conversations.'
  },
  {
    id: 'openai/gpt-6.1-sol-pro',
    name: 'GPT-6.1 Sol Pro',
    family: 'GPT-6.1',
    description: 'GPT-6.1 Sol served with Pro reasoning mode for difficult structural critique and long-running editorial work.'
  },
  {
    id: 'openai/gpt-6-astra',
    name: 'GPT-6 Astra',
    family: 'GPT-6',
    description: 'OpenAI frontier reasoning model with 1.05M context and structured-output support. Available for prose analysis, revision planning, and context-heavy Workshop conversations.'
  },
  {
    id: 'openai/gpt-6-astra-pro',
    name: 'GPT-6 Astra Pro',
    family: 'GPT-6',
    description: 'Premium 1.05M-context reasoner for difficult structural critique and long editorial workflows.'
  },
  {
    id: 'openai/gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    family: 'GPT-6.2',
    description: 'Lower-cost GPT-6.2 tier for long-context editorial work. 1.05M context and mandatory reasoning.'
  },
  {
    id: 'openai/gpt-6.2-sol-pro',
    name: 'GPT-6.2 Sol Pro',
    family: 'GPT-6.2',
    description: 'Sol served in Pro reasoning mode. May use substantially more output tokens at the same token rates.'
  },
  {
    id: 'openai/gpt-6.2-astra',
    name: 'GPT-6.2 Astra',
    family: 'GPT-6.2',
    description: 'Flagship GPT-6.2 tier for complex long-context analysis. 1.05M context and mandatory reasoning.'
  },
  {
    id: 'openai/gpt-6.2-astra-pro',
    name: 'GPT-6.2 Astra Pro',
    family: 'GPT-6.2',
    description: 'Astra served in Pro reasoning mode. May use substantially more output tokens at the same token rates.'
  },
  {
    id: 'openai/gpt-6.3-astra',
    name: 'GPT-6.3 Astra',
    family: 'GPT-6.3',
    description: 'Flagship GPT-6.3 model with 1.05M context for complex long-context analysis and editorial work.'
  },
  {
    id: 'openai/gpt-chat-latest',
    name: 'GPT Chat Latest',
    family: 'GPT Chat',
    description: 'Stable OpenAI chat alias on OpenRouter. Tracks the latest Instant chat model for brainstorming, dialogue workshops, and everyday editorial conversations.'
  },
  {
    id: 'x-ai/grok-4.20',
    name: 'Grok 4.20',
    family: 'Grok 4',
    description: 'xAI\'s current flagship. Strong long-context reasoning and consistent voice across extended narratives.'
  },
  {
    id: 'x-ai/grok-4.20-multi-agent',
    name: 'Grok 4.20 Multi-Agent',
    family: 'Grok 4',
    description: 'Multi-agent variant of Grok 4.20. Suited to tooling pipelines and agentic editing workflows.'
  },
  {
    id: 'x-ai/grok-4.3',
    name: 'Grok 4.3',
    family: 'Grok 4',
    description: 'Newest Grok deep-reasoning model. Premium tier for complex structural critique and consistency analysis.'
  },
  {
    id: 'x-ai/grok-4.5',
    name: 'Grok 4.5',
    family: 'Grok 4',
    description: 'xAI\'s newest Grok flagship with 500K context. Strong option for complex reasoning, knowledge work, and research-informed editorial tasks.'
  },
  {
    id: 'x-ai/grok-4.6',
    name: 'Grok 4.6',
    family: 'Grok 4',
    description: 'xAI\'s latest Grok flagship with 500K context and stronger frontier reasoning for difficult structural critique, research, and knowledge-heavy editorial work.'
  },
  {
    id: 'x-ai/grok-4.7',
    name: 'Grok 4.7',
    family: 'Grok 4',
    description: '500K-context frontier reasoner for structural critique and research-heavy editorial work.'
  },
  {
    id: 'moonshotai/kimi-k2-0905',
    name: 'Kimi K2 0905',
    family: 'Kimi K2',
    description: 'Large-scale MoE. Strong at general instruction following and long-context inputs.'
  },
  {
    id: 'moonshotai/kimi-k2-thinking',
    name: 'Kimi K2 Thinking',
    family: 'Kimi K2',
    description: 'Reasoning-optimized. Good for deep-dives into plot holes and character motivations.'
  },
  {
    id: 'moonshotai/kimi-k2.5',
    name: 'Kimi K2.5',
    family: 'Kimi K2',
    description: 'Mid-generation Kimi release. Sits between K2-0905 and K2.6 for cost/quality tradeoffs on long-context critique.'
  },
  {
    id: 'moonshotai/kimi-k2.6',
    name: 'Kimi K2.6',
    family: 'Kimi K2',
    description: 'Long-horizon reasoning model with strong multimodal and agentic performance. Good for extended writing workflows and context-heavy critique.'
  },
  {
    id: 'moonshotai/kimi-k3',
    name: 'Kimi K3',
    family: 'Kimi K3',
    description: 'Moonshot AI\'s big open-weight reasoner. Punches near the frontier at a lower price and handles very long documents well — a solid mid-cost pick for whole-manuscript analysis.'
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    family: 'Kimi K3',
    description: '1M-context multimodal successor to Kimi K3 with optional reasoning, tools, and structured outputs. An opt-in choice for long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'qwen/qwen3.8-max-0902',
    name: 'Qwen3.8 Max 0902',
    family: 'Qwen3.8',
    description: 'Qwen\'s flagship multimodal reasoner with 1M context. Strong for complex manuscript analysis, visual context, and long-horizon editorial planning.'
  },
  {
    id: 'qwen/qwen3.8-max-prime',
    name: 'Qwen3.8 Max Prime',
    family: 'Qwen3.8',
    description: 'Higher-throughput Qwen3.8 Max route with 1M context and text, image, and video input. An opt-in, higher-priced choice for responsive manuscript analysis and editorial planning.'
  },
  {
    id: 'qwen/qwen4-max',
    name: 'Qwen4 Max',
    family: 'Qwen4',
    description: '1M-context multimodal flagship with optional reasoning and structured output. An opt-in choice for long-document analysis; prose quality in Prose Minion is unverified.'
  },
  {
    id: 'qwen/qwen3.8-flash',
    name: 'Qwen3.8 Flash',
    family: 'Qwen3.8',
    description: 'Fast 1M-context multimodal model. A high-value option for responsive critique, large-document analysis, and utility rewriting.'
  },
  {
    id: 'mistralai/mistral-large-2407',
    name: 'Mistral Large 2407',
    family: 'Mistral Large',
    description: 'Available 131K-context Mistral Large checkpoint for multilingual prose and structured critique.'
  },
  {
    id: 'mistralai/mistral-large-4-0',
    name: 'Mistral Large 4',
    family: 'Mistral Large',
    description: 'Long-context Mistral model with text and image input, reasoning, and structured output. An opt-in choice for complex editorial analysis.'
  },
  {
    id: 'mistralai/mistral-medium-3.1',
    name: 'Mistral Medium 3.1',
    family: 'Mistral Medium',
    description: 'Mid-tier Mistral. Good balance between Small and Large for general prose assistance and structured edits.'
  },
  {
    id: 'mistralai/mistral-medium-3-5',
    name: 'Mistral Medium 3.5',
    family: 'Mistral Medium',
    description: 'Newer medium-tier Mistral model. Stronger agentic workflow and instruction-following option for structured edits, critique, and multilingual prose.'
  },
  {
    id: 'mistralai/mistral-5-flash',
    name: 'Mistral 5 Flash',
    family: 'Mistral 5',
    description: 'Low-cost 1M-context model with text and image input and mandatory reasoning. Try it for structured critique and multilingual editing.'
  },
  {
    id: 'mistralai/mistral-5-nano',
    name: 'Mistral 5 Nano',
    family: 'Mistral 5',
    description: 'Lower-cost Mistral 5 model with 1M context and mandatory reasoning. Try it for quick checks and dictionary alternatives.'
  },
  {
    id: 'mistralai/mistral-small-2603',
    name: 'Mistral Small 4',
    family: 'Mistral Small',
    description: 'Current low-cost Mistral model. Good for quick rewrite alternatives, dictionary utilities, and general prose assistance.'
  },
  {
    id: 'nousresearch/hermes-4-405b',
    name: 'Nous Hermes 4 405B',
    family: 'Hermes 4',
    description: 'Uncensored frontier model. Best for mature themes, gritty narratives, and avoiding "assistant voice".'
  },
  {
    id: 'xiaomi/mimo-v2.6-flash',
    name: 'MiMo V2.6 Flash',
    family: 'MiMo V2.6',
    description: 'Low-cost 1M-context multimodal model for quick critique and utility rewriting.'
  },
  {
    id: 'xiaomi/mimo-v2.6-pro',
    name: 'MiMo V2.6 Pro',
    family: 'MiMo V2.6',
    description: '1M-context multimodal flagship for long-context critique and editorial planning.'
  },
  {
    id: 'xiaomi/mimo-v2.6-pro-ultraspeed',
    name: 'MiMo V2.6 Pro UltraSpeed',
    family: 'MiMo V2.6',
    description: 'Higher-throughput Pro route for responsive long-context critique and editorial work.'
  },
  {
    id: 'qwen/qwen3.6-plus',
    name: 'Qwen3.6 Plus',
    family: 'Qwen3.6',
    description: 'Cost-efficient 1M-context model. Strong candidate for long-context prose analysis, dictionary rewrites, and large context packs.'
  },
  {
    id: 'qwen/qwen3.6-flash',
    name: 'Qwen3.6 Flash',
    family: 'Qwen3.6',
    description: 'Fast 1M-context Qwen model. Good for inexpensive utility tasks, dictionary alternatives, and large batch checks.'
  },
  {
    id: 'qwen/qwen3.7-max',
    name: 'Qwen3.7 Max',
    family: 'Qwen3.7',
    description: 'Flagship Qwen3.7 model with 1M context. Strong agent-centric instruction following for long-context prose analysis, planning, and structured rewrites.'
  },
  {
    id: 'qwen/qwen3.7-plus',
    name: 'Qwen3.7 Plus',
    family: 'Qwen3.7',
    description: 'Cost-effective Qwen3.7 sibling with 1M context. Strong value option for long-context prose analysis, dictionary rewrites, and structured edits at a fraction of 3.7 Max\'s price.'
  },
  {
    id: 'sakana/fugu-ultra',
    name: 'Sakana Fugu Ultra',
    family: 'Fugu',
    description: 'Sakana\'s trained conductor. Routes your request across a pool of underlying models and assembles the best answer. Strong on complex multi-step work; slower, with less predictable cost.'
  },
  {
    id: 'aion-labs/aion-2.0',
    name: 'Aion 2.0',
    family: 'Aion',
    description: 'Storytelling-focused model optimized for immersive roleplay, narrative tension, and character-driven rewrite exploration.'
  },
  {
    id: 'aion-labs/aion-3.0-mini',
    name: 'Aion 3.0 Mini',
    family: 'Aion',
    description: 'Cost-efficient multi-model storytelling system built on the DeepSeek family. Good for narrative tension, character conflict, and exploratory scene work.'
  },
  {
    id: 'aion-labs/aion-3.0',
    name: 'Aion 3.0',
    family: 'Aion',
    description: 'Premium multi-model storytelling system built on the GLM family. Uses collaborative generation for stronger narrative structure, tension, and conflict.'
  },
  {
    id: 'aion-labs/aion-3.5-mini',
    name: 'Aion 3.5 Mini',
    family: 'Aion',
    description: 'Lower-cost multi-model storytelling system built on the GLM family, with 262K context for scene exploration, character conflict, and narrative tension.'
  },
  {
    id: 'aion-labs/aion-3.5',
    name: 'Aion 3.5',
    family: 'Aion',
    description: 'Premium GLM-based multi-model storytelling system with 262K context; specialized models collaborate on narrative structure, tension, and conflict.'
  },
  {
    id: 'thedrummer/cydonia-24b-v4.1',
    name: 'TheDrummer: Cydonia 24B v4.1',
    family: 'TheDrummer',
    description: 'Mid-size creative-writing specialist. Stronger structural coherence than Rocinante with the same narrative flair.'
  },
  {
    id: 'thedrummer/skyfall-36b-v2',
    name: 'TheDrummer: Skyfall 36B v2',
    family: 'TheDrummer',
    description: 'Larger TheDrummer model. Premium creative-writing tier for distinctive voice and longer-form fiction.'
  }
];

/** OpenRouter can report a genuinely free endpoint; absent or blank numbers provide no tariff. */
export function parseOpenRouterTokenPrice(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) {
    return undefined;
  }
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

/** These suffixes change provider routing. Catalog variants such as :free keep their own id. */
export function withoutOpenRouterRoutingSuffix(modelId: string): string {
  return modelId.replace(/:(?:floor|nitro|exacto)$/i, '');
}

export class OpenRouterModels {
  private static readonly API_URL = 'https://openrouter.ai/api/v1/models';
  private static cachedModels: OpenRouterModel[] | null = null;

  private static live = false;
  private static generation = 0;
  private static loading?: Promise<OpenRouterModel[]>;
  private static readonly listeners = new Set<() => void>();

  /** A picker retry may refresh a catalog previously assembled from offline rows. */
  static retryOfflineCatalog(): void {
    if (this.cachedModels && !this.live) this.clearCache();
  }

  static getCatalogGeneration(): number {
    return this.generation;
  }

  static onCatalogChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Only a complete live response can establish that a model is gone. */
  static getCachedAvailability(model: string): boolean | undefined {
    if (!this.live) return undefined;
    const exact = model.trim();
    const normalized = exact.replace(/^~/, '');
    // The picker can name an exact variant such as :free. Only routing
    // suffixes may borrow availability from the catalog's base id.
    const routing = /:(?:nitro|floor|exacto)$/;
    const ids = [exact, exact.replace(routing, ''), normalized, normalized.replace(routing, '')];
    const row = ids.map(id => this.cachedModels?.find(candidate => candidate.id === id))
      .find(candidate => candidate !== undefined);
    return row?.isFallback ? undefined : row !== undefined;
  }

  /** Live catalog evidence only: the offline fallback's 200K value is not a provider limit. */
  static getCachedContextLength(model: string): number | undefined {
    const live = this.findCachedModel(model);
    return live && !live.isFallback && Number.isSafeInteger(live.context_length) && live.context_length > 0
      ? live.context_length : undefined;
  }

  /** The top provider can advertise a smaller window than the model's overall context. */
  static getCachedTopProviderLimits(model: string): OpenRouterModel['top_provider'] {
    const live = this.findCachedModel(model);
    return live?.isFallback ? undefined : live?.top_provider;
  }

  /**
   * Live catalog prices, in US dollars per token. Undefined for the offline
   * fallback (its zero prices are placeholders) and for unparseable prices.
   */
  static getCachedPricing(model: string): { promptUsdPerToken: number; completionUsdPerToken: number } | undefined {
    const live = this.findCachedModel(model);
    if (!live || live.isFallback) {
      return undefined;
    }
    const prompt = parseOpenRouterTokenPrice(live.pricing?.prompt);
    const completion = parseOpenRouterTokenPrice(live.pricing?.completion);
    return prompt !== undefined && completion !== undefined
      ? { promptUsdPerToken: prompt, completionUsdPerToken: completion }
      : undefined;
  }

  /**
   * A model's live rates for pricing a call from its tokens after the fact
   * (#88; ADR 2026-11-29 addendum D6c): prompt and completion, and the cache
   * rates the catalog lists. A cache rate it doesn't list is absent, never
   * zero. Undefined for the offline fallback and for unparseable prices.
   */
  static getCachedTokenRates(model: string): InferenceTokenRates | undefined {
    const live = this.findCachedModel(model);
    if (!live || live.isFallback) {
      return undefined;
    }
    const prompt = parseOpenRouterTokenPrice(live.pricing?.prompt);
    const completion = parseOpenRouterTokenPrice(live.pricing?.completion);
    if (prompt === undefined || completion === undefined) {
      return undefined;
    }
    const cacheRead = parseOpenRouterTokenPrice(live.pricing.input_cache_read);
    const cacheWrite = parseOpenRouterTokenPrice(live.pricing.input_cache_write);
    const cacheWrite1h = parseOpenRouterTokenPrice(live.pricing.input_cache_write_1h);
    return {
      prompt, completion,
      ...(cacheRead !== undefined && { cacheRead }),
      ...(cacheWrite !== undefined && { cacheWrite }),
      ...(cacheWrite1h !== undefined && { cacheWrite1h })
    };
  }

  /** Live input price alone, for an estimate that excludes output. */
  static getCachedInputPrice(model: string): number | undefined {
    // These routes admit multiple service tiers. A catalog price cannot establish
    // the input rate of the endpoint that will serve the next request.
    if (/:(?:nitro|floor)(?=:|$)/.test(model.trim())) {
      return undefined;
    }
    const live = this.findCachedModel(model);
    return live && !live.isFallback ? parseOpenRouterTokenPrice(live.pricing?.prompt) : undefined;
  }

  /**
   * Whether the live catalog marks `model` as always reasoning
   * (`reasoning.mandatory`): true or false only as the catalog states it;
   * undefined for the offline fallback, a model it does not list, or an
   * entry without a boolean `mandatory` (PR #181 F-01).
   */
  static getCachedAlwaysReasons(model: string): boolean | undefined {
    const mandatory: unknown = this.getCachedReasoning(model)?.mandatory;
    return typeof mandatory === 'boolean' ? mandatory : undefined;
  }

  /** The live catalog's `reasoning` object as sent; read its fields only through `getCachedReasoningFacts`. */
  static getCachedReasoning(model: string): Readonly<Record<string, unknown>> | undefined {
    const live = this.findCachedModel(model);
    return live && !live.isFallback && typeof live.reasoning === 'object' && live.reasoning !== null
      ? live.reasoning as Record<string, unknown> : undefined;
  }

  /** Whether the live model advertises reasoning. Incomplete and offline metadata is unknown. */
  static getCachedSupportsReasoning(model: string): boolean | undefined {
    if (this.getCachedAlwaysReasons(model) !== undefined) {
      return true;
    }
    const live = this.findCachedModel(model);
    const parameters = live?.supported_parameters;
    if (live?.isFallback || !Array.isArray(parameters) || parameters.length === 0 ||
      !parameters.every(parameter => typeof parameter === 'string' && parameter.trim().length > 0)) {
      return undefined;
    }
    return parameters.some(parameter => parameter === 'reasoning' || parameter === 'reasoning_effort' || parameter === 'include_reasoning');
  }

  /**
   * Whether the live catalog says `model` takes images as input
   * (`architecture.input_modalities` includes `image`; ADR 2026-12-09 D9):
   * true or false only as the catalog states it. Undefined for the offline
   * fallback, a custom id, a model the catalog does not list, or an entry
   * without a list of text modalities. Unknown means no to the caller.
   */
  static getCachedSeesImages(model: string): boolean | undefined {
    return this.seesImagesOf(this.findCachedModel(model));
  }

  /** The same answer for a catalog row in hand (the model browser's options, ADR 2026-12-09 D9). */
  static seesImagesOf(live: OpenRouterModel | undefined): boolean | undefined {
    if (!live || live.isFallback || typeof live.architecture !== 'object' || live.architecture === null) {
      return undefined;
    }
    const modalities: unknown = (live.architecture as { input_modalities?: unknown }).input_modalities;
    if (!Array.isArray(modalities) || modalities.length === 0 || !modalities.every((entry) => typeof entry === 'string')) {
      return undefined;
    }
    return modalities.some((entry) => entry.trim().toLowerCase() === 'image');
  }

  private static findCachedModel(model: string): OpenRouterModel | undefined {
    const requested = model.trim();
    const normalized = requested.replace(/^~/, '');
    // Prefer exact and base alias catalog entries before normalized ids;
    // their context windows can differ from the underlying model.
    const candidates = [requested, withoutOpenRouterRoutingSuffix(requested), normalized, withoutOpenRouterRoutingSuffix(normalized)];
    return candidates
      .map(id => this.cachedModels?.find(candidate => candidate.id === id))
      .find(candidate => candidate !== undefined);
  }

  /**
   * Fetch available models from OpenRouter API
   */
  static async fetchModels(logSink?: LogSink): Promise<OpenRouterModel[]> {
    if (this.cachedModels) {
      return this.cachedModels;
    }

    if (!this.loading) {
      const generation = this.generation;
      this.loading = this.readCatalog(logSink).then(({ models, live }) => {
        // An explicit refresh supersedes older requests in every open surface.
        if (generation !== this.generation) return this.fetchModels(logSink);
        this.cachedModels = models;
        this.live = live;
        this.loading = undefined;
        this.listeners.forEach(listener => listener());
        return models;
      });
    }
    return this.loading;
  }

  private static async readCatalog(logSink?: LogSink): Promise<{ models: OpenRouterModel[]; live: boolean }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(this.API_URL, {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data = (await response.json()) as OpenRouterModelsResponse;
      if (!Array.isArray(data.data) || !data.data.every(model => typeof model?.id === 'string' && model.id.trim())) {
        throw new Error('invalid-catalog');
      }
      return { models: data.data, live: true };
    } catch {
      // The Output channel reports the closed outcome without forwarding upstream text.
      logSink?.appendLine(
        '[OpenRouterModels] Live model catalog fetch failed; using offline fallback — pricing/context unavailable until the next refresh.'
      );
      // Cache the fallback so repeated reads don't re-hit a known-bad network on every
      // call. Reopening the model browser (clearCache + refetch) is the explicit retry path.
      const fallback: OpenRouterModel[] = RECOMMENDED_MODELS.map(m => ({
        id: m.id,
        name: m.name,
        description: m.description,
        family: m.family,
        isFallback: true,
        pricing: { prompt: '0', completion: '0' },
        context_length: 200000
      }));
      return { models: fallback, live: false };
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * A model's display name for host-side readers (the transcript export's
   * model slices, ADR 2026-11-03 D8): the curated name, as the model options
   * the webview receives give it, else the live catalog's, else undefined.
   */
  static getDisplayName(model: string): string | undefined {
    return RECOMMENDED_MODELS.find(candidate => candidate.id === model)?.name
      ?? this.cachedModels?.find(candidate => candidate.id === model)?.name;
  }

  /**
   * Get recommended models (doesn't require API call)
   */
  static getRecommendedModels() {
    return RECOMMENDED_MODELS;
  }

  /**
   * Clear cached models
   */
  static clearCache() {
    const hadCatalog = this.cachedModels !== null;
    this.generation++;
    this.loading = undefined;
    this.cachedModels = null;
    this.live = false;
    if (hadCatalog) this.listeners.forEach(listener => listener());
  }
}
