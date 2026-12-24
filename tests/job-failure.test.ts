import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { GeminiClient, GeminiError } from '../src/lib/clients/gemini';
import { classifyFailure } from '../src/lib/job-failure';

describe('classifyFailure: Gemini', () => {
  it.each([400, 401, 403, 404])('Gemini HTTP %i is final', (status) => {
    expect(classifyFailure(new GeminiError('x', status), 'generate_content')).toEqual({ message: 'x', retryable: false, code: `HTTP ${status}` });
  });
  it.each([429, 500, 503, undefined])('Gemini %s is retried', (status) => {
    expect(classifyFailure(new GeminiError('x', status), 'generate_content').retryable).toBe(true);
  });
  it('content Gemini refuses is final', () => {
    expect(classifyFailure(new GeminiError('x', undefined, 'raw', true), 'generate_content').retryable).toBe(false);
  });
  it('a cut-off or malformed reply may pass next time: retried', async () => {
    const client = new GeminiClient({ apiKey: 'AIzaFakeKey', model: 'm' });
    vi.spyOn(client.ai.models, 'generateContent').mockResolvedValue({ text: '{"post": "bị cắt', candidates: [{ finishReason: 'MAX_TOKENS' }] } as never);
    const error = await client
      .generateJson({ systemInstruction: 's', prompt: 'p', responseSchema: {}, validator: z.object({ post: z.string() }) })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ contentRejected: true }); // reply drafts still split the batch on it
    expect(classifyFailure(error, 'generate_content').retryable).toBe(true);
  });
  it('a missing key is final', () => {
    let error: unknown;
    try {
      new GeminiClient({ apiKey: '', model: 'm' });
    } catch (e) {
      error = e;
    }
    expect(classifyFailure(error, 'generate_content')).toMatchObject({ message: 'Chưa cấu hình Gemini API key.', retryable: false });
  });
});
