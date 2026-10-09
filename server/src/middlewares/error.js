import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  // A streamed response (CSV, PDF) already started: log and cut it off rather than send JSON.
  if (res.headersSent) {
    console.error(err);
    return res.end();
  }
  if (err instanceof ZodError || err?.name === 'ZodError') {
    return res.status(400).json({
      message: 'Validation failed',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...(err.details && { details: err.details }) });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const fields = [].concat(err.meta?.target ?? []).join(', ');
        return res.status(409).json({ message: `A record with this ${fields || 'value'} already exists` });
      }
      case 'P2003':
        return res.status(409).json({ message: 'This record is still referenced by other records' });
      case 'P2025':
        return res.status(404).json({ message: 'Record not found' });
      default:
        break;
    }
  }

  if (err?.name === 'MulterError') {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      message: tooLarge ? 'File is too large (max 5 MB)' : `Upload error: ${err.message}`,
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON body' });
  }

  console.error(err);
  res.status(500).json({ message: 'Internal server error', ...(!env.isProd && { error: String(err?.message ?? err) }) });
}
