import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errors(error: unknown, _request: Request, response: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    response.status(400).json({ message: error.issues[0]?.message || 'Check your input.' });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
    return;
  }
  const code = (error as { code?: unknown })?.code;
  if (code === 'LIMIT_FILE_SIZE') {
    response.status(413).json({ message: 'Images must be under 5 MB.' });
    return;
  }
  if (code === 11000) {
    response.status(409).json({ message: 'That record already exists.' });
    return;
  }
  if ((error as { name?: string })?.name === 'CastError') {
    response.status(400).json({ message: 'Invalid record ID.' });
    return;
  }
  if ((error as { type?: string })?.type === 'entity.parse.failed') {
    response.status(400).json({ message: 'Invalid JSON.' });
    return;
  }
  console.error(error instanceof Error ? error.message : 'Unknown request failure');
  response.status(500).json({ message: 'Something went wrong. Please try again.' });
}
