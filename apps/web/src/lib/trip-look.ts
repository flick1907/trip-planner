import { daysBetween, planningToday } from '@rendezvous/shared';

// Earthy duotones from the palette; picked from the trip id so a trip keeps its colour.
const tones = [
  ['#2f4a3c', '#5f7d6b'],
  ['#4b3a2e', '#c98b5e'],
  ['#2c3e50', '#4b6a88'],
  ['#3d2f3f', '#9a6b7f'],
  ['#3a4230', '#8a9a5b'],
];
export const tone = (id: string) =>
  tones[[...id].reduce((h, c) => h + c.charCodeAt(0), 0) % tones.length]!;

/** One colour per member, by position in the member list, so a person looks the same on every screen. */
export const PEOPLE = ['#d1495b', '#00798c', '#e09f3e', '#6a4c93', '#30638e', '#7d8f3c', '#c2588f'];

export function countdown(start: string, end: string) {
  const today = planningToday();
  if (today > end) return { big: 'Done', small: 'trip ended' };
  if (today >= start) return { big: `Day ${daysBetween(start, today) + 1}`, small: 'underway' };
  const d = daysBetween(today, start);
  return d === 1 ? { big: '1', small: 'day to go' } : { big: String(d), small: 'days to go' };
}
