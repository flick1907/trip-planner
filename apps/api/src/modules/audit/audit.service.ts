import type { Actor } from '../../lib/actor.js';
import type { Tx } from '../../lib/db.js';
import { uuidv7 } from '../../lib/id.js';
import { auditRepository } from './audit.repository.js';

type Event = {
  tripId: string | null;
  action: string; // e.g. "member.remove"
  entityType: string;
  entityId: string;
  before?: object;
  after?: object;
};

const json = (v?: object) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export const auditService = {
  /** Call inside the same transaction as the change it records. */
  record: (tx: Tx, actor: Actor, e: Event) =>
    auditRepository.insert(
      {
        id: uuidv7(),
        tripId: e.tripId,
        actorUserId: actor.userId,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        before: json(e.before),
        after: json(e.after),
        requestId: actor.requestId,
      },
      tx,
    ),
};
