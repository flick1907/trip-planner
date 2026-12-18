import type { ErrorCode } from './errors.js';

export interface SuccessEnvelope<T> {
  data: T;
  meta?: { nextCursor?: string; hasMore?: boolean };
}

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: { path: string; message: string }[] | Record<string, unknown>;
    requestId: string;
  };
}
