import { describe, expect, it } from 'vitest';
import { GeminiError } from '../src/lib/clients/gemini';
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
});
