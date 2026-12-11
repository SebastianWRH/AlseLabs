import { readEvents } from '../../../shared/sse.js';
import { ChatError, redactPII } from '../security.js';
import { LIMITS } from '../config.js';

export async function* streamGemini({ messages, instruction, config, signal, fetcher = fetch }) {
  const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: instruction }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: redactPII(m.content) }] })), generationConfig: { maxOutputTokens: config.outputTokens, temperature: 0.4, candidateCount: 1 } }),
    signal
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ChatError(response.status === 429 ? 'provider_limit' : 'provider_error', response.status === 429 ? 503 : 502);
  }
  let size = 0; let finished = false;
  for await (const event of readEvents(response.body, signal)) {
    if (event.data === '[DONE]') break;
    let chunk;
    try { chunk = JSON.parse(event.data); } catch { throw new ChatError('provider_error', 502); }
    if (chunk.error || chunk.promptFeedback?.blockReason) throw new ChatError('provider_error', 502);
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
      if (!size) throw new ChatError('provider_error', 502);
      yield { type: 'done', truncated: candidate.finishReason === 'MAX_TOKENS' };
      return;
    }
  }
  if (!finished) throw new ChatError('interrupted', 502);
}
