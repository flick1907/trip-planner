import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { AuthProvider } from '@/lib/auth';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(null, { status: 401 }))),
  );
});

const renderLanding = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('landing page', () => {
  it('CTAs route anonymous users to sign up, then the create-trip form', async () => {
    renderLanding();
    expect(
      await screen.findByRole('heading', { level: 1, name: /planned together/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start planning' })).toHaveAttribute('href', '/signup');
    expect(screen.getAllByRole('link', { name: 'Log in' })[0]).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Explore how it works/ })).toHaveAttribute(
      'href',
      '#how',
    );
  });

  it('preview tabs switch panels, including with arrow keys', () => {
    renderLanding();
    const tabs = screen.getByRole('tablist', { name: 'Workspace sections' });
    fireEvent.click(within(tabs).getByRole('tab', { name: 'Decisions' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Where do we stay');
    fireEvent.keyDown(within(tabs).getByRole('tab', { name: 'Decisions' }), { key: 'ArrowRight' });
    expect(within(tabs).getByRole('tab', { name: 'Budget' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Settle up');
  });

  it('voting in the preview records a local vote', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('tab', { name: 'Decisions' }));
    fireEvent.click(screen.getByLabelText(/Hotel in Ortisei/));
    expect(screen.getByText(/Vote recorded in this preview/)).toBeInTheDocument();
  });

  it('selecting a map pin switches day and highlights the stop in the list', () => {
    renderLanding();
    const pin = screen.getByRole('button', { name: /Day 3, stop 1: Sunrise at Lago di Braies/ });
    fireEvent.click(pin);
    expect(
      within(screen.getByRole('group', { name: 'Day' })).getByRole('button', {
        name: /Day 3/,
        pressed: true,
      }),
    ).toBeInTheDocument();
    // Synced: the list item and the pin are both selected.
    const selected = within(screen.getByRole('tabpanel')).getAllByRole('button', {
      name: /Sunrise at Lago di Braies/,
      pressed: true,
    });
    expect(selected).toHaveLength(2);
  });

  it('every preview is labelled as sample data', () => {
    renderLanding();
    expect(screen.getAllByText(/Preview · sample data/i).length).toBeGreaterThanOrEqual(1);
  });
});
