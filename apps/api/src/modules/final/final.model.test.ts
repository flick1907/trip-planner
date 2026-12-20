import type { Destination, Itinerary, ItineraryItem, Poll, Trip } from '@rendezvous/shared';
import { describe, expect, it } from 'vitest';
import { composeFinal, coversNight } from './final.model.js';

const trip = { id: 't', currency: 'INR', startDate: '2027-01-10', endDate: '2027-01-12' } as Trip;
const item = (p: Partial<ItineraryItem>) =>
  ({
    id: 'i',
    title: 'x',
    status: 'planned',
    startTime: '09:00',
    includeInBudget: true,
    estimatedCostMinor: null,
    destinationId: null,
    ...p,
  }) as ItineraryItem;
const stay = (p: Partial<Destination>) =>
  ({
    id: 's',
    title: 'Villa',
    category: 'accommodation',
    estimatedCostMinor: 10_000,
    startDate: '2027-01-10',
    endDate: '2027-01-12',
    ...p,
  }) as Destination;
const day = (date: string, n: number, items: ItineraryItem[]) => ({
  date,
  dayNumber: n,
  notes: null,
  items,
});

describe('composeFinal', () => {
  it('keeps planned items, flags proposed/untimed, covers nights and avoids double counting', () => {
    const it: Itinerary = {
      canEdit: true,
      days: [
        day('2027-01-10', 1, [
          item({ id: 'a', estimatedCostMinor: 500 }),
          item({ id: 'b', status: 'proposed', estimatedCostMinor: 9999 }),
          item({ id: 'c', destinationId: 's', estimatedCostMinor: 10_000 }), // the stay itself
        ]),
        day('2027-01-11', 2, [
          item({ id: 'd', startTime: null, includeInBudget: false, estimatedCostMinor: 70 }),
        ]),
        day('2027-01-12', 3, []),
      ],
    };
    const polls = [
      {
        id: 'p',
        title: 'Where?',
        decision: { chosenOptionId: 'o2', rationale: null, decidedAt: 'z' },
        options: [{ id: 'o2', label: 'Goa' }],
      },
      { id: 'q', title: 'Open', decision: null, options: [] },
    ] as unknown as Poll[];
    const f = composeFinal(
      trip,
      it,
      [stay({}), stay({ id: 'x', category: 'sightseeing' })],
      polls,
      new Date(0),
    );
    expect(f.days.map((d) => d.items.map((i) => i.id))).toEqual([['a', 'c'], ['d'], []]);
    expect(f.days.map((d) => d.accommodation.length)).toEqual([1, 1, 0]);
    expect(f.accommodation.map((s) => s.id)).toEqual(['s']);
    expect(f.totals).toEqual({ estimatedMinor: 10_500, currency: 'INR', provenance: 'calculated' });
    expect(f.warnings.map((w) => w.kind)).toEqual(['proposed_item', 'no_time']);
    expect(f.decisions).toEqual([
      expect.objectContaining({ title: 'Where?', choice: 'Goa', provenance: 'confirmed' }),
    ]);
  });

  it('warns about nights without a stay and undated stays', () => {
    const it: Itinerary = {
      canEdit: true,
      days: [day('2027-01-10', 1, []), day('2027-01-11', 2, [])],
    };
    const f = composeFinal(trip, it, [stay({ startDate: null, endDate: null })], [], new Date(0));
    expect(f.warnings).toEqual([
      { kind: 'undated_stay', destinationId: 's', title: 'Villa' },
      { kind: 'no_stay', date: '2027-01-10' },
    ]);
    expect(coversNight(stay({ endDate: null }), '2027-01-10')).toBe(true);
    expect(coversNight(stay({}), '2027-01-12')).toBe(false);
  });
});
