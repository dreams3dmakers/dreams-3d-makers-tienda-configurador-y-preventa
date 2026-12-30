'use strict';
// Sends business requests through the same endpoint as custom projects, so they reach the same dashboard and emails.
const say = (es, en) => language.value === 'es' ? es : en;
const requestIds = new WeakMap();
for (const form of document.querySelectorAll('.business-form')) {
  const status = form.querySelector('[role=status]');
  const button = form.querySelector('button');
  // A changed form is a new request; sending the same one again keeps its number.
  form.addEventListener('input', () => requestIds.delete(form));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = new FormData(form);
    const file = values.get('file');
    status.className = 'full bad';
    if (file?.size > 2097152) { status.textContent = say('La imagen supera 2 MB.', 'The image is larger than 2 MB.'); return; }
    status.textContent = '';
    button.disabled = true;
    try {
      if (!requestIds.has(form)) requestIds.set(form, [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join(''));
      const description = [
        say('PEDIDO DE EMPRESA', 'BUSINESS ORDER') + ' · ' + values.get('company').trim(),
        say('Producto: ', 'Product: ') + values.get('product'),
        values.get('needed') && say('Lo necesita para: ', 'Needed by: ') + values.get('needed'),
        values.get('details').trim(),
      ].filter(Boolean).join('\n');
      const body = new FormData();
      for (const [key, value] of Object.entries({kind:'custom', requestId:requestIds.get(form), description, count:values.get('count'),
        name:values.get('name'), email:values.get('email'), phone:values.get('phone')})) body.append(key, value);
      if (file?.size) { body.append('reference', file.name); body.append('file', file); }
      const {csrf} = await (await fetch('/api.php?action=session', {cache:'no-store'})).json();
      const response = await fetch('/api.php?action=request', {method:'POST', body, headers:{'X-CSRF-Token':csrf}});
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error);
      status.className = 'full ok';
      status.textContent = say('Recibimos tu solicitud. Referencia: ', 'We received your request. Reference: ') + answer.id.slice(0, 8).toUpperCase();
      form.reset();
      requestIds.delete(form);
      if (navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl) navigator.sendBeacon?.('/api.php?action=event', new URLSearchParams({event:'quote', detail:''}));
    } catch (error) {
      status.textContent = error.message === 'rate' ? say('Demasiados intentos. Intenta más tarde.', 'Too many attempts. Try again later.')
        : error.message === 'image' ? say('La imagen no es válida.', 'The image is not valid.')
        : say('No se pudo enviar. Intenta de nuevo o escríbenos por WhatsApp.', 'It could not be sent. Try again or message us on WhatsApp.');
    } finally { button.disabled = false; }
  });
}
