import { runAiAssistant } from '../server/aiAssistantService.js';

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const originHeader = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
    const forwardedHost = typeof req.headers?.['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : (typeof req.headers?.host === 'string' ? req.headers.host : '');
    const proto = typeof req.headers?.['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : 'https';
    const siteUrl = originHeader || (forwardedHost ? `${proto}://${forwardedHost}` : '');

    const forwardedFor = typeof req.headers?.['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : '';
    const clientIp = forwardedFor || req.socket?.remoteAddress || 'unknown';

    const result = await runAiAssistant({
      message: body?.message,
      history: body?.history,
      attachment: body?.attachment,
      lang: body?.lang,
      pageContext: body?.pageContext,
      siteUrl,
      clientIp,
    });

    if (result.retryAfterSec) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
    }
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.warn('AI assistant Vercel route error:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'Không thể xử lý yêu cầu trợ lý AI lúc này.',
    });
  }
}
