'use strict';

const storefrontApi = (() => {
  const messages = {
    coupon:['El cupón no está vigente o no existe.','This coupon is not valid or has expired.'],
    closed:['La cotización ya no admite cambios.','This quote is no longer open for changes.'],
    stock:['No quedan suficientes unidades disponibles.','There are not enough units in stock.'],
    model:['Sube un GLB válido de hasta 2 MB con recursos integrados.','Upload a valid GLB up to 2 MB with embedded assets.'],
    price_changed:['El precio cambió. Revisa el total actualizado y vuelve a enviar.','The price changed. Review the updated total and send it again.'],
    cart_changed:['Un producto de tu carrito ya no está disponible. Revísalo y vuelve a enviarlo.','A product in your cart is no longer available. Review it and send it again.'],
    duplicate:['Ese identificador ya está en uso.','That identifier is already in use.'],
    gallery_limit:['Puedes subir hasta seis fotos por producto.','You can upload up to six photos per product.'],
    unavailable:['El servidor no está disponible. Intenta de nuevo.','The server is unavailable. Try again.'],
    invalid:['Revisa los datos de la solicitud.','Check your request details.'],
    image:['La imagen no es válida o supera 2 MB.','The image is invalid or larger than 2 MB.'],
    rate:['Demasiados intentos. Intenta más tarde.','Too many attempts. Try again later.'],
    credentials:['Correo o contraseña incorrectos.','Incorrect email or password.'],
    auth:['Inicia sesión para continuar.','Sign in to continue.'],
    session:['La sesión cambió. Intenta de nuevo.','The session changed. Try again.'],
  };
  const paymentNote = 'No pagas nada ahora. Te respondemos en un plazo de 24 horas con el total. Al aceptarlo pagas en línea el 50% de anticipo para empezar. Recogida gratuita en Stoughton, WI; el envío se cotiza aparte.';
  Object.assign(english, {
    [paymentNote]:"No payment now. We'll reply within 24 hours with your total. Once you accept it, you pay a 50% deposit online to start. Free pickup in Stoughton, WI; shipping quoted separately.",
    'Administración':'Administration', 'Correo':'Email', 'Contraseña':'Password',
    'Iniciar sesión':'Sign in', 'Cerrar sesión':'Sign out', 'Actualizar pedidos':'Refresh orders',
    'Aún no hay solicitudes.':'No requests yet.', 'Nombre':'Name', 'Teléfono o WhatsApp (opcional)':'Phone or WhatsApp (optional)',
    'Datos de contacto':'Contact details', 'Correo electrónico':'Email address',
    'Código de descuento (opcional)':'Discount code (optional)',
    'Notas (opcional)':'Notes (optional)', 'Notas del cliente':'Customer notes',
    'Enviar solicitud':'Send request', 'Solicitud enviada. Referencia':'Request sent. Reference',
    'Resumen del pedido':'Order summary', 'Envío por cotizar.':'Shipping quoted separately.',
    'Revisaremos tu solicitud y te contactaremos.':'We will review your request and contact you.',
    'El equipo revisará tu solicitud y te contactará.':'We will review your request and contact you.',
    'Los cambios guardados se publican en Inicio.':'Saved changes are published to Home.',
  });

  let session;
  let openingSession;
  async function ensureSession() {
    if (session) return session;
    openingSession ??= call('session').finally(() => { openingSession = null; });
    return openingSession;
  }

  async function call(action, values, query = {}) {
    const options = {cache:'no-store'};
    if (values) {
      const state = await ensureSession();
      const form = new FormData();
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined && value !== null) form.append(key, value);
      }
      options.method = 'POST';
      options.body = form;
      options.headers = {'X-CSRF-Token':state.csrf};
    }
    const response = await fetch('/api.php?' + new URLSearchParams({action,...query}), options);
    const result = await response.json();
    if (result.csrf) session = result;
    if (!response.ok) {
      if (result.error === 'session' || result.error === 'auth') session = null;
      if (result.error === 'auth') document.dispatchEvent(new Event('admin-session-ended'));
      throw new Error(result.error);
    }
    return result;
  }

  function error(error) {
    return (messages[error.message] || messages.unavailable)[languagePicker.value === 'en' ? 1 : 0];
  }

  function contact(form, {notes = false} = {}) {
    const fields = document.createElement('fieldset');
    fields.className = 'store-contact';
    fields.innerHTML = `<legend>Datos de contacto</legend>
      <label><span>Nombre</span><input required name="name" maxlength="100" autocomplete="name"></label>
      <label><span>Correo electrónico</span><input required type="email" name="email" maxlength="190" autocomplete="email"></label>
      <label><span>Teléfono o WhatsApp (opcional)</span><input type="tel" name="phone" minlength="7" maxlength="24" autocomplete="tel"></label>
      <label><span>Código de descuento (opcional)</span><input name="coupon" maxlength="24" autocomplete="off"></label>`;
    if (notes) {
      fields.insertAdjacentHTML('beforeend',
        '<label><span>Notas (opcional)</span><textarea name="notes" rows="3" maxlength="1200"></textarea></label>');
    }
    const submit = form.querySelector('button[type=submit]');
    const note = document.createElement('p');
    note.className = 'hint';
    note.textContent = paymentNote;
    const terms = document.createElement('p');
    terms.className = 'hint';
    terms.innerHTML = '<span>Garantía de 30 días.</span> <a href="/policies.html" target="_blank" rel="noopener" style="text-decoration:underline">Ver condiciones</a>';
    // translatePage skips dialogs, so translate these fields here.
    if (form.closest('dialog')) {
      for (const element of [...fields.querySelectorAll('legend, span'),note,...terms.children]) element.textContent = translate(element.textContent);
    }
    (submit.closest('.quote') || submit).before(fields,note,terms);
  }

  function mount(panel, render) {
    panel.classList.add('admin-locked');
    const tools = document.createElement('div');
    tools.innerHTML = `
      <form class="admin-login"><label>Correo<input name="email" type="email" required autocomplete="username"></label>
      <label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label><button class="btn">Iniciar sesión</button></form>
      <div class="actions" hidden><button class="btn outline" type="button">Actualizar pedidos</button><button class="btn outline" type="button">Cerrar sesión</button></div>
      <p role="status"></p>`;
    panel.firstElementChild.after(tools);
    const form = tools.querySelector('form');
    const status = tools.querySelector('[role=status]');
    const actions = tools.querySelector('.actions');
    const [reload, logout] = actions.children;
    let revision = 0;

    function allow(value) {
      const changed = panel.classList.contains('admin-locked') === value;
      panel.classList.toggle('admin-locked', !value);
      actions.hidden = !value;
      form.hidden = value;
      if (!value) render([]);
      if (changed) document.dispatchEvent(new CustomEvent('store-admin-change',{detail:value}));
    }

    async function refresh() {
      const attempt = ++revision;
      status.textContent = '';
      try {
        const state = await ensureSession();
        if (attempt !== revision) return;
        allow(state.admin);
        if (state.admin) {
          const {orders} = await call('requests');
          if (attempt === revision) render(orders);
        }
      } catch (failure) {
        if (attempt !== revision && failure.message !== 'auth') return;
        status.textContent = error(failure);
      }
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('button');
      submit.disabled = true;
      status.textContent = '';
      try {
        await call('login', Object.fromEntries(new FormData(form)));
        form.reset();
        await refresh();
      } catch (failure) {
        status.textContent = error(failure);
      } finally {
        submit.disabled = false;
      }
    });
    reload.addEventListener('click', refresh);
    logout.addEventListener('click', async () => {
      try {
        await call('logout', {});
        revision++;
        allow(false);
        status.textContent = '';
      } catch (failure) {
        status.textContent = error(failure);
      }
    });
    document.addEventListener('admin-session-ended', () => { revision++; allow(false); });
    return refresh;
  }
  return {call,error,contact,mount,paymentNote};
})();

