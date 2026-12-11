import { createHmac } from 'node:crypto';
import { LIMITS } from './config.js';

export class ChatError extends Error {
  constructor(code, status = 400, retryAfter) { super(code); this.code = code; this.status = status; this.retryAfter = retryAfter; }
}
export function checkOrigin(req, config, requireOrigin = true) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new ChatError('origin', 403);
  if (origin) {
    if (typeof origin !== 'string' || !config.origins.includes(origin)) throw new ChatError('origin', 403);
    if (new URL(origin).host !== host) throw new ChatError('origin', 403);
    return origin;
  }
  if (requireOrigin || !config.origins.some(o => { try { return new URL(o).host === host; } catch { return false; } })) throw new ChatError('origin', 403);
  return null;
}
export async function readBody(req) {
  if (Number(req.headers['content-length']) > LIMITS.bodyBytes) throw new ChatError('too_large', 413);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new ChatError('content_type', 415);
  let text;
  if (req.body !== undefined) text = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
  else {
    const chunks = []; let size = 0;
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk);
      if (size > LIMITS.bodyBytes) throw new ChatError('too_large', 413);
      chunks.push(Buffer.from(chunk));
    }
    text = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.byteLength(text) > LIMITS.bodyBytes) throw new ChatError('too_large', 413);
  try { return JSON.parse(text); } catch { throw new ChatError('validation'); }
}
export function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['messages', 'verificationToken', 'requestId'].includes(k))) throw new ChatError('validation');
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(body.requestId || '') || typeof body.verificationToken !== 'string' || body.verificationToken.length < 1 || body.verificationToken.length > 2048) throw new ChatError('verification', 403);
  const messages = body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > LIMITS.history || messages.length % 2 !== 1) throw new ChatError('validation');
  let total = 0;
  const clean = messages.map((message, index) => {
    if (!message || Object.keys(message).some(k => !['role', 'content'].includes(k)) || message.role !== (index % 2 === 0 ? 'user' : 'assistant') || typeof message.content !== 'string') throw new ChatError('validation');
    const content = message.content.trim();
    const max = message.role === 'user' ? LIMITS.message : LIMITS.outputCharacters;
    if (!content || content.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(content)) throw new ChatError('validation');
    total += content.length;
    return { role: message.role, content };
  });
  if (total > LIMITS.totalCharacters) throw new ChatError('too_large', 413);
  return { messages: clean, verificationToken: body.verificationToken, requestId: body.requestId };
}
export function redactPII(text) {
  return text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[correo omitido]')
    .replace(/\+?\d[\d ().-]{7,}\d/g, value => (value.match(/\d/g) || []).length >= 9 ? '[teléfono omitido]' : value);
}
export function clientIdentity(req, config) {
  // En producción, Vercel sobrescribe X-Forwarded-For. No aceptar CF-Connecting-IP ni IPs aportadas en el cuerpo.
  const forwarded = req.headers['x-forwarded-for'];
  const ip = config.production ? (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') : req.socket?.remoteAddress;
  if (!ip || ip.length > 64) throw new ChatError('unavailable', 503);
  return createHmac('sha256', config.redisToken).update(ip).digest('hex').slice(0, 40);
}
export async function verifyVisitor(token, config, origin, fetcher = fetch, signal) {
  const response = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: config.turnstileSecret, response: token }), signal });
  if (!response.ok) throw new ChatError('unavailable', 503);
  const result = await response.json();
  if (result.success !== true || result.action !== 'alselabs_chat' || result.hostname !== new URL(origin).hostname) throw new ChatError('verification', 403);
}
