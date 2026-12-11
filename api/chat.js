import { once } from 'node:events';
import { getConfig, LIMITS } from '../lib/assistant/config.js';
import { ChatError, checkOrigin, readBody, validateBody, clientIdentity, verifyVisitor } from '../lib/assistant/security.js';
import { reserveRequest, reserveGeneration } from '../lib/assistant/rate-limit.js';
import { systemInstruction } from '../lib/assistant/knowledge.js';
import { streamAssistant } from '../lib/assistant/providers/index.js';

export function createChatHandler({ env = () => process.env, fetcher = fetch, provider = streamAssistant, timeoutMs = LIMITS.timeoutMs } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method' }); }
    const config = getConfig(env());
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, LIMITS.timeoutMs));
    res.on('close', () => { if (!res.writableEnded) controller.abort(); });
    let streaming = false;
    async function emit(event, data) {
      if (controller.signal.aborted || res.destroyed) throw new DOMException('Aborted', 'AbortError');
      if (!res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) await once(res, 'drain', { signal: controller.signal });
    }
    try {
      const origin = checkOrigin(req, config);
      if (!config.ready) throw new ChatError('unavailable', 503);
      const body = validateBody(await readBody(req));
      const identity = clientIdentity(req, config);
      await reserveRequest(identity, body.requestId, config, fetcher, controller.signal);
      await verifyVisitor(body.verificationToken, config, origin, fetcher, controller.signal);
      await reserveGeneration(config, fetcher, controller.signal);
      // Esperar la primera respuesta antes de abrir SSE permite errores HTTP claros.
      let done = false;
      for await (const item of provider({ messages: body.messages, instruction: systemInstruction(), config, signal: controller.signal, fetcher })) {
        if (!streaming) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('X-Accel-Buffering', 'no');
          res.flushHeaders?.();
          streaming = true;
        }
        if (item.type === 'delta') await emit('delta', { text: item.text });
        if (item.type === 'done') { done = true; await emit('done', { truncated: Boolean(item.truncated) }); }
      }
      if (!done) throw new ChatError('interrupted', 502);
      res.end();
    } catch (error) {
      if (res.destroyed) return;
      const safeError = controller.signal.aborted ? new ChatError('timeout', 504) : error instanceof ChatError ? error : new ChatError('unavailable', 503);
      // No registrar cuerpos, prompts, IPs, tokens, credenciales ni errores crudos del proveedor.
      if (safeError.status >= 500) console.warn('assistant_request_failed', safeError.code);
      if (streaming) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: safeError.code })}\n\n`);
        res.end();
      } else {
        if (safeError.retryAfter) res.setHeader('Retry-After', String(safeError.retryAfter));
        res.status(safeError.status).json({ error: safeError.code });
      }
    } finally { clearTimeout(timeout); }
  };
}
export default createChatHandler();
