import type {
  Destination,
  FinalDecision,
  FinalItinerary,
  FinalWarning,
  Itinerary,
  Poll,
  Trip,
} from '@rendezvous/shared';

/** A stay covers the nights from startDate up to (not including) endDate; a single-date stay covers that night. */
export const coversNight = (s: Destination, date: string) =>
  !!s.startDate && s.startDate <= date && (s.endDate ? date < s.endDate : date === s.startDate);

/** Pure composition of the final itinerary from already-authorised data (D-033). */
export function composeFinal(
  trip: Trip,
  itinerary: Itinerary,
  confirmed: Destination[],
  polls: Poll[],
  now: Date,
): FinalItinerary {
  const stays = confirmed.filter((d) => d.category === 'accommodation');
  const stayIds = new Set(stays.map((s) => s.id));
  const warnings: FinalWarning[] = [];
  for (const s of stays)
    if (!s.startDate) warnings.push({ kind: 'undated_stay', destinationId: s.id, title: s.title });

  let estimatedMinor = stays.reduce((n, s) => n + (s.estimatedCostMinor ?? 0), 0);
  const days = itinerary.days.map((d, i, all) => {
    const items = d.items.filter((it) => it.status === 'planned');
    for (const it of d.items) {
      if (it.status === 'proposed')
        warnings.push({ kind: 'proposed_item', itemId: it.id, date: d.date, title: it.title });
      else if (!it.startTime)
        warnings.push({ kind: 'no_time', itemId: it.id, date: d.date, title: it.title });
    }
    // an item linked to a confirmed stay is already counted through the stay
    for (const it of items)
      if (it.includeInBudget && !(it.destinationId && stayIds.has(it.destinationId)))
        estimatedMinor += it.estimatedCostMinor ?? 0;
    const accommodation = stays.filter((s) => coversNight(s, d.date));
    // the last day needs no bed
    if (i < all.length - 1 && !accommodation.length)
      warnings.push({ kind: 'no_stay', date: d.date });
    return { date: d.date, dayNumber: d.dayNumber, notes: d.notes, items, accommodation, legs: [] };
  });

  const decisions: FinalDecision[] = polls.flatMap((p) => {
    const choice = p.decision && p.options.find((o) => o.id === p.decision!.chosenOptionId);
    return p.decision && choice
      ? [
          {
            pollId: p.id,
            title: p.title,
            choice: choice.label,
            rationale: p.decision.rationale,
            decidedAt: p.decision.decidedAt,
            provenance: 'confirmed' as const,
          },
        ]
      : [];
  });

  return {
    trip,
    days,
    accommodation: stays,
    decisions,
    totals: { estimatedMinor, currency: trip.currency, provenance: 'calculated' },
    warnings,
    generatedAt: now.toISOString(),
  };
}
