import 'express';
import type { ActiveMember } from './lib/actor.js';

declare module 'express-serve-static-core' {
  interface Request {
    id: string;
    /** Set by `authenticate`; trip roles are never in here (resolved per request). */
    actor?: { userId: string; requestId: string };
    /** Set by `tripContext`: the caller's active membership in :tripId. */
    member?: ActiveMember;
  }
}
