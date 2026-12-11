import { streamGemini } from './gemini.js';
import { ChatError } from '../security.js';
export function streamAssistant(options) {
  // Cada adaptador entrega delta/done; el navegador no depende de Gemini.
  if (options.config.provider === 'gemini') return streamGemini(options);
  throw new ChatError('unavailable', 503);
}
