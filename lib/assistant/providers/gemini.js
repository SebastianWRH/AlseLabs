import { readEvents } from '../../../shared/sse.js';
import { ChatError, redactPII } from '../security.js';
import { LIMITS } from '../config.js';

async function providerError(response) {
  // Leer solo un cuerpo acotado y extraer códigos conocidos; nunca reenviar
  // mensajes del proveedor, que pueden contener datos de la solicitud o claves.
  const reader = response.body?.getReader();
  let data = '';
  if (reader) {
    try {
      const decoder = new TextDecoder(); let size = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) { data += decoder.decode(); break; }
        size += chunk.value.byteLength;
        if (size > 16384) { data = ''; break; }
        data += decoder.decode(chunk.value, { stream: true });
      }
    } catch { data = ''; }
    finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  }
  let error;
  try { error = JSON.parse(data).error; } catch {}
  const reasons = Array.isArray(error?.details) ? error.details.map(item => item?.reason) : [];
  if (response.status === 401 || reasons.includes('API_KEY_INVALID') || reasons.includes('API_KEY_EXPIRED')) return new ChatError('provider_auth', 502);
  if (response.status === 403) return new ChatError('provider_access', 502);
  if (response.status === 404) return new ChatError('provider_model', 502);
  if (response.status === 402 || error?.status === 'FAILED_PRECONDITION') return new ChatError('provider_setup', 502);
  if (response.status === 429) return new ChatError('provider_limit', 503);
  if (response.status >= 500) return new ChatError('provider_unavailable', 503);
  if (response.status === 400) return new ChatError('provider_request', 502);
  return new ChatError('provider_error', 502);
}

export async function* streamGemini({ messages, instruction, config, signal, fetcher = fetch }) {
  const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
    // Gemini 3/4 no admite candidateCount. Mantener los parámetros de muestreo
    // predeterminados evita incompatibilidades entre modelos configurables.
    body: JSON.stringify({ systemInstruction: { parts: [{ text: instruction }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: redactPII(m.content) }] })), generationConfig: { maxOutputTokens: config.outputTokens } }),
    signal
  });
  if (!response.ok) {
    throw await providerError(response);
  }
  let size = 0; let finished = false;
  for await (const event of readEvents(response.body, signal)) {
    if (event.data === '[DONE]') break;
    let chunk;
    try { chunk = JSON.parse(event.data); } catch { throw new ChatError('provider_error', 502); }
    if (chunk.error) throw new ChatError('provider_error', 502);
    if (chunk.promptFeedback?.blockReason) throw new ChatError('provider_blocked', 422);
    const candidate = chunk.candidates?.[0];
    for (const part of candidate?.content?.parts || []) {
      // No exponer razonamiento interno ni contenido de herramientas.
      if (part.thought || typeof part.text !== 'string') continue;
      const text = part.text.slice(0, LIMITS.outputCharacters - size);
      size += text.length;
      if (text) yield { type: 'delta', text };
      if (size >= LIMITS.outputCharacters) { yield { type: 'done', truncated: true }; return; }
    }
    if (candidate?.finishReason) {
      if (!['STOP', 'MAX_TOKENS'].includes(candidate.finishReason)) throw new ChatError('provider_error', 502);
      finished = true;
      if (!size) throw new ChatError('provider_empty', 502);
      yield { type: 'done', truncated: candidate.finishReason === 'MAX_TOKENS' };
      return;
    }
  }
  if (!finished) throw new ChatError('interrupted', 502);
}
