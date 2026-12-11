export const LIMITS = Object.freeze({ message: 1800, history: 11, totalCharacters: 10000, bodyBytes: 24000, outputCharacters: 6000, timeoutMs: 35000 });
function normalizeOrigins(value) {
  return [...new Set(value.split(',').flatMap(entry => {
    try {
      const url = new URL(entry.trim());
      // Aceptar la barra final y el formato canónico de URL sin ampliar dominios.
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return [];
      return [url.origin];
    } catch { return []; }
  }))];
}
export function getConfig(env = process.env) {
  const defaults = 'https://alselabs.vercel.app' + (env.VERCEL === '1' ? '' : ',http://localhost:3000,http://127.0.0.1:3000');
  const origins = normalizeOrigins(env.CHAT_ALLOWED_ORIGINS || defaults);
  const provider = env.AI_PROVIDER || 'gemini';
  const model = (env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const apiKey = env.GEMINI_API_KEY?.trim();
  const integer = (value, fallback, min, max) => /^\d+$/.test(value || '') ? Math.min(max, Math.max(min, Number(value))) : fallback;
  let redisURL = '';
  try {
    const url = new URL(env.UPSTASH_REDIS_REST_URL);
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/') redisURL = url.origin;
  } catch {}
  const ready = provider === 'gemini' && /^[a-zA-Z0-9._-]{1,80}$/.test(model) && !!apiKey && !!redisURL && !!env.UPSTASH_REDIS_REST_TOKEN && !!env.TURNSTILE_SITE_KEY && !!env.TURNSTILE_SECRET_KEY && origins.length > 0;
  return { ready: Boolean(ready), origins, provider, model, apiKey, redisURL, redisToken: env.UPSTASH_REDIS_REST_TOKEN, siteKey: env.TURNSTILE_SITE_KEY, turnstileSecret: env.TURNSTILE_SECRET_KEY, dailyLimit: integer(env.CHAT_DAILY_REQUEST_LIMIT, 200, 1, 2000), outputTokens: integer(env.CHAT_MAX_OUTPUT_TOKENS, 1024, 128, 2048), production: env.VERCEL === '1' };
}
