// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { ImportPanel } from '../components/recipes/ImportPanel';
import { LocaleProvider } from '../components/i18n/LocaleProvider';

vi.mock('../services/authClient', () => ({ currentIdToken: async () => 'token' }));

const importWith = async (status: number, body: unknown) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  render(
    <LocaleProvider>
      <ImportPanel onImported={vi.fn()} />
    </LocaleProvider>,
  );
  fireEvent.change(screen.getByPlaceholderText('https://...'), { target: { value: 'https://example.com/a' } });
  fireEvent.submit(screen.getByPlaceholderText('https://...').closest('form')!);
  return (await screen.findByRole('alert')).textContent;
};

describe('ImportPanel failure messages', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('explains that the site refused, and what to do instead', async () => {
    expect(await importWith(502, { error: 'server text', code: 'site-refused' })).toBe(
      'This site does not allow automatic import. You can type the recipe in below.',
    );
  });

  it('explains that the site took too long', async () => {
    expect(await importWith(504, { error: 'server text', code: 'timed-out' })).toBe('That site took too long to answer. Try again in a moment.');
  });

  it('shows the server message when the code is missing or unknown', async () => {
    expect(await importWith(502, { error: 'server text', code: 'constructor' })).toBe('server text');
  });
});
