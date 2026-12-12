import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '../app/api/scrape-recipe/route';
import { importRecipeFromUrl } from '../services/recipeImportService';
import { RecipeImportError } from '../utils/recipeImportError';

vi.mock('../services/recipeImportService', () => ({ importRecipeFromUrl: vi.fn() }));

const post = (url: string) =>
  POST(new Request('http://localhost/api/scrape-recipe', { method: 'POST', body: JSON.stringify({ url }) }));

describe('POST /api/scrape-recipe when the import fails', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('tells the app which failure it was, so the message can be translated', async () => {
    vi.mocked(importRecipeFromUrl).mockRejectedValue(new RecipeImportError('site-refused', 'status 403'));
    const response = await post('https://example.com/a');
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'This site does not allow automatic import.', code: 'site-refused' });
  });

  it('answers 504 when the site took too long', async () => {
    vi.mocked(importRecipeFromUrl).mockRejectedValue(new RecipeImportError('timed-out'));
    expect((await post('https://example.com/a')).status).toBe(504);
  });

  it('logs the reason and the site, never the rest of the link', async () => {
    vi.mocked(importRecipeFromUrl).mockRejectedValue(new RecipeImportError('site-refused', 'status 403'));
    await post('https://example.com/private-path?token=secret');
    expect(warn).toHaveBeenCalledWith('Recipe import failed:', { code: 'site-refused', detail: 'status 403', host: 'example.com' });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/private-path|secret/);
  });

  it('does not log a link that is not a URL', async () => {
    vi.mocked(importRecipeFromUrl).mockRejectedValue(new RecipeImportError('invalid-url'));
    await post('my private note');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private note');
  });
});
