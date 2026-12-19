import { z } from 'zod';

// PRODUCT_SPEC §D, DATABASE_SCHEMA §Poll…§Decision, API_SPECIFICATION §Polls
export const pollType = z.enum(['destination', 'accommodation', 'activity', 'restaurant', 'other']);
export const resultsVisibility = z.enum(['live', 'after_close']);
export const pollStatus = z.enum(['open', 'closed', 'cancelled']);
export type PollType = z.infer<typeof pollType>;
export type PollStatus = z.infer<typeof pollStatus>;

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 20;

export const createPollSchema = z
  .strictObject({
    type: pollType,
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).optional(),
    deadline: z.iso.datetime({ offset: true }).optional(),
    resultsVisibility: resultsVisibility.default('live'),
    anonymous: z.boolean().default(false),
    options: z
      .array(
        z.strictObject({
          label: z.string().trim().min(1).max(120),
          destinationId: z.uuid().optional(),
        }),
      )
      .min(MIN_POLL_OPTIONS)
      .max(MAX_POLL_OPTIONS),
  })
  // D-027: no duplicate options (case-insensitive) and no destination listed twice.
  .superRefine((p, ctx) => {
    const labels = new Set<string>();
    const dests = new Set<string>();
    p.options.forEach((o, i) => {
      const l = o.label.toLocaleLowerCase();
      if (labels.has(l))
        ctx.addIssue({
          code: 'custom',
          path: ['options', i, 'label'],
          message: 'Duplicate option',
        });
      labels.add(l);
      if (o.destinationId && dests.has(o.destinationId))
        ctx.addIssue({
          code: 'custom',
          path: ['options', i, 'destinationId'],
          message: 'Destination already listed',
        });
      if (o.destinationId) dests.add(o.destinationId);
    });
  });
export type CreatePollInput = z.infer<typeof createPollSchema>;

export const voteSchema = z.strictObject({ optionId: z.uuid() });
export const decisionSchema = z.strictObject({
  chosenOptionId: z.uuid(),
  rationale: z.string().trim().max(2000).optional(),
});
export type DecisionInput = z.infer<typeof decisionSchema>;
export const listPollsQuerySchema = z.strictObject({ status: pollStatus.optional() });

/** Poll deadline rules (D-027): at least 5 minutes ahead, at most a year, and before the trip ends. */
export const MIN_DEADLINE_MS = 5 * 60_000;
export function checkDeadline(deadline: string, now: Date, tripEndDate: string) {
  const t = Date.parse(deadline);
  if (t < now.getTime() + MIN_DEADLINE_MS) return 'Deadline must be at least 5 minutes from now';
  if (t > now.getTime() + 365 * 86_400_000) return 'Deadline must be within a year';
  if (t > Date.parse(`${tripEndDate}T23:59:59Z`)) return 'Deadline must be before the trip ends';
  return null;
}

export interface PollOption {
  id: string;
  label: string;
  destinationId: string | null;
  position: number;
  /** null while results are hidden (after_close + still open). */
  votes: number | null;
  /** Member ids; null when anonymous or hidden. */
  voterMemberIds: string[] | null;
}

export interface Decision {
  chosenOptionId: string;
  decidedByMemberId: string;
  decidedAt: string;
  rationale: string | null;
  provenance: 'confirmed';
}

export interface Poll {
  id: string;
  type: PollType;
  title: string;
  description: string | null;
  deadline: string | null;
  resultsVisibility: z.infer<typeof resultsVisibility>;
  anonymous: boolean;
  /** Effective status: an open poll past its deadline reads as closed. */
  status: PollStatus;
  closedAt: string | null;
  createdByMemberId: string;
  createdAt: string;
  options: PollOption[];
  totalVotes: number | null;
  myVoteOptionId: string | null;
  /** Option ids tied for most votes once results are visible (≥2 means a human must break the tie). */
  leaders: string[];
  decision: Decision | null;
}
