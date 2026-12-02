import type { Request, Response } from 'express';
import app from '../../server.js';

export default function handler(req: Request, res: Response) {
  const rawUrl = String(req.url || '');
  if (!rawUrl.includes('/api/postback/theoremreach')) {
    const qIdx = rawUrl.indexOf('?');
    const query = qIdx >= 0 ? rawUrl.slice(qIdx) : '';
    req.url = `/api/postback/theoremreach${query}`;
  }
  return app(req, res);
}
