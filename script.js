/* REPOSITORIO DE PROYECTOS: para agregar uno, rellena un objeto con
   title (nombre), tag (tipo: Landing, Tienda, Agente de IA...), url (enlace al proyecto) e img (captura, ruta o URL).
   Los que tienen url vacía se muestran como "Próximamente" y no son clicables. */
const PROJECTS=[
  {title:"Proyecto 1",tag:"Landing page",url:"",img:""},
  {title:"Proyecto 2",tag:"Tienda online",url:"",img:""},
  {title:"Proyecto 3",tag:"Agente de IA",url:"",img:""},
  {title:"Proyecto 4",tag:"Sitio web",url:"",img:""},
  {title:"Proyecto 5",tag:"Sistema a medida",url:"",img:""},
  {title:"Proyecto 6",tag:"Automatización",url:"",img:""}
];
(function(){
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const card=p=>{
    const live=!!p.url;
    const shot=p.img?`<img src="${esc(p.img)}" alt="Vista previa de ${esc(p.title)}" loading="lazy">`:`<span class="ph-note">Captura próximamente</span>`;
    const inner=`<div class="pshot">${shot}</div><div class="pbody"><div><h3>${esc(p.title)}</h3><small>${esc(p.tag)}</small></div><span class="parrow" aria-hidden="true">${live?'↗':'·'}</span></div>`;
    return live?`<a class="pcard" href="${esc(p.url)}" target="_blank" rel="noopener">${inner}</a>`:`<div class="pcard empty" aria-label="${esc(p.title)}, próximamente">${inner}</div>`;
  };
  const html=PROJECTS.map(card).join('');
  document.getElementById('projTrack').innerHTML=html+html;
})();

// Web3Forms identifica al destinatario mediante una clave pública asociada a su correo.
(function(){
  const form = document.getElementById('request-form');
  if (!form) return;

  const service = document.getElementById('request-service');
  const status = document.getElementById('request-status');
  const button = form.querySelector('button[type="submit"]');
  const buttonLabel = button.querySelector('.submit-label');
  let sending = false;

  document.querySelectorAll('[data-service]').forEach(function(link){
    link.addEventListener('click', function(){
      if (!sending) service.value = link.dataset.service;
    });
  });

  const textFields = form.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]), textarea');
  textFields.forEach(function(field){
    field.addEventListener('input', function(){ field.setCustomValidity(''); });
  });

  function showStatus(state, message){
    status.dataset.state = state;
    status.textContent = message;
    if (state === 'error') {
      const email = document.createElement('a');
      email.href = 'mailto:alselabspe@gmail.com';
      email.textContent = 'alselabspe@gmail.com';
      status.append(' También puedes escribirnos a ', email, '.');
    }
    status.hidden = false;
    status.focus({preventScroll:true});
  }

  form.addEventListener('submit', async function(event){
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(form.elements.namedItem('access_key').value.trim())) {
      event.preventDefault();
      showStatus('error', 'El envío no está disponible por ahora. Conservamos los datos de tu solicitud.');
      return;
    }
    if (!window.fetch || !window.AbortController || !window.FormData) return;
    event.preventDefault();
    if (sending) return;

    // Valida los valores reales, también cuando solo se escriben espacios.
    textFields.forEach(function(field){
      field.value = field.value.trim();
      field.setCustomValidity(field.value && field.minLength > 0 && field.value.length < field.minLength
        ? 'Escribe al menos ' + field.minLength + ' caracteres.' : '');
    });
    if (!form.reportValidity()) return;
    if (form.elements.namedItem('botcheck').checked) return;

    const payload = new FormData(form);
    payload.delete('redirect');
    payload.set('subject', 'Nueva solicitud · ' + payload.get('Servicio') + ' · AlSe Labs');
    payload.set('replyto', payload.get('email'));
    payload.set('Origen', window.location.href);

    sending = true;
    button.disabled = true;
    buttonLabel.textContent = 'Enviando solicitud…';
    form.setAttribute('aria-busy', 'true');
    status.hidden = true;

    const controller = new AbortController();
    const timeout = setTimeout(function(){ controller.abort(); }, 25000);

    try {
      const response = await fetch(form.action, {
        method:'POST',
        headers:{'Accept':'application/json'},
        body:payload,
        signal:controller.signal
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        throw new Error('El servicio no confirmó el envío.');
      }
      form.reset();
      showStatus('success', 'Solicitud recibida. Gracias por contarnos tu idea; te responderemos al correo que indicaste.');
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'El envío tardó más de lo esperado y no pudimos confirmarlo. Tus datos siguen aquí para que puedas volver a intentarlo.'
        : 'No pudimos confirmar el envío. Revisa tu conexión e inténtalo de nuevo; conservamos lo que escribiste.';
      showStatus('error', message);
    } finally {
      clearTimeout(timeout);
      sending = false;
      button.disabled = false;
      buttonLabel.textContent = 'Enviar solicitud';
      form.removeAttribute('aria-busy');
    }
  });
})();
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rot = document.getElementById('rot');
  if (rot && !reduce) {
    var items = rot.children, n = items.length, i = 0;
    setInterval(function(){
      i = (i + 1) % n;
      Array.prototype.forEach.call(items, function(el){ el.style.transform = 'translateY(' + (-i * 100) + '%)'; });
    }, 2300);
  }
  var hero = document.querySelector('.hero');
  if (hero && !reduce) {
    hero.addEventListener('pointermove', function(e){
      var r = hero.getBoundingClientRect();
      hero.style.setProperty('--gx', (e.clientX - r.left) + 'px');
      hero.style.setProperty('--gy', (e.clientY - r.top) + 'px');
    });
  }
  document.querySelectorAll('.card').forEach(function(c){
    c.addEventListener('pointermove', function(e){
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
})();
