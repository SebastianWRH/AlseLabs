import { ChatError } from './security.js';

// Una sola operación atómica compartida entre todas las instancias serverless.
// También reserva requestId para impedir que una petición repetida vuelva a generar tokens.
export const RESERVE_SCRIPT = `
local minute = tonumber(redis.call('GET', KEYS[1]) or '0')
local day = tonumber(redis.call('GET', KEYS[2]) or '0')
if redis.call('EXISTS', KEYS[3]) == 1 then return {0, math.max(1, redis.call('TTL', KEYS[3]))} end
if minute >= 6 then return {0, math.max(1, redis.call('TTL', KEYS[1]))} end
if day >= 30 then return {0, math.max(1, redis.call('TTL', KEYS[2]))} end
for i=1,2 do
  local count = redis.call('INCR', KEYS[i])
  if count == 1 then redis.call('EXPIRE', KEYS[i], tonumber(ARGV[i])) end
end
redis.call('SET', KEYS[3], '1', 'EX', 300)
return {1, 0}`;

export const GENERATION_SCRIPT = `
local minute = tonumber(redis.call('GET', KEYS[1]) or '0')
local day = tonumber(redis.call('GET', KEYS[2]) or '0')
if minute >= 12 then return {0, math.max(1, redis.call('TTL', KEYS[1]))} end
if day >= tonumber(ARGV[1]) then return {0, math.max(1, redis.call('TTL', KEYS[2]))} end
for i=1,2 do
  local count = redis.call('INCR', KEYS[i])
  if count == 1 then redis.call('EXPIRE', KEYS[i], tonumber(ARGV[i+1])) end
end
return {1, 0}`;

async function reserve(script, keys, args, config, fetcher, signal) {
  let result;
  try {
    const response = await fetcher(config.redisURL, { method: 'POST', headers: { Authorization: `Bearer ${config.redisToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(['EVAL', script, keys.length, ...keys, ...args]), signal });
    if (!response.ok) throw new Error('Redis HTTP');
    const body = await response.json();
    if (body.error || !Array.isArray(body.result) || body.result.length !== 2) throw new Error('Redis response');
    result = body.result;
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ChatError('unavailable', 503);
  }
  if (Number(result[0]) !== 1) throw new ChatError('rate_limit', 429, Math.max(1, Number(result[1]) || 60));
}
export function reserveRequest(identity, requestId, config, fetcher = fetch, signal) {
  return reserve(RESERVE_SCRIPT, [`alse:chat:minute:${identity}`, `alse:chat:day:${identity}`, `alse:chat:request:${identity}:${requestId}`], [60, 86400], config, fetcher, signal);
}
export function reserveGeneration(config, fetcher = fetch, signal) {
  // Los intentos sin verificación válida no consumen la cuota global de IA.
  return reserve(GENERATION_SCRIPT, ['alse:chat:global:minute', 'alse:chat:global:day'], [config.dailyLimit, 60, 86400], config, fetcher, signal);
}
