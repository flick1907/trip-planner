import { planningToday } from '@rendezvous/shared';

/** Injectable clock: tests stub `clock.now` (TESTING_STRATEGY §deadline boundaries). */
export const clock = { now: () => new Date() };
export const today = () => planningToday(clock.now());
