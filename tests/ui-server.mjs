// SOLO pruebas visuales locales. No se copia al build ni se sirve en producción.
// Respuestas/Turnstile son fixtures explícitas, no una demostración de IA real.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../public/', import.meta.url));
const mock = `
window.__uiCalls = [];
let callback;
window.turnstile = {
  render(element, options) { callback = options.callback; if(location.search.includes('challenge')){const block=document.createElement('div');block.style='width:230px;height:150px;background:#15223d;font:11px monospace;color:white;padding:12px;box-sizing:border-box';block.textContent='FIXTURE: verificación interactiva de 230 × 150';element.append(block);options['before-interactive-callback']();}else setTimeout(()=>callback('fixture-token'),0); return 'fixture-widget'; },
  reset() { setTimeout(()=>callback('fixture-token'),0); }, remove() {}
};
const realFetch = window.fetch;
window.fetch = async (url, options) => {
  if (url === '/api/chat-config') return new Response(JSON.stringify({available:true,maxMessageLength:1800,turnstileSiteKey:'fixture-site-key'}),{headers:{'Content-Type':'application/json'}});
  if (url !== '/api/chat') return realFetch(url, options);
  const body = JSON.parse(options.body); window.__uiCalls.push(body);
  const content = body.messages.at(-1).content;
  if (content === 'ERROR') return new Response(JSON.stringify({error:'provider_limit'}),{status:503,headers:{'Content-Type':'application/json'}});
  if (content === 'SLOW') return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
  const text = content.includes('página web') ? 'FIXTURE DE PRUEBA: una landing tiene un precio publicado desde S/ 450. ¿Qué necesita tu negocio?' : 'FIXTURE DE PRUEBA: recibí tu consulta. <img src=x onerror=alert(1)> ¿Qué funcionalidades necesitas?';
  const encoder = new TextEncoder(); let timer;
  const stream = new ReadableStream({start(c){const pieces=text.match(/.{1,18}/gs);let i=0;timer=setInterval(()=>{if(options.signal.aborted){clearInterval(timer);c.error(new DOMException('Aborted','AbortError'));return;}if(i<pieces.length)c.enqueue(encoder.encode('event: delta\\ndata: '+JSON.stringify({text:pieces[i++]})+'\\n\\n'));else{clearInterval(timer);c.enqueue(encoder.encode('event: done\\ndata: {}\\n\\n'));c.close();}},70);},cancel(){clearInterval(timer);}});
  return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});
};
`;
createServer(async (req,res)=>{
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');return res.end(mock);}
    const file=resolve(root,'.'+decodeURIComponent(path==='/'?'/index.html':path));
    if(!file.startsWith(resolve(root)+sep)) {res.statusCode=403;return res.end();}
    let content=await readFile(file);
    if(path==='/')content=content.toString().replace('<script type="module" src="assistant.js"></script>','<script src="/fixture.js"></script><script type="module" src="assistant.js"></script>').replace('<body>','<body><div style="position:fixed;top:0;left:0;z-index:1000;background:#fff;color:#000;font:10px monospace;padding:2px">PRUEBA LOCAL CON FIXTURES · SIN IA REAL</div>');
    res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.png':'image/png'})[extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');res.end(content);
  }catch{res.statusCode=404;res.end();}
}).listen(3001,'127.0.0.1',()=>console.log('Local UI FIXTURE (not real AI): http://127.0.0.1:3001'));
