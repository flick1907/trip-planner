import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthProvider } from './lib/auth';

const renderAt = (path: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const reply = (status: number, body?: unknown) =>
  Promise.resolve(new Response(body ? JSON.stringify(body) : null, { status }));

afterEach(() => vi.unstubAllGlobals());

describe('routing', () => {
  it('redirects anonymous users from /trips to login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => reply(401, { error: { code: 'UNAUTHENTICATED' } })),
    );
    renderAt('/trips');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('restores session from refresh cookie and shows trips', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url.endsWith('/auth/refresh')
          ? reply(200, { data: { accessToken: 't' } })
          : url.endsWith('/trips')
            ? reply(200, { data: [] })
            : reply(200, {
                data: {
                  user: {
                    id: '1',
                    email: 'a@b.c',
                    displayName: 'Ada',
                    avatarUrl: null,
                    locale: 'en',
                    createdAt: '',
                  },
                },
              }),
      ),
    );
    renderAt('/trips');
    expect(
      await screen.findByRole('heading', { name: 'Plan your first trip' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
  });

  it('join page shows the invalid-invite state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url.includes('/invitations/')
          ? reply(410, {
              error: { code: 'INVITATION_INVALID', message: 'This invitation has expired' },
            })
          : reply(401, { error: { code: 'UNAUTHENTICATED' } }),
      ),
    );
    renderAt('/join/abc');
    expect(
      await screen.findByRole('heading', { name: "This invite can't be used" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/This invitation has expired/)).toBeInTheDocument();
  });
});
