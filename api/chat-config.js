import { getConfig, LIMITS } from '../lib/assistant/config.js';
import { checkOrigin } from '../lib/assistant/security.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'method' }); }
  const config = getConfig();
  try { checkOrigin(req, config, false); } catch { return res.status(403).json({ error: 'origin' }); }
  // Solo la clave PÚBLICA de Turnstile se comparte; ninguna credencial de IA/Redis.
  return res.status(200).json({ available: config.ready, maxMessageLength: LIMITS.message, turnstileSiteKey: config.ready ? config.siteKey : null });
}
