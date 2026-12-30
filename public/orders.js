'use strict';

const ordersKey = 'forma3d-demo-orders-usd-v1';
const server = typeof storefrontApi === 'undefined' ? null : storefrontApi;
const formatPrice = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const summary = document.getElementById('summary');
const panel = document.createElement('section');
panel.className = 'wrap catalog';
panel.id = 'panel-demo';
panel.hidden = true;
panel.innerHTML = `
  <h2>Panel de pedidos</h2>
  ${server ? '' : '<p>Modo de demostración. Los registros se guardan en este navegador. Usa datos ficticios.</p>'}
  <div class="split" style="margin-top:24px">
    <div><h3>Solicitudes</h3><div id="order-list"></div></div>
    <form id="calculator">
      <h3>Calculadora en USD</h3>
      <div class="row">
        <label>Gramos de filamento<input name="grams" type="number" min="0" step="any" required value="250"></label>
        <label>Costo por kilo<input name="kilo" type="number" min="0" step="any" required value="22"></label>
        <label>Horas de máquina<input name="machineHours" type="number" min="0" step="any" required value="3"></label>
        <label>Tarifa de máquina por hora<input name="machineRate" type="number" min="0" step="any" required value="2"></label>
        <label>Horas de trabajo manual<input name="laborHours" type="number" min="0" step="any" required value="0.5"></label>
        <label>Tarifa de trabajo por hora<input name="laborRate" type="number" min="0" step="any" required value="20"></label>
        <label>Empaque y otros costos<input name="extras" type="number" min="0" step="any" required value="2"></label>
        <label>Margen (%)<input name="margin" type="number" min="0" max="95" step="any" required value="40"></label>
      </div>
      <output id="calculated-price" aria-live="polite"></output>
    </form>
  </div>`;
document.querySelector('main').append(panel);

const submitDemo = document.createElement('button');
submitDemo.className = server ? 'btn' : 'btn outline';
if (server) document.getElementById('download').className = 'btn outline';
submitDemo.type = 'button';
submitDemo.textContent = 'Crear pedido de prueba';
summary.querySelector('.actions').prepend(submitDemo);

const paymentHint = document.createElement('p');
paymentHint.className = 'hint';
if (server) summary.querySelector('.actions').before(paymentHint);

const feedback = document.createElement('p');
feedback.setAttribute('role', 'status');
summary.querySelector('.actions').after(feedback);

function readOrders() {
  return JSON.parse(localStorage.getItem(ordersKey) || '[]');
}

function saveOrders(orders) {
  localStorage.setItem(ordersKey, JSON.stringify(orders));
}

let remoteOrders = [];
function renderOrders(orders = server ? remoteOrders : readOrders()) {
  const list = document.getElementById('order-list');
  list.replaceChildren();
  if (!orders.length) list.textContent = translate(server ? 'Aún no hay solicitudes.' : 'Aún no hay solicitudes de prueba.');
  for (const order of orders) {
    const card = document.createElement('article');
    card.className = 'product';
    card.style.cssText = 'display:grid;margin-top:12px;overflow-wrap:anywhere';
    const heading = document.createElement('strong');
    const orderProduct = languagePicker.value === 'en' && order.productEn ? order.productEn : translate(order.product || 'Proyecto a medida');
    heading.textContent = order.id + ' · ' + orderProduct;
    const details = document.createElement('p');
    details.style.whiteSpace = 'pre-line';
    details.textContent = order.kind === 'catalog'
      ? [order.description || order.design, order.base && translate('Base') + ' ' + translate(order.base), order.letters && translate('Texto') + ' ' + translate(order.letters), order.count + ' ' + translate('unidades'), formatPrice.format(order.total / 100) + ' USD'].filter(Boolean).join(' · ')
      : [order.description, order.count + ' ' + translate('unidades'), order.reference].filter(Boolean).join(' · ');
    const status = document.createElement('label');
    status.textContent = translate('Estado de producción');
    const select = document.createElement('select');
    for (const step of ['En revisión', 'Confirmado', 'En impresión', 'Entregado']) {
      select.add(new Option(translate(step), step, false, step === order.status));
    }
    const statusMessage = document.createElement('p');
    statusMessage.setAttribute('role', 'status');
    select.addEventListener('change', async () => {
      if (server) {
        select.disabled = true;
        statusMessage.textContent = '';
        try {
          await server.call('status', {id:order.id, status:select.value});
          order.status = select.value;
          renderOrders(orders);
        } catch (error) {
          select.value = order.status;
          statusMessage.textContent = server.error(error);
        } finally {
          select.disabled = false;
        }
        return;
      }
      const snapshot = readOrders();
      const record = snapshot.find((item) => item.id === order.id);
      if (record) {
        record.status = select.value;
        saveOrders(snapshot);
      }
    });
    status.append(select);
    card.append(heading, details);
    if (order.quoteChangeRequested) {
      const badge = document.createElement('span');
      badge.textContent = languagePicker.value === 'en' ? 'Quote change requested' : 'Cambio de cotización solicitado';
      badge.style.cssText = 'justify-self:start;padding:4px 10px;border-radius:999px;background:#ffda8a;color:#402700;font-size:.875rem;font-weight:700';
      heading.after(badge);
    }
    if (order.notes) {
      const notes = document.createElement('p');
      notes.style.whiteSpace = 'pre-wrap';
      notes.textContent = translate('Notas del cliente') + ': ' + order.notes;
      card.append(notes);
    }
    for (const payment of order.payments || []) {
      const paid = document.createElement('p');
      paid.textContent = (payment.live ? '' : localized('PRUEBA, sin dinero real · ', 'TEST, no real money · '))
        + (payment.kind === 'deposit' ? localized('Anticipo pagado con Stripe: ', 'Deposit paid with Stripe: ') : localized('Resto pagado con Stripe: ', 'Balance paid with Stripe: '))
        + money.format(payment.cents / 100) + ' · ' + payment.at.slice(0, 10);
      card.append(paid);
    }
    if (server) {
      const contact = document.createElement('p');
      contact.textContent = [order.name,order.phone].filter(Boolean).join(' · ');
      card.append(contact);
      if (order.email) {
        const email = document.createElement('a');
        email.href = 'mailto:' + encodeURIComponent(order.email);
        email.textContent = order.email;
        card.append(email);
      }
    }
    if ((server && order.hasImage) || (order.image && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(order.image))) {
      const image = document.createElement('img');
      image.className = 'order-reference';
      image.alt = translate('Imagen de referencia');
      image.src = server ? '/api.php?action=image&id=' + encodeURIComponent(order.id) : order.image;
      image.loading = 'lazy';
      card.append(image);
    }
    card.append(status, statusMessage);
    if (server && typeof orderWorkflowControls === 'function') card.append(orderWorkflowControls(order));
    if (server && order.status !== 'Entregado') {
      const reject = order.status === 'En revisión';
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn outline';
      close.style.cssText = 'justify-self:start;color:#ffb5ab;border-color:#9b5d59';
      close.textContent = reject ? localized('Rechazar solicitud', 'Reject request') : localized('Cancelar pedido', 'Cancel order');
      close.addEventListener('click', async () => {
        const question = reject ? localized('¿Rechazar esta solicitud?', 'Reject this request?') : localized('¿Cancelar este pedido?', 'Cancel this order?');
        if (!window.confirm(question)) return;
        close.disabled = true;
        statusMessage.textContent = '';
        try {
          await server.call('order-close', {id:order.id, reason:reject ? 'rejected' : 'cancelled'});
          remoteOrders = remoteOrders.filter(item => item.id !== order.id);
          renderOrders();
        } catch (error) {
          statusMessage.textContent = error.message === 'closed'
            ? localized('El estado del pedido cambió. Actualiza la lista.', 'The order status changed. Refresh the list.')
            : server.error(error);
          close.disabled = false;
        }
      });
      card.append(close);
    }
    list.append(card);
  }
}

let draft;
const requestNumbers = new Map();
if (server) {
  server.contact(document.getElementById('config'), {notes: true});
  server.contact(document.getElementById('custom-form'));
}
document.addEventListener('order-preview', (event) => {
  const source = event.detail.kind === 'catalog' ? 'config' : 'custom-form';
  const form = server ? new FormData(document.getElementById(source)) : null;
  const contact = form ? Object.fromEntries(['name','email','phone','coupon','notes'].map(name => [name,form.get(name)])) : {};
  // Reviewing the same request again keeps its number, so it cannot be sent twice.
  const signature = JSON.stringify([event.detail,contact,event.detail.file?.lastModified,event.detail.file?.size]);
  if (!requestNumbers.has(signature)) requestNumbers.set(signature,[...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2,'0')).join(''));
  draft = {...event.detail, ...contact, requestId:requestNumbers.get(signature)};
  if (contact.notes?.trim()) {
    document.getElementById('summary-body').textContent += '\n\n' + translate('Notas del cliente') + ':\n' + contact.notes.trim();
  }
  if (server) paymentHint.textContent = translate(server.paymentNote);
  feedback.replaceChildren();
  submitDemo.hidden = false;
  submitDemo.textContent = translate(server ? 'Enviar solicitud' : (draft.kind === 'catalog' ? 'Crear pedido de prueba' : 'Registrar solicitud de prueba'));
});

function imageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('File read aborted'));
    reader.readAsDataURL(file);
  });
}

submitDemo.addEventListener('click', async () => {
  if (!draft) return;
  const snapshot = draft;
  const {file, ...record} = snapshot;
  submitDemo.disabled = true;
  try {
    if (server) {
      const sent = await server.call('request', {...record, ...(file ? {file} : {})});
      track('quote');
      if (draft === snapshot) {
        submitDemo.hidden = true;
        summary.dataset.requestReference = sent.id;
        summary.dataset.requestSentAt = new Date().toISOString();
        feedback.textContent = translate('Solicitud enviada. Referencia') + ': ' + sent.id;
      }
      return;
    }
    if (file) record.image = await imageAsDataUrl(file);
    const id = 'F3-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase();
    const orders = readOrders();
    orders.unshift({...record, id, status: record.kind === 'catalog' ? 'Confirmado' : 'En revisión'});
    saveOrders(orders);
    if (draft === snapshot) {
      submitDemo.hidden = true;
      const link = document.createElement('a');
      link.href = '#panel-demo';
      link.textContent = translate('Abrir panel demo');
      link.addEventListener('click', () => summary.close());
      feedback.replaceChildren(translate('Registro de prueba') + ' ' + id + ' ' + translate('guardado.') + ' ', link);
    }
    renderOrders();
  } catch (error) {
    if (draft === snapshot) feedback.textContent = server ? server.error(error) : translate('El navegador no pudo guardar el registro de prueba.');
  } finally {
    submitDemo.disabled = false;
  }
});

const calculator = document.getElementById('calculator');
function calculate() {
  const output = document.getElementById('calculated-price');
  if (!calculator.checkValidity()) {
    output.textContent = translate('Revisa los valores ingresados.');
    return;
  }
  const values = new FormData(calculator);
  const number = (key) => Number(values.get(key));
  const cost = number('grams') / 1000 * number('kilo')
    + number('machineHours') * number('machineRate')
    + number('laborHours') * number('laborRate') + number('extras');
  const price = Math.ceil(cost * 100 / (1 - number('margin') / 100)) / 100;
  output.textContent = translate('Costo') + ' ' + formatPrice.format(cost) + ' · ' + translate('Precio sugerido') + ' ' + formatPrice.format(price) + ' USD';
}
calculator.addEventListener('input', calculate);
calculate();

const refreshAdmin = server?.mount(panel, orders => {
  remoteOrders = orders;
  renderOrders();
});
function showPanel() {
  panel.hidden = location.hash !== '#panel-demo';
  if (!panel.hidden) {
    if (refreshAdmin) refreshAdmin();
    else renderOrders();
    panel.scrollIntoView();
  }
}
addEventListener('hashchange', showPanel);
showPanel();
document.addEventListener('store-language-change', () => {
  summary.querySelector('#download').textContent = translate('Descargar resumen');
  summary.querySelector('form[method=dialog] button').textContent = translate('Cerrar');
  calculate();
  if (!panel.hidden) renderOrders();
});
translatePage();
showPage();

