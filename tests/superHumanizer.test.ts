// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { GenerateContentParameters } from '@google/genai';
import {
  analyzeTextCore,
  buildGenerateConfig,
  callModelWithFallback,
  classifyGeminiError,
  humanizeTextCore,
  registerSuperHumanizerHandlers,
  resolveModelName,
  sanitizeHumanizedText,
  type AiClientLike,
} from '../electron/modules/superHumanizer';

function createMockClient(
  handler: (params: GenerateContentParameters) => Promise<{ text?: string }>
): { client: AiClientLike; calls: GenerateContentParameters[] } {
  const calls: GenerateContentParameters[] = [];
  const client: AiClientLike = {
    models: {
      generateContent: async (params: GenerateContentParameters) => {
        calls.push(params);
        return handler(params);
      },
    },
  };
  return { client, calls };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('superHumanizer pure helpers', () => {
  it('validates empty text in analyzeTextCore and humanizeTextCore with EMPTY_TEXT', async () => {
    const { client, calls } = createMockClient(async () => ({ text: 'unused' }));

    const aEmpty = await analyzeTextCore({ text: '' }, { client });
    const aWhitespace = await analyzeTextCore({ text: '   \n\t  ' }, { client });
    const hEmpty = await humanizeTextCore({ text: '' }, { client });
    const hWhitespace = await humanizeTextCore({ text: '  \t ' }, { client });

    expect(aEmpty.errorCode).toBe('EMPTY_TEXT');
    expect(aEmpty.error).toBeTruthy();
    expect(Array.isArray(aEmpty.logs)).toBe(true);
    expect(aEmpty.logs?.length).toBeGreaterThan(0);

    expect(aWhitespace.errorCode).toBe('EMPTY_TEXT');
    expect(hEmpty.errorCode).toBe('EMPTY_TEXT');
    expect(hEmpty.logs?.length).toBeGreaterThan(0);
    expect(hWhitespace.errorCode).toBe('EMPTY_TEXT');
    expect(calls).toHaveLength(0);
  });

  it('returns NO_API_KEY when no client is configured', async () => {
    const res = await analyzeTextCore({ text: 'Some non-empty text.' }, { client: null });
    expect(res.errorCode).toBe('NO_API_KEY');
    expect(res.error).toBe('API Key not set');
    expect(res.logs?.length).toBeGreaterThan(0);
  });

  it('sanitizes AI clichés, dashes, intros, and repeated hedges', () => {
    expect(sanitizeHumanizedText('')).toBe('');

    const raw = [
      'Here is your rewritten text:',
      'Moreover, this is a bit tricky — and a bit odd – right?',
      'Furthermore, it feels a bit too rigid when a bit long.',
      'In conclusion, it usually works, tends to help, kind of flows, sort of clicks.',
      'Think about coffee for a second. Great!',
    ].join('\n');

    const cleaned = sanitizeHumanizedText(raw);
    expect(cleaned).not.toMatch(/^Here is/i);
    expect(cleaned).not.toMatch(/\bMoreover\b/i);
    expect(cleaned).not.toMatch(/\bFurthermore\b/i);
    expect(cleaned).not.toMatch(/\bIn conclusion\b/i);
    expect(cleaned).not.toContain('—');
    expect(cleaned).not.toContain('–');
    expect(cleaned).toContain('somewhat');
    expect(cleaned).not.toMatch(/Think about coffee for a second/i);
    expect(cleaned).not.toContain('sort of');
  });

  it('classifies Gemini errors accurately', () => {
    const e401 = Object.assign(new Error('Unauthorized'), { status: 401 });
    expect(classifyGeminiError(e401)).toMatchObject({
      errorCode: 'INVALID_KEY',
      shouldAbortFallback: true,
      status: 401,
    });

    const e403 = Object.assign(new Error('PERMISSION_DENIED'), { status: 403 });
    expect(classifyGeminiError(e403)).toMatchObject({
      errorCode: 'INVALID_KEY',
      shouldAbortFallback: true,
      status: 403,
    });

    const eBadKey = new Error('API key not valid. Please pass a valid API key.');
    expect(classifyGeminiError(eBadKey)).toMatchObject({
      errorCode: 'INVALID_KEY',
      shouldAbortFallback: true,
    });

    const e429 = Object.assign(new Error('RESOURCE_EXHAUSTED: Quota exceeded'), { status: 429 });
    expect(classifyGeminiError(e429)).toMatchObject({
      errorCode: 'QUOTA_EXCEEDED',
      shouldAbortFallback: false,
      status: 429,
    });

    const eAbort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
    expect(classifyGeminiError(eAbort)).toMatchObject({
      errorCode: 'TIMEOUT',
      shouldAbortFallback: false,
    });

    const eTimeoutMsg = new Error('Model gemini-3.6-flash timed out after 12000ms');
    expect(classifyGeminiError(eTimeoutMsg)).toMatchObject({
      errorCode: 'TIMEOUT',
      shouldAbortFallback: false,
    });

    const e404 = Object.assign(new Error('Model not found'), { status: 404 });
    expect(classifyGeminiError(e404)).toMatchObject({
      errorCode: 'MODEL_UNAVAILABLE',
      shouldAbortFallback: false,
      status: 404,
    });

    const e503 = Object.assign(new Error('Service Unavailable'), { status: 503 });
    expect(classifyGeminiError(e503)).toMatchObject({
      errorCode: 'MODEL_UNAVAILABLE',
      shouldAbortFallback: false,
      status: 503,
    });

    expect(classifyGeminiError(new Error('Unexpected socket hang up'))).toMatchObject({
      errorCode: 'UNKNOWN_ERROR',
      shouldAbortFallback: false,
    });
  });

  it('resolves legacy model names and omits deprecated temperature/topP on Gemini 3 Flash tier', () => {
    expect(resolveModelName('gemini-2.0-flash')).toEqual({
      model: 'gemini-3.6-flash',
      substitutedFrom: 'gemini-2.0-flash',
    });
    expect(resolveModelName('gemini-1.5-pro')).toEqual({
      model: 'gemini-3.1-pro-preview',
      substitutedFrom: 'gemini-1.5-pro',
    });
    expect(resolveModelName('gemini-1.5-flash-8b')).toEqual({
      model: 'gemini-3.5-flash-lite',
      substitutedFrom: 'gemini-1.5-flash-8b',
    });
    expect(resolveModelName('gemini-3.7-flash')).toEqual({
      model: 'gemini-3.7-flash',
    });

    const controller = new AbortController();
    const flashConfig = buildGenerateConfig({
      model: 'gemini-3.6-flash',
      isHumanizing: true,
      withSearch: true,
      abortSignal: controller.signal,
    });
    expect(flashConfig.temperature).toBeUndefined();
    expect(flashConfig.topP).toBeUndefined();
    expect(flashConfig.tools).toEqual([{ googleSearch: {} }]);
    expect(flashConfig.abortSignal).toBe(controller.signal);

    const flashLiteConfig = buildGenerateConfig({
      model: 'gemini-3.5-flash-lite',
      isHumanizing: false,
    });
    expect(flashLiteConfig.temperature).toBeUndefined();
    expect(flashLiteConfig.topP).toBeUndefined();

    const proConfig = buildGenerateConfig({
      model: 'gemini-3.1-pro-preview',
      isHumanizing: true,
      withSearch: false,
    });
    expect(proConfig.temperature).toBe(1.05);
    expect(proConfig.topP).toBe(0.95);
    expect(proConfig.tools).toBeUndefined();
  });
});

describe('superHumanizer fallback, timeout, and metadata pipeline', () => {
  it('aborts fallback loop immediately on INVALID_KEY without retrying other models', async () => {
    const { client, calls } = createMockClient(async () => {
      throw Object.assign(new Error('API key not valid'), { status: 403 });
    });

    const res = await humanizeTextCore(
      {
        text: 'This is a sample paragraph to humanize without retrying bad keys.',
        useWebSearch: true,
        model: 'gemini-3.7-flash',
      },
      { client, retryDelayMs: 0 }
    );

    expect(calls).toHaveLength(1);
    expect(res.errorCode).toBe('INVALID_KEY');
    expect(res.error).toContain('INVALID_KEY');
    expect(res.logs?.some((l) => l.includes('Aborting fallback loop'))).toBe(true);
  });

  it('logs legacy model substitutions and fallback switches and sets fallbackUsed metadata', async () => {
    const { client, calls } = createMockClient(async (params) => {
      if (params.model === 'gemini-3.6-flash') {
        throw Object.assign(new Error('503 Service Unavailable'), { status: 503 });
      }
      if (params.model === 'gemini-3.5-flash-lite') {
        throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
      }
      return { text: 'Analysis report generated by fallback model.' };
    });

    const result = await callModelWithFallback({
      client,
      prompt: 'Analyze text',
      preferredModel: 'gemini-2.0-flash',
      useWebSearch: false,
      retryDelayMs: 0,
    });

    expect(calls.map((c) => c.model)).toEqual([
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.7-flash',
    ]);
    expect(result.usedModel).toBe('gemini-3.7-flash');
    expect(result.fallbackUsed).toBe(true);
    expect(result.usedWebSearch).toBe(false);
    expect(result.logs.some((l) => l.includes('gemini-2.0-flash') && l.includes('gemini-3.6-flash'))).toBe(true);
    expect(result.logs.some((l) => l.includes('Switching fallback to gemini-3.5-flash-lite'))).toBe(true);
    expect(result.logs.some((l) => l.includes('Switching fallback to gemini-3.7-flash'))).toBe(true);
  });

  it('falls back from web search ON to web search OFF and reports usedWebSearch: false', async () => {
    const { client, calls } = createMockClient(async (params) => {
      if (params.config?.tools?.length) {
        throw Object.assign(new Error('Search grounding unavailable'), { status: 503 });
      }
      return { text: 'Clean analysis without web search.' };
    });

    const res = await analyzeTextCore(
      { text: 'Check this text for AI patterns.', useWebSearch: true },
      { client, retryDelayMs: 0 }
    );

    expect(calls.length).toBeGreaterThan(1);
    expect(res.result).toBe('Clean analysis without web search.');
    expect(res.usedModel).toBe('gemini-3.6-flash');
    expect(res.usedWebSearch).toBe(false);
    expect(res.fallbackUsed).toBe(true);
  });

  it('passes Pass 1 active model (not hardcoded gemini-3.6-flash) into Pass 2 self-critique', async () => {
    const pass1Output =
      'Real people jump straight into messy details before explaining why anything matters, because memory works sideways rather than neatly.';
    const pass2Revised =
      'People rarely open with a tidy thesis; they spill the strange detail first, pause to rethink what just happened, and circle back once the point lands.';

    const { client, calls } = createMockClient(async (params) => {
      if (params.contents.toString().includes('TEXT TO REVIEW:')) {
        return { text: `ISSUES: None\nREVISED:\n${pass2Revised}` };
      }
      if (params.model === 'gemini-3.7-flash') {
        throw Object.assign(new Error('Model overloaded'), { status: 503 });
      }
      return { text: pass1Output };
    });

    const res = await humanizeTextCore(
      {
        text: 'Artificial intelligence systems generate text using statistical token prediction across large corpora.',
        model: 'gemini-3.7-flash',
        useWebSearch: true,
      },
      { client, retryDelayMs: 0 }
    );

    // Call 1: gemini-3.7-flash fails (503)
    // Call 2: gemini-3.6-flash succeeds for Pass 1 OR wait: uniqueModels = ['gemini-3.7-flash', 'gemini-3.6-flash', ...]
    expect(calls[0].model).toBe('gemini-3.7-flash');
    expect(calls[1].model).toBe('gemini-3.6-flash');
    // Call 3: Pass 2 must receive Pass 1's active model ('gemini-3.6-flash') when fallback landed there
    expect(calls[2].model).toBe('gemini-3.6-flash');

    // Also test when Pass 1 succeeds on a non-default model ('gemini-3.5-flash-lite')
    const { client: client2, calls: calls2 } = createMockClient(async (params) => {
      if (params.contents.toString().includes('TEXT TO REVIEW:')) {
        return { text: `ISSUES: None\nREVISED:\n${pass2Revised}` };
      }
      return { text: pass1Output };
    });

    const res2 = await humanizeTextCore(
      {
        text: 'Artificial intelligence systems generate text using statistical token prediction across large corpora.',
        model: 'gemini-3.5-flash-lite',
        useWebSearch: true,
      },
      { client: client2, retryDelayMs: 0 }
    );

    expect(calls2).toHaveLength(2);
    expect(calls2[0].model).toBe('gemini-3.5-flash-lite');
    expect(calls2[1].model).toBe('gemini-3.5-flash-lite');
    expect(res2.usedModel).toBe('gemini-3.5-flash-lite');
    expect(res2.usedWebSearch).toBe(true);
    expect(res2.fallbackUsed).toBe(false);
    expect(res2.result).toBe(pass2Revised);

    expect(res.fallbackUsed).toBe(true);
    expect(res.usedModel).toBe('gemini-3.6-flash');
    expect(res.usedWebSearch).toBe(true);
  });

  it('keeps Pass 1 result and metadata when Pass 2 self-critique fails', async () => {
    const pass1Output = 'Short lived human draft without dashes — kept cleanly.';
    const { client } = createMockClient(async (params) => {
      if (params.contents.toString().includes('TEXT TO REVIEW:')) {
        throw Object.assign(new Error('Critique quota exceeded'), { status: 429 });
      }
      return { text: pass1Output };
    });

    const res = await humanizeTextCore(
      { text: 'Original source text.', model: 'gemini-3.7-flash', useWebSearch: false },
      { client, retryDelayMs: 0 }
    );

    expect(res.error).toBeUndefined();
    expect(res.result).toBe('Short lived human draft without dashes, kept cleanly.');
    expect(res.usedModel).toBe('gemini-3.7-flash');
    expect(res.usedWebSearch).toBe(false);
    expect(res.fallbackUsed).toBe(false);
    expect(res.logs?.some((l) => l.includes('Critique pass failed'))).toBe(true);
  });

  it('aborts stalled requests via AbortController and clears timeout in finally', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    const seenSignals: AbortSignal[] = [];

    const { client: stalledClient } = createMockClient(
      (params) =>
        new Promise((_resolve, reject) => {
          const signal = params.config?.abortSignal;
          if (signal) {
            seenSignals.push(signal);
            signal.addEventListener(
              'abort',
              () => {
                const err = new Error('Aborted due to timeout');
                err.name = 'AbortError';
                reject(err);
              },
              { once: true }
            );
          }
        })
    );

    const timeoutRes = await analyzeTextCore(
      { text: 'Analyze this stalled request.' },
      { client: stalledClient, timeoutMs: 20, retryDelayMs: 0 }
    );

    expect(timeoutRes.errorCode).toBe('TIMEOUT');
    expect(seenSignals.length).toBeGreaterThan(0);
    expect(seenSignals.every((s) => s.aborted)).toBe(true);
    expect(clearSpy).toHaveBeenCalled();

    clearSpy.mockClear();

    const { client: fastClient } = createMockClient(async (params) => {
      expect(params.config?.abortSignal?.aborted).toBe(false);
      return { text: 'Fast response' };
    });

    const okRes = await analyzeTextCore(
      { text: 'Analyze fast text.' },
      { client: fastClient, timeoutMs: 5000, retryDelayMs: 0 }
    );

    expect(okRes.result).toBe('Fast response');
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('guards IPC registration cleanly in non-Electron Node environment', () => {
    expect(registerSuperHumanizerHandlers()).toBe(false);

    const registeredOn: string[] = [];
    const registeredHandle: string[] = [];
    const mockIpc = {
      on: (channel: string) => {
        registeredOn.push(channel);
        return mockIpc;
      },
      handle: (channel: string) => {
        registeredHandle.push(channel);
      },
    };

    const registered = registerSuperHumanizerHandlers(
      mockIpc as unknown as Parameters<typeof registerSuperHumanizerHandlers>[0]
    );
    expect(registered).toBe(true);
    expect(registeredOn).toContain('update-ai-key');
    expect(registeredHandle).toContain('analyze-text');
    expect(registeredHandle).toContain('humanize-text');
  });
});
