'use strict';
const [token,...flags] = location.hash.slice(1).split('&');
const cancelled = flags.includes('cancelled');
const language = document.getElementById('language');
const box = document.getElementById('order');
let saved;
try { saved = localStorage.getItem('forma3d-language'); } catch {}
language.value = new URLSearchParams(location.search).get('lang') === 'es' || saved === 'es' ? 'es' : 'en';
const t = (es,en) => language.value === 'es' ? es : en;
const cash = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents / 100);
const day = value => new Intl.DateTimeFormat(language.value === 'es' ? 'es-US' : 'en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'}).format(new Date(value + 'T12:00:00Z'));
let order = null, csrf = null, tries = 0, failed = false, counted = false;
function node(tag,text,className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
async function post(action,values) {
  csrf ??= (await (await fetch('/shop-api.php?a=session',{cache:'no-store'})).json()).csrf;
  const response = await fetch('/shop-api.php?a=' + action,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(values)});
  return {ok:response.ok,data:await response.json()};
}
function link(text,href,className = 'btn') { const a = node('a',text,className); a.href = href; return a; }
function line(label,value,className) { const row = node('div','',className); row.append(node('dt',label),node('dd',value)); return row; }
function draw() {
  document.documentElement.lang = language.value;
  document.title = t('Tu pedido','Your order') + ' · Dreams 3D Makers';
  const heading = node('h1'); heading.tabIndex = -1;
  if (!order) {
    heading.textContent = failed === 'missing' ? t('No encontramos este pedido','We could not find this order') : failed ? t('No hay conexión','No connection') : t('Cargando…','Loading…');
    box.replaceChildren(heading);
    if (failed) { const again = node('button',t('Volver a intentar','Try again'),'btn'); again.onclick = load; box.append(node('p',failed === 'missing' ? t('Abre el enlace completo que está en tu correo.','Open the full link in your email.') : t('Si ya pagaste, tu pedido está guardado.','If you already paid, your order is saved.')),again); }
    return;
  }
  const test = document.getElementById('test');
  test.hidden = !order.test; test.textContent = t('Tienda de prueba. No se cobra nada.','Test store. No real charges.');
  const parts = [heading];
  if (order.payment === 'paid') {
    heading.textContent = {new:t('Gracias por tu compra','Thank you for your purchase'),printing:t('Estamos imprimiendo tu pedido','We are printing your order'),ready:t('Tu pedido está listo','Your order is ready'),shipped:t('Tu pedido va en camino','Your order is on its way'),delivered:t('Pedido entregado','Order delivered'),cancelled:t('Pedido cancelado','Order cancelled')}[order.status];
    parts.push(node('p',t('Recibimos tu pago. Te enviamos la confirmación por correo.','We received your payment. A confirmation is on its way to your email.')));
    const names = order.delivery === 'pickup' ? [t('Pagado','Paid'),t('Imprimiendo','Printing'),t('Listo','Ready'),t('Entregado','Picked up')] : [t('Pagado','Paid'),t('Imprimiendo','Printing'),t('Enviado','Shipped'),t('Entregado','Delivered')];
    const reached = {new:0,printing:1,ready:order.delivery === 'pickup' ? 2 : 1,shipped:2,delivered:3}[order.status];
    if (reached !== undefined) { const steps = node('ol','','steps'); names.forEach((name,index) => { const step = node('li',name,index <= reached ? 'done' : ''); if (index === reached) step.setAttribute('aria-current','step'); steps.append(step); }); parts.push(steps); }
    if (order.status !== 'delivered' && order.status !== 'cancelled') parts.push(node('p',(order.delivery === 'pickup' ? t('Listo para recoger en Stoughton, entre el ','Ready for pickup in Stoughton, ') : t('Llega entre el ','Arrives ')) + day(order.etaFrom) + t(' y el ',' to ') + day(order.etaTo) + t(' (estimado).',' (estimate).')));
    if (order.tracking) { const p = node('p',order.carrier + ' ' + order.tracking + ' '); if (order.carrier === 'USPS') p.append(link(t('Rastrear envío','Track package'),'https://tools.usps.com/go/TrackConfirmAction?tLabels=' + encodeURIComponent(order.tracking),'')); parts.push(p); }
    try { const cart = JSON.parse(localStorage.getItem('dreams3d-cart-v1') || '{}'); if (cart.items?.length && !sessionStorage.getItem('paid-' + order.number)) localStorage.removeItem('dreams3d-cart-v1'); sessionStorage.setItem('paid-' + order.number,'1'); } catch {}
  } else if (order.payment === 'pending') {
    const waiting = !cancelled && tries < 10;
    heading.textContent = waiting ? t('Confirmando tu pago…','Confirming your payment…') : t('Tu pago no se completó','Your payment was not completed');
    parts.push(node('p',waiting ? t('Tarda unos segundos.','This takes a few seconds.') : t('No se cobró nada. Tu carrito sigue guardado y apartamos tus piezas por unos minutos.','You were not charged. Your cart is saved and we are holding your items for a few minutes.')));
    if (!waiting) { const actions = node('div','','actions'); if (order.payUrl) actions.append(link(t('Volver a pagar','Try payment again'),order.payUrl)); actions.append(link(t('Volver al carrito','Back to cart'),'/#carrito','btn outline')); parts.push(actions); }
  } else {
    heading.textContent = order.payment === 'refunded' ? t('Pedido reembolsado','Order refunded') : t('Este pedido venció sin pago','This order expired without payment');
    parts.push(node('p',order.payment === 'refunded' ? t('El banco puede tardar unos días en mostrar el reembolso.','Your bank may take a few days to show the refund.') : t('No se cobró nada. Puedes volver a comprar desde tu carrito.','You were not charged. You can buy again from your cart.')),link(t('Volver al carrito','Back to cart'),'/#carrito'));
  }
  const list = node('ul','','items');
  for (const item of order.items) { const li = node('li'), text = node('div',item.count + ' × ' + item.name); li.append(text,node('span',cash(item.count * item.unit))); list.append(li); }
  const totals = node('dl');
  if (order.discount) totals.append(line(t('Descuento ','Discount ') + order.coupon,'−' + cash(order.discount)));
  totals.append(line(order.delivery === 'pickup' ? t('Recogida','Pickup') : t('Envío','Shipping'),order.shipping ? cash(order.shipping) : t('Gratis','Free')));
  if (order.tax) totals.append(line(t('Impuesto','Sales tax'),cash(order.tax)));
  totals.append(line('Total',cash(order.total) + ' USD','total'));
  parts.push(list,totals,node('p',t('Pedido ','Order ') + order.number + t('. Guarda este enlace para ver tu pedido.','. Save this link to check your order.'),'muted'));
  if (order.address) parts.push(node('p',[order.address.line1,order.address.line2,order.address.city + ', ' + order.address.state + ' ' + order.address.zip].filter(Boolean).join(', '),'muted'));
  box.replaceChildren(...parts);
}
async function load() {
  failed = false;
  try {
    const answer = await post('order',{token});
    if (answer.ok) order = answer.data; else failed = answer.data.error === 'missing' ? 'missing' : 'offline';
  } catch { failed = 'offline'; csrf = null; }
  draw();
  if (cancelled && order?.payment === 'pending' && !counted && navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl) { counted = true; post('event',{event:'payment_back'}).catch(() => {}); }
  if (order?.payment === 'pending' && !cancelled && tries++ < 10) setTimeout(load,1500);
}
language.onchange = () => { try { localStorage.setItem('forma3d-language',language.value); } catch {} draw(); };
draw(); load();
