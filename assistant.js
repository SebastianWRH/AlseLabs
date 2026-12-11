import { readEvents } from './shared/sse.js';

const root = document.getElementById('assistant');
if (root) initAssistant();

function initAssistant() {
  const byId = id => document.getElementById(`assistant-${id}`);
  const form = byId('form'), input = byId('input'), send = byId('send');
  const log = byId('history'), suggestions = byId('suggestions');
  const feedback = byId('feedback'), feedbackText = byId('feedback-text');
  const announcement = byId('announcement'), reset = byId('reset'), retry = byId('retry');
  const handoff = byId('handoff'), review = byId('review'), summary = byId('summary'), whatsapp = byId('whatsapp');
  const STORAGE_KEY = 'alselabs.assistant.v1';
  const WELCOME = '¡Hola! Soy el asistente inteligente de AlSe Labs. Puedo ayudarte a encontrar la solución tecnológica ideal para tu negocio. ¿Qué tienes en mente?';
  let messages = [], available = false, busy = false, controller, configController, token = '', widgetId, configVersion = 0;
  let maxLength = 1800, operation = 0, config, failedNodes = [], verifying = false, pendingText = '';
  // La derivación usa el número publicado del botón flotante, nunca texto generado por la IA.
  const whatsappBase = document.querySelector('.whatsapp-float')?.href || whatsapp.href;
  const errors = {
    origin: 'Este dominio no está autorizado para el asistente. El equipo debe revisar CHAT_ALLOWED_ORIGINS en Vercel.',
    unavailable: 'El asistente no está disponible ahora. Puedes hablar directamente con el equipo.',
    timeout: 'La respuesta tardó más de lo esperado. Puedes reintentar tu consulta.',
    rate_limit: 'Alcanzaste el límite temporal de consultas. Espera antes de reintentar o contacta al equipo.',
    provider_limit: 'El asistente alcanzó su capacidad temporal. Puedes continuar con el equipo.',
    provider_auth: 'Google rechazó la clave del asistente. El equipo debe revisar GEMINI_API_KEY en Vercel.',
    provider_access: 'Google no permite generar respuestas con este proyecto. El equipo debe revisar los permisos y el estado del proyecto en AI Studio.',
    provider_model: 'El modelo de IA configurado no está disponible para este proyecto. El equipo debe revisar GEMINI_MODEL en Vercel.',
    provider_setup: 'Google indica que falta completar la configuración del proyecto de IA. El equipo debe revisarlo en AI Studio.',
    provider_request: 'Google rechazó la configuración de la solicitud de IA. El equipo debe revisar la integración.',
    provider_unavailable: 'Google está temporalmente fuera de servicio o sin capacidad. Inténtalo más tarde o continúa con el equipo.',
    provider_empty: 'El modelo terminó sin generar texto visible. Reintenta tu consulta o continúa con el equipo.',
    provider_blocked: 'El proveedor no pudo responder a esta consulta. Reformúlala o habla directamente con el equipo.',
    provider_error: 'La respuesta del proveedor de IA no se pudo procesar. Reintenta tu consulta o habla con el equipo.',
    verification: 'La verificación caducó o no se completó. Verifícate de nuevo e inténtalo otra vez.',
    interrupted: 'Se interrumpió la respuesta. La parte visible no se guardó como respuesta completa.',
    validation: 'Revisa tu consulta: usa texto y respeta el límite indicado.',
    too_large: 'La conversación es demasiado larga. Reiníciala o continúa por WhatsApp.'
  };
  function status(text, isError = false) { feedbackText.textContent = text; feedback.dataset.error = String(isError); }
  function setPresence(text) { byId('availability').textContent = text; root.dataset.available = String(available); }
  function controls() {
    input.disabled = !available || busy;
    send.disabled = !available || busy || !token || !input.value.trim();
    suggestions.querySelectorAll('button').forEach(button => { button.disabled = !available || busy || !token; });
    suggestions.hidden = messages.length > 0 || busy || verifying;
    log.setAttribute('aria-busy', String(busy));
    byId('counter').textContent = `${input.value.length} / ${maxLength}`;
    handoff.textContent = messages.some(m => m.role === 'user') ? 'Continuar por WhatsApp ↗' : 'Hablar con el equipo ↗';
  }
  function save() { try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), messages: messages.slice(-20) })); } catch {} }
  function restore() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
      if (!stored || !Number.isFinite(stored.savedAt) || Date.now() - stored.savedAt > 2 * 60 * 60 * 1000 || !Array.isArray(stored.messages) || stored.messages.length > 20 || stored.messages.length % 2) return;
      if (!stored.messages.every((m, i) => m && m.role === (i % 2 ? 'assistant' : 'user') && typeof m.content === 'string' && m.content.trim() && m.content.length <= (m.role === 'user' ? 1800 : 6000))) return;
      messages = stored.messages.map(m => ({ role: m.role, content: m.content }));
    } catch {}
  }
  function scroll(force = false) { if (force || log.scrollHeight - log.scrollTop - log.clientHeight < 140) log.scrollTop = log.scrollHeight; }
  function bubble(role, text) {
    const article = document.createElement('article'); article.className = `assistant-message assistant-message-${role === 'user' ? 'user' : 'ai'}`;
    const speaker = document.createElement('span'); speaker.className = 'assistant-speaker'; speaker.textContent = role === 'user' ? 'Tú' : 'AlSe · IA';
    const p = document.createElement('p'); p.textContent = text;
    article.append(speaker, p); log.append(article); return { article, p };
  }
  function render() { log.replaceChildren(); bubble('assistant', WELCOME); for (const m of messages) bubble(m.role, m.content); scroll(true); controls(); }
  function boundedHistory(next) {
    const history = [...messages, { role: 'user', content: next }].slice(-11);
    while (history.length > 1 && history.reduce((n, m) => n + m.content.length, 0) > 10000) history.splice(0, 2);
    return history;
  }
  async function loadTurnstile(version) {
    if (!window.turnstile) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script'); script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; script.async = true; script.defer = true;
        const timeout = setTimeout(() => { script.remove(); reject(new Error('verification')); }, 12000);
        script.onload = () => { clearTimeout(timeout); resolve(); };
        script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error('verification')); };
        document.head.append(script);
      });
    }
    if (version !== configVersion) return;
    if (widgetId !== undefined) window.turnstile.remove(widgetId);
    widgetId = window.turnstile.render(byId('verification'), {
      sitekey: config.turnstileSiteKey, action: 'alselabs_chat', theme: 'dark', size: root.clientWidth < 340 ? 'compact' : 'flexible', appearance: 'interaction-only',
      'before-interactive-callback': () => { verifying = true; controls(); },
      'after-interactive-callback': () => { verifying = false; controls(); },
      callback: value => { token = value; verifying = false; if (!busy && feedback.dataset.error !== 'true') status('Listo para conversar. No compartas contraseñas ni datos sensibles.'); controls(); },
      'expired-callback': () => { token = ''; controls(); },
      'error-callback': () => { token = ''; verifying = false; status('No se pudo completar la verificación. Reintenta la conexión o habla con el equipo.', true); retry.hidden = false; controls(); }
    });
  }
  async function connect() {
    const version = ++configVersion;
    configController?.abort(); configController = new AbortController();
    const currentController = configController;
    const timeout = setTimeout(() => currentController.abort(), 8000);
    available = false; token = ''; verifying = false; retry.hidden = true; setPresence('Comprobando disponibilidad…'); controls();
    try {
      const response = await fetch('/api/chat-config', { cache: 'no-store', credentials: 'omit', signal: currentController.signal });
      if (!response.ok) throw new Error('unavailable');
      const next = await response.json();
      if (version !== configVersion) return;
      if (next.available !== true || typeof next.turnstileSiteKey !== 'string' || !next.turnstileSiteKey) throw new Error('unavailable');
      config = next; maxLength = Math.min(1800, Number(next.maxMessageLength) || 1800); input.maxLength = maxLength;
      available = true; setPresence('Disponible · verificando acceso'); status('Completando la verificación de acceso…'); controls();
      await loadTurnstile(version);
      if (version === configVersion) setPresence('Disponible');
    } catch {
      if (version !== configVersion) return;
      available = false; setPresence('No disponible'); status(errors.unavailable, true); retry.hidden = false; controls();
    } finally { clearTimeout(timeout); }
  }
  async function ask(text) {
    text = text.trim();
    if (!available || busy || !token || !text || text.length > maxLength) return;
    const id = ++operation;
    const history = boundedHistory(text);
    for (const node of failedNodes) node.remove(); failedNodes = [];
    busy = true; pendingText = text; retry.hidden = true; const verificationToken = token; token = '';
    input.value = ''; const question = bubble('user', text); const reply = bubble('assistant', '');
    const dots = document.createElement('div'); dots.className = 'assistant-typing'; dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) dots.append(document.createElement('span'));
    reply.article.append(dots); controls(); scroll(true); status('AlSe está preparando tu respuesta…');
    controller = new AbortController(); const activeController = controller;
    const timeout = setTimeout(() => activeController.abort(), 45000);
    let answer = '', completed = false, truncated = false;
    try {
      const response = await fetch('/api/chat', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' }, body: JSON.stringify({ messages: history, verificationToken, requestId: crypto.randomUUID() }), signal: activeController.signal });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})); const error = new Error(result.error || 'unavailable');
        const retryAfter = Number(response.headers.get('Retry-After')); if (retryAfter > 0 && retryAfter <= 86400) error.retryAfter = retryAfter;
        throw error;
      }
      if (!response.headers.get('Content-Type')?.includes('text/event-stream')) throw new Error('unavailable');
      for await (const event of readEvents(response.body, activeController.signal)) {
        if (id !== operation) return;
        const data = JSON.parse(event.data);
        if (event.event === 'error') throw new Error(data.error || 'interrupted');
        if (event.event === 'delta') {
          if (typeof data.text !== 'string' || answer.length + data.text.length > 6000) throw new Error('interrupted');
          answer += data.text; dots.remove(); reply.p.textContent = answer; scroll();
        }
        if (event.event === 'done') { completed = true; truncated = data.truncated === true; }
      }
      if (!completed || !answer.trim()) throw new Error('interrupted');
      messages.push({ role: 'user', content: text }, { role: 'assistant', content: answer }); messages = messages.slice(-20); save();
      status(truncated ? 'La respuesta alcanzó su límite de extensión. Puedes pedir más detalles.' : 'Puedes seguir preguntando o revisar tu resumen para WhatsApp.');
      announcement.textContent = `AlSe respondió: ${answer}`;
    } catch (error) {
      if (id !== operation) return;
      const code = error.name === 'AbortError' ? 'timeout' : error.message;
      if (answer) { reply.article.classList.add('assistant-message-partial'); failedNodes = [question.article, reply.article]; announcement.textContent = 'Respuesta interrumpida; puedes reintentar.'; }
      else { reply.article.remove(); question.article.remove(); }
      status((errors[code] || 'No se pudo obtener una respuesta. Reintenta tu consulta o habla con el equipo.') + (error.retryAfter ? ` Vuelve a intentarlo en ${error.retryAfter} segundos.` : ''), true);
      input.value = text; retry.hidden = false;
    } finally {
      clearTimeout(timeout);
      if (id === operation) { busy = false; pendingText = ''; dots.remove(); controls(); input.focus({ preventScroll: true }); if (widgetId !== undefined) window.turnstile?.reset(widgetId); }
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); ask(input.value); });
  input.addEventListener('input', controls);
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); ask(input.value); } });
  suggestions.querySelectorAll('button').forEach(button => button.addEventListener('click', () => ask(button.textContent)));
  retry.addEventListener('click', () => { if (!busy) connect(); });
  reset.addEventListener('click', () => {
    operation++; controller?.abort(); busy = false; token = ''; messages = []; failedNodes = []; pendingText = ''; input.value = ''; summary.value = ''; review.close();
    try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
    render(); status(available ? 'Conversación reiniciada. ¿Qué te gustaría construir?' : errors.unavailable, !available); announcement.textContent = 'Conversación borrada.';
    if (widgetId !== undefined) window.turnstile?.reset(widgetId); if (available) input.focus({ preventScroll: true });
  });
  function updateWhatsApp() {
    const url = new URL(whatsappBase);
    if (url.origin !== 'https://wa.me' || !/^\/\d{8,15}$/.test(url.pathname)) return;
    url.searchParams.set('text', summary.value.slice(0, 3000)); whatsapp.href = url.href;
  }
  handoff.addEventListener('click', () => {
    const requests = messages.filter(m => m.role === 'user').map(m => m.content);
    const draft = pendingText || input.value.trim();
    if (draft && draft !== requests.at(-1)) requests.push(draft);
    const requirements = requests.slice(-6).map(content => `• ${content.slice(0, 350)}${content.length > 350 ? '…' : ''}`).join('\n');
    summary.value = `Hola, equipo de AlSe Labs. Quisiera una propuesta para mi proyecto.${requirements ? `\n\nMis requerimientos (resumen de mis mensajes):\n${requirements}` : '\n\nMi negocio y lo que necesito: '}`.slice(0, 2600);
    updateWhatsApp(); review.showModal(); summary.focus();
  });
  summary.addEventListener('input', updateWhatsApp);
  review.addEventListener('click', event => { if (event.target === review) { const r = review.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) review.close(); } });
  restore(); render(); connect();
}
