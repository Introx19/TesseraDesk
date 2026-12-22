import type { IpcMain, IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import type { GenerateContentConfig, GenerateContentParameters } from '@google/genai';
import { createRequire } from 'node:module';
import type { AiTextResponse, AnalyzeTextRequest, HumanizeTextRequest } from '../../src/types/global';

const require = createRequire(import.meta.url);

export const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';
export const DEFAULT_TIMEOUT_MS = 35_000;
export const DEFAULT_RETRY_DELAY_MS = 200;

export const FALLBACK_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.7-flash',
  'gemini-3.1-pro-preview',
] as const;

const LEGACY_MODEL_SUBSTITUTIONS: Record<string, string> = {
  'gemini-3.1-pro': 'gemini-3.1-pro-preview',
  'gemini-1.5-pro': 'gemini-3.1-pro-preview',
  'gemini-1.5-flash-8b': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash': 'gemini-3.6-flash',
  'gemini-2.5-flash': 'gemini-3.6-flash',
};

export type AiErrorCode =
  | 'EMPTY_TEXT'
  | 'NO_API_KEY'
  | 'INVALID_KEY'
  | 'QUOTA_EXCEEDED'
  | 'TIMEOUT'
  | 'MODEL_UNAVAILABLE'
  | 'UNKNOWN_ERROR';

export interface ClassifiedGeminiError {
  errorCode: Exclude<AiErrorCode, 'EMPTY_TEXT' | 'NO_API_KEY'>;
  message: string;
  shouldAbortFallback: boolean;
  status?: number;
}

export interface ResolvedModelInfo {
  model: string;
  substitutedFrom?: string;
}

export interface AiGenerateResponse {
  text?: string;
}

export interface AiClientLike {
  models: {
    generateContent: (params: GenerateContentParameters) => Promise<AiGenerateResponse>;
  };
}

export interface SuperHumanizerExecutionOptions {
  client?: AiClientLike | null;
  timeoutMs?: number;
  retryDelayMs?: number;
}

export interface BuildGenerateConfigOptions {
  model: string;
  isHumanizing?: boolean;
  withSearch?: boolean;
  abortSignal?: AbortSignal;
}

export interface FallbackCallParams {
  client: AiClientLike;
  prompt: string;
  preferredModel?: string;
  useWebSearch?: boolean;
  isHumanizing?: boolean;
  timeoutMs?: number;
  retryDelayMs?: number;
}

export interface FallbackCallResult {
  text: string;
  usedModel: string;
  usedWebSearch: boolean;
  fallbackUsed: boolean;
  logs: string[];
}

export class GeminiCallError extends Error {
  readonly errorCode: Exclude<AiErrorCode, 'EMPTY_TEXT' | 'NO_API_KEY'>;
  readonly logs: string[];

  constructor(
    message: string,
    errorCode: Exclude<AiErrorCode, 'EMPTY_TEXT' | 'NO_API_KEY'>,
    logs: string[]
  ) {
    super(message);
    this.name = 'GeminiCallError';
    this.errorCode = errorCode;
    this.logs = logs;
  }
}

let ai: AiClientLike | null = null;
let ipcRegistered = false;

function formatLog(icon: string, message: string): string {
  return `[${new Date().toLocaleTimeString()}] ${icon} ${message}`;
}

export function resolveModelName(preferredModel?: string): ResolvedModelInfo {
  const requested = preferredModel?.trim() || DEFAULT_GEMINI_MODEL;
  if (Object.prototype.hasOwnProperty.call(LEGACY_MODEL_SUBSTITUTIONS, requested)) {
    return {
      model: LEGACY_MODEL_SUBSTITUTIONS[requested],
      substitutedFrom: requested,
    };
  }
  return { model: requested };
}

/**
 * Builds the `GenerateContentConfig` passed to `@google/genai`.
 *
 * Why `temperature` and `topP` are omitted for `gemini-3.6-flash` and the Gemini 3 Flash tier
 * (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.7-flash`):
 * Google's Gemini 3 Flash tier deprecates/ignores custom `temperature` and `topP` overrides in
 * `GenerationConfig` because its internal reasoning/sampling schedule is tuned around the
 * server default (temperature = 1.0); passing custom values (such as 0.4 or 1.05) either gets
 * silently ignored or can degrade coherence / trigger parameter rejections. Omitting them on
 * Gemini 3 Flash models avoids silent configuration surprises while preserving `temperature` and
 * `topP` for tiers that still honor them (e.g. `gemini-3.1-pro-preview`).
 */
export function buildGenerateConfig(options: BuildGenerateConfigOptions): GenerateContentConfig {
  const { model, isHumanizing = false, withSearch = false, abortSignal } = options;
  const config: GenerateContentConfig = {};

  const isGemini3FlashTier = /^gemini-3(?:\.\d+)?-flash/i.test(model);
  if (!isGemini3FlashTier) {
    config.temperature = isHumanizing ? 1.05 : 0.4;
    config.topP = 0.95;
  }

  if (withSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  if (abortSignal) {
    config.abortSignal = abortSignal;
  }

  return config;
}

function extractErrorDetails(error: unknown): { name: string; message: string; status?: number } {
  if (error instanceof Error) {
    const errObj = error as Error & {
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
    };
    const numericStatus =
      typeof errObj.status === 'number'
        ? errObj.status
        : typeof errObj.statusCode === 'number'
          ? errObj.statusCode
          : typeof errObj.code === 'number'
            ? errObj.code
            : undefined;
    return {
      name: error.name || 'Error',
      message: error.message || error.name || 'Unknown error',
      status: numericStatus,
    };
  }

  if (typeof error === 'object' && error !== null) {
    const obj = error as Record<string, unknown>;
    const nested = typeof obj.error === 'object' && obj.error !== null
      ? (obj.error as Record<string, unknown>)
      : undefined;
    const statusRaw = obj.status ?? obj.statusCode ?? obj.code ?? nested?.code;
    const status = typeof statusRaw === 'number' ? statusRaw : undefined;
    const messageRaw = obj.message ?? nested?.message;
    const nameRaw = obj.name;
    let message: string;
    if (typeof messageRaw === 'string' && messageRaw.trim()) {
      message = messageRaw;
    } else {
      try {
        message = JSON.stringify(error);
      } catch {
        message = String(error);
      }
    }
    return {
      name: typeof nameRaw === 'string' ? nameRaw : 'Error',
      message,
      status,
    };
  }

  return {
    name: 'Error',
    message: String(error ?? 'Unknown error'),
  };
}

export function classifyGeminiError(error: unknown): ClassifiedGeminiError {
  const { name, message, status } = extractErrorDetails(error);

  if (
    status === 401 ||
    status === 403 ||
    /\b(401|403)\b|api[_\s-]*key.*(?:invalid|not valid|expired|missing)|invalid[_\s-]*api[_\s-]*key|api_key_invalid|unauthenticated|permission[_\s-]*denied/i.test(message)
  ) {
    return {
      errorCode: 'INVALID_KEY',
      message,
      shouldAbortFallback: true,
      status,
    };
  }

  if (
    name === 'AbortError' ||
    name === 'RequestTimeoutError' ||
    name === 'TimeoutError' ||
    status === 408 ||
    status === 504 ||
    /\b(408|504)\b|abort(?:ed)?|timed?\s*out|timeout/i.test(message)
  ) {
    return {
      errorCode: 'TIMEOUT',
      message,
      shouldAbortFallback: false,
      status,
    };
  }

  if (
    status === 429 ||
    /\b429\b|resource[_\s-]*exhausted|quota|rate[_\s-]*limit|too many requests/i.test(message)
  ) {
    return {
      errorCode: 'QUOTA_EXCEEDED',
      message,
      shouldAbortFallback: false,
      status,
    };
  }

  if (
    status === 404 ||
    status === 503 ||
    /\b(404|503)\b|unavailable|overloaded|not[_\s-]*found|model.*not.*(?:found|supported|available)|service[_\s-]*unavailable/i.test(message)
  ) {
    return {
      errorCode: 'MODEL_UNAVAILABLE',
      message,
      shouldAbortFallback: false,
      status,
    };
  }

  return {
    errorCode: 'UNKNOWN_ERROR',
    message,
    shouldAbortFallback: false,
    status,
  };
}

export function sanitizeHumanizedText(text: string): string {
  if (!text) return '';
  let cleaned = text;
  cleaned = cleaned.replace(/^(Here is|Sure|Here's|Below is)[^\n]*\n+/i, '');
  cleaned = cleaned.replace(/(^|\n+)(First off,?\s*|To begin with,?\s*|On top of that,?\s*|To wrap it up,?\s*|In conclusion,?\s*|Moreover,?\s*|Furthermore,?\s*|Additionally,?\s*|All in all,?\s*|At the same time,?\s*)/gim, '$1');
  cleaned = cleaned.replace(/(^|\n+)(Let['’]s be honest:?\s*|Let['’]s face it:?\s*|The best part\??\s*|At its core,?\s*|Here['’]s the thing:?\s*|Here['’]s the kicker:?\s*|It['’]s important to remember that\s*|It is worth noting that\s*|At the end of the day,?\s*)/gim, '$1');
  cleaned = cleaned.replace(/\s*—\s*/g, ', ');
  cleaned = cleaned.replace(/\s*–\s*/g, '-');
  let aBitCount = 0;
  cleaned = cleaned.replace(/\ba bit\b/gi, (match) => {
    aBitCount++;
    return aBitCount <= 2 ? match : 'somewhat';
  });
  let usuallyCount = 0;
  cleaned = cleaned.replace(/\b(usually|tends to|kind of|sort of)\b/gi, (match) => {
    usuallyCount++;
    return usuallyCount <= 3 ? match : '';
  });
  cleaned = cleaned.replace(/\b(Think about [\w\s]+ for a second[,.]?)/gi, '');
  cleaned = cleaned.replace(/(?:Then the )((?:nineties|eighties|seventies|sixties|forties|thirties|twenty[- ]twenties|early \d{4}s?)) hit[,.]?/gi, 'By the $1,');
  cleaned = cleaned.replace(/\b([A-Z][\w\s]+ completely changed because of this( too)?[,.]?)/gi, '');
  cleaned = cleaned.replace(/\b(All that utility comes with [\w\s]+[,.]?)/gi, '');
  cleaned = cleaned.replace(/\b(What started as [\w\s]+ (roadblock|puzzle|problem) (grew|turned|evolved) into)/gi, 'That');
  cleaned = cleaned.replace(/  +/g, ' ');
  cleaned = cleaned.replace(/^\s+/gm, '');
  return cleaned.trim();
}

async function generateWithTimeout(
  client: AiClientLike,
  model: string,
  prompt: string,
  withSearch: boolean,
  isHumanizing: boolean,
  timeoutMs: number
): Promise<AiGenerateResponse> {
  const controller = new AbortController();
  let timedOut = false;

  const createTimeoutError = (): Error => {
    const timeoutErr = new Error(`Model ${model} timed out after ${timeoutMs}ms`);
    timeoutErr.name = 'AbortError';
    return timeoutErr;
  };

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort(createTimeoutError());
  }, timeoutMs);

  let onAbort: (() => void) | null = null;

  try {
    const abortPromise = new Promise<never>((_resolve, reject) => {
      onAbort = () => {
        reject(createTimeoutError());
      };
      if (controller.signal.aborted) {
        onAbort();
        return;
      }
      controller.signal.addEventListener('abort', onAbort, { once: true });
    });

    const generatePromise = client.models.generateContent({
      model,
      contents: prompt,
      config: buildGenerateConfig({
        model,
        isHumanizing,
        withSearch,
        abortSignal: controller.signal,
      }),
    });
    // Prevent unhandled rejection if timeout aborts first and the SDK rejects on a later tick
    generatePromise.catch(() => undefined);

    return await Promise.race([generatePromise, abortPromise]);
  } catch (error: unknown) {
    if (timedOut) {
      throw createTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (onAbort) {
      controller.signal.removeEventListener('abort', onAbort);
    }
  }
}

export async function callModelWithFallback(params: FallbackCallParams): Promise<FallbackCallResult> {
  const {
    client,
    prompt,
    preferredModel,
    useWebSearch = false,
    isHumanizing = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  } = params;

  const resolved = resolveModelName(preferredModel);
  const logs: string[] = [];

  if (resolved.substitutedFrom) {
    logs.push(formatLog('ℹ️', `Legacy model "${resolved.substitutedFrom}" substituted with "${resolved.model}"`));
  }

  const uniqueModels = [...new Set([resolved.model, ...FALLBACK_MODELS])];
  const searchModes = useWebSearch ? [true, false] : [false];

  let lastFailure: ClassifiedGeminiError | null = null;
  let lastFailedModel = resolved.model;
  let attemptIndex = 0;

  for (const withSearch of searchModes) {
    for (const model of uniqueModels) {
      if (attemptIndex > 0) {
        logs.push(formatLog('🔁', `Switching fallback to ${model} (Web Search: ${withSearch ? 'ON' : 'OFF'})`));
      }
      attemptIndex++;

      try {
        logs.push(formatLog('🚀', `Attempting model: ${model} (Web Search: ${withSearch ? 'ON' : 'OFF'})`));
        const response = await generateWithTimeout(
          client,
          model,
          prompt,
          withSearch,
          isHumanizing,
          timeoutMs
        );
        const text = response?.text?.trim();
        if (!text) {
          throw new Error(`Model ${model} returned an empty response`);
        }

        const fallbackUsed = model !== resolved.model || (Boolean(useWebSearch) && !withSearch);
        logs.push(formatLog('✅', `Success using: ${model} (Web Search: ${withSearch ? 'ON' : 'OFF'})`));
        return {
          text: response.text as string,
          usedModel: model,
          usedWebSearch: withSearch,
          fallbackUsed,
          logs,
        };
      } catch (error: unknown) {
        const classified = classifyGeminiError(error);
        lastFailure = classified;
        lastFailedModel = model;
        logs.push(
          formatLog('❌', `Failed (${classified.errorCode}) on ${model} (Web Search: ${withSearch ? 'ON' : 'OFF'}): ${classified.message}`)
        );

        if (classified.shouldAbortFallback) {
          logs.push(
            formatLog('🛑', `Aborting fallback loop on ${classified.errorCode}: remaining models will not be retried.`)
          );
          throw new GeminiCallError(
            `API key authentication failed (${classified.errorCode}): ${classified.message}`,
            classified.errorCode,
            logs
          );
        }

        if (retryDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
      }
    }
  }

  const finalErrorCode = lastFailure?.errorCode ?? 'UNKNOWN_ERROR';
  const finalDetail = lastFailure
    ? `All models failed (last: ${lastFailedModel} [${finalErrorCode}]: ${lastFailure.message})`
    : 'All models failed to respond.';

  throw new GeminiCallError(finalDetail, finalErrorCode, logs);
}

export async function analyzeTextCore(
  request: AnalyzeTextRequest,
  options: SuperHumanizerExecutionOptions = {}
): Promise<AiTextResponse> {
  const text = typeof request?.text === 'string' ? request.text : '';
  if (!text.trim()) {
    return {
      error: 'Text cannot be empty',
      errorCode: 'EMPTY_TEXT',
      logs: [formatLog('❌', 'Validation failed: empty text for analysis')],
    };
  }

  const client = options.client !== undefined ? options.client : ai;
  if (!client) {
    return {
      error: 'API Key not set',
      errorCode: 'NO_API_KEY',
      logs: [formatLog('❌', 'API key is not configured')],
    };
  }

  const { context, useWebSearch, language = 'ru', model = DEFAULT_GEMINI_MODEL } = request;
  const langInstruction =
    language === 'en'
      ? 'CRITICAL REQUIREMENT: Write the entire analysis, headings, and explanations in English language!'
      : 'CRITICAL REQUIREMENT: Write the entire analysis, headings, and explanations in Russian language!';
  try {
    const prompt = `You are an expert AI detector, literary editor, and academic writing critic.
Analyze the following text with extreme depth and accuracy.

${langInstruction}

Text Context / Target Schema (Provided by author):
${context ? `"${context}"` : 'None specified (General analysis)'}

Analyze and provide:
1. 📊 **Оценка / AI Score**: Probability of AI generation vs Human authorship, with nuanced breakdown.
2. ⚠️ **Признаки ИИ / AI Patterns**: Specific clichés, robotic structural artifacts, or natural human quirks.
3. 📝 **Анализ структуры и фактов / Content & Structure Review**: Check if the text fulfills the author's stated context/schema (e.g. SEE schema, IELTS requirements, logical consistency, fact strength).
4. 💡 **Практические рекомендации / Actionable Advice**: Exactly what to refine or add to make it sound authentically human and persuasive.

Text to analyze:
${text}`;

    const response = await callModelWithFallback({
      client,
      prompt,
      preferredModel: model,
      useWebSearch,
      isHumanizing: false,
      timeoutMs: options.timeoutMs,
      retryDelayMs: options.retryDelayMs,
    });

    return {
      result: response.text,
      logs: response.logs,
      usedModel: response.usedModel,
      usedWebSearch: response.usedWebSearch,
      fallbackUsed: response.fallbackUsed,
    };
  } catch (error: unknown) {
    if (error instanceof GeminiCallError) {
      return {
        error: error.message,
        errorCode: error.errorCode,
        logs: error.logs,
      };
    }
    const classified = classifyGeminiError(error);
    return {
      error: classified.message || 'Failed to analyze text',
      errorCode: classified.errorCode,
      logs: [formatLog('❌', classified.message)],
    };
  }
}

export async function humanizeTextCore(
  request: HumanizeTextRequest,
  options: SuperHumanizerExecutionOptions = {}
): Promise<AiTextResponse> {
  const text = typeof request?.text === 'string' ? request.text : '';
  if (!text.trim()) {
    return {
      error: 'Text cannot be empty',
      errorCode: 'EMPTY_TEXT',
      logs: [formatLog('❌', 'Validation failed: empty text for humanization')],
    };
  }

  const client = options.client !== undefined ? options.client : ai;
  if (!client) {
    return {
      error: 'API Key not set',
      errorCode: 'NO_API_KEY',
      logs: [formatLog('❌', 'API key is not configured')],
    };
  }

  const {
    style = 'Stealth',
    additionalInstructions,
    context,
    useWebSearch = false,
    strictLength = false,
    model = DEFAULT_GEMINI_MODEL,
  } = request;

  try {
    const wordCount = text.trim().split(/\s+/).length;
    const prompt = `You are a master ghostwriter. Your ONLY job is to rewrite the given text so it passes Sapling, Copyleaks, ZeroGPT, QuillBot, and Scribbr at 0% AI — without sounding like AI trying to fake being human.

TARGET STYLE: ${style}
AUTHOR CONTEXT: ${context ? `"${context}"` : 'None specified'}
USER DIRECTIVES: ${additionalInstructions || 'None'}
SOURCE WORD COUNT: ${wordCount} words.
${strictLength
  ? 'CRITICAL RULE: Your output MUST be EXACTLY the same length or longer. Do NOT summarize or cut details. Expand on ideas slightly if necessary to match the word count exactly.'
  : `Your output MUST be between ${Math.round(wordCount * 0.88)} and ${Math.round(wordCount * 1.15)} words. Count as you write.`
}

=== THE TWO THINGS DETECTORS ACTUALLY MEASURE ===
1. PERPLEXITY (word predictability): AI always picks the most statistically "safe" word.
2. BURSTINESS (sentence length variance): AI produces sentences of nearly identical length.

=== CRITICAL WARNING: "HUMAN-LIKE PADDING" IS ALSO DETECTED ===
RULE: Use natural hedges SPARINGLY — maximum 2 per entire text, only where they fit organically.
RULE: Match the register to the style. Academic style = no "I think" or "kinda". Formal essay = no slang.

=== CONVERSATIONAL ENGAGEMENT HOOKS — BANNED IN ALL STYLES ===
- "Think about [X] for a second" — banned
- "Then the nineties hit" / "Then the eighties hit" — banned (use a specific year instead)

=== GEN Z THINKING MODE (UNIVERSAL BASELINE) ===
- Start mid-thought, not at the beginning of the topic. Real people don't open with a thesis.
- Thoughts connect by feeling/association, not by logical argument chain. One thing reminds you of another.
- Circle back. Mention something from paragraph 1 again in paragraph 3, slightly differently.
- Include one moment where the thought seems to correct itself or change direction mid-sentence.
- The most important point doesn't go first or last — it's buried somewhere in the middle, almost casually.

=== STYLE-SPECIFIC RULES ===
IF style is CASUAL / CONVERSATIONAL: First person is fine, short fragments allowed.
IF style is ACADEMIC / FORMAL / SCHOOL ESSAY: NO first-person casual hedges, use academic natural variation, BURSTINESS IS MANDATORY. BANNED BUREAUCRATIC VOCABULARY.

=== UNIVERSAL RULES (ALL STYLES) ===
1. PERPLEXITY: Choose the unexpected but clear word.
2. BURSTINESS: Include at least 2 sentences between 2 and 6 words AND at least 1 sentence over 28 words.
3. NO EM DASHES (—) OR EN DASHES (–).
4. NO PARALLEL PARAGRAPH OPENERS.
5. NO SUMMARY ENDINGS.
6. BREAK THE PREDICTABLE ESSAY ORDER.
7. IDIOM DENSITY LIMIT: Maximum 2.
8. NEUTRAL HEDGE LIMIT: Maximum 2-3 total.
9. PRESERVE 100% OF ORIGINAL CONTENT AND APPROXIMATE LENGTH.
10. BAN "THESIS → SCIENCE → EXAMPLE" TEMPLATE.
11. BAN RHYTHMIC RULE-OF-THREE LISTS: Never write 3 parallel items in a row. Drop one item or interrupt the list. DO NOT OUTPUT LISTS OF 3 ITEMS.
12. NO CLINICAL VOCABULARY WITHOUT PERSONAL TRANSLATION.
13. FIRST SENTENCE AND LAST PARAGRAPH ARE THE HIGHEST-RISK ZONES.

Return ONLY the humanized text. No intro, no quotes, no commentary.

Original Text:
${text}
`;

    const pass1Response = await callModelWithFallback({
      client,
      prompt,
      preferredModel: model,
      useWebSearch,
      isHumanizing: true,
      timeoutMs: options.timeoutMs,
      retryDelayMs: options.retryDelayMs,
    });

    const afterSanitize = sanitizeHumanizedText(pass1Response.text);
    const combinedLogs = [...pass1Response.logs];
    let activeModel = pass1Response.usedModel;
    let fallbackUsed = pass1Response.fallbackUsed;

    const critiquePrompt = `You are an expert AI text detector and editor. You will review a humanized text for any remaining AI detection signatures, then produce a corrected version.

TEXT TO REVIEW:
"""
${afterSanitize}
"""

WHAT TO CHECK FOR (be strict):
1. Em dashes (—) or en dashes (–) anywhere in the text
2. Any "thesis → science → example" 3-step paragraph pattern
3. Any "Rule of Three" rhythmic triplet
4. First sentence starting with a universal claim or "Subject is/are..." construction
5. Last paragraph ending with a motivational summary or call to action
6. Clinical vocabulary used without sensory grounding
7. "A bit", "usually", "tends to", "kind of" appearing more than 3 times total
8. Consecutive paragraphs starting with the same grammatical pattern
9. Any sentence from this banned list appearing verbatim: "furthermore", "moreover", "in conclusion", "this demonstrates"
10. Output that is significantly shorter than the original
11. SERVICE-BRIDGE TRANSITIONS (listicle glue)
12. CINEMATIC HYPERBOLE

OUTPUT FORMAT — follow exactly:
ISSUES: [list each problem you found, one per line, or write "None" if clean]
REVISED:
[the complete corrected text — if no issues, copy the original unchanged]`;

    let finalText = afterSanitize;
    try {
      // Pass 2 self-critique uses the resolved active model from Pass 1 (not a hardcoded default)
      const critiqueResponse = await callModelWithFallback({
        client,
        prompt: critiquePrompt,
        preferredModel: pass1Response.usedModel,
        useWebSearch: false,
        isHumanizing: false,
        timeoutMs: options.timeoutMs,
        retryDelayMs: options.retryDelayMs,
      });
      combinedLogs.push(...critiqueResponse.logs);
      if (critiqueResponse.fallbackUsed) {
        fallbackUsed = true;
      }
      const revisedMatch = critiqueResponse.text.match(/REVISED:\s*([\s\S]+)$/i);
      if (revisedMatch && revisedMatch[1].trim().length > 50) {
        finalText = revisedMatch[1].trim();
        activeModel = critiqueResponse.usedModel;
      }
    } catch (critiqueError: unknown) {
      if (critiqueError instanceof GeminiCallError) {
        combinedLogs.push(...critiqueError.logs);
      }
      const classified = classifyGeminiError(critiqueError);
      combinedLogs.push(
        formatLog('⚠️', `Critique pass failed (${classified.errorCode}): ${classified.message}. Keeping Pass 1 result.`)
      );
      console.warn('Pass 2 self-critique failed, using Pass 1 result');
    }

    const result = sanitizeHumanizedText(finalText);
    return {
      result,
      logs: combinedLogs,
      usedModel: activeModel,
      usedWebSearch: pass1Response.usedWebSearch,
      fallbackUsed,
    };
  } catch (error: unknown) {
    if (error instanceof GeminiCallError) {
      return {
        error: error.message,
        errorCode: error.errorCode,
        logs: error.logs,
      };
    }
    const classified = classifyGeminiError(error);
    return {
      error: classified.message || 'Failed to humanize text',
      errorCode: classified.errorCode,
      logs: [formatLog('❌', classified.message)],
    };
  }
}

function createGenAIClient(apiKey: string): AiClientLike | null {
  const trimmed = apiKey.trim();
  if (!trimmed) return null;
  try {
    const { GoogleGenAI } = require('@google/genai') as typeof import('@google/genai');
    return new GoogleGenAI({ apiKey: trimmed });
  } catch (error: unknown) {
    console.error('Failed to init AI', error);
    return null;
  }
}

export function registerSuperHumanizerHandlers(ipc?: Pick<IpcMain, 'on' | 'handle'>): boolean {
  let targetIpc = ipc;
  if (!targetIpc) {
    if (ipcRegistered) return false;
    if (!process.versions?.electron) return false;
    const electronMod = require('electron') as { ipcMain?: IpcMain } | string;
    if (typeof electronMod === 'string' || !electronMod.ipcMain) return false;
    targetIpc = electronMod.ipcMain;
    ipcRegistered = true;
  }

  targetIpc.on('update-ai-key', (_event: IpcMainEvent, key: string) => {
    ai = typeof key === 'string' ? createGenAIClient(key) : null;
  });

  targetIpc.handle('analyze-text', async (_event: IpcMainInvokeEvent, payload: AnalyzeTextRequest): Promise<AiTextResponse> => {
    return analyzeTextCore(payload ?? { text: '' });
  });

  targetIpc.handle('humanize-text', async (_event: IpcMainInvokeEvent, payload: HumanizeTextRequest): Promise<AiTextResponse> => {
    return humanizeTextCore(payload ?? { text: '' });
  });

  return true;
}

export function initSuperHumanizer(): void {
  registerSuperHumanizerHandlers();
}
