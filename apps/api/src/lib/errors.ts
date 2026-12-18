import { ERROR_STATUS, type ErrorCode, type ErrorEnvelope } from '@rendezvous/shared';

export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorEnvelope['error']['details'],
  ) {
    super(message);
    this.status = ERROR_STATUS[code];
  }
}

export const unauthenticated = () => new AppError('UNAUTHENTICATED', 'Not signed in');
