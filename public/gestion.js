'use strict';
const $ = id => document.getElementById(id);
const cash = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents / 100);
const words = {new:'Nuevo',printing:'En impresión',ready:'Listo',shipped:'Enviado',delivered:'Entregado',cancelled:'Cancelado',pending:'Sin pagar',paid:'Pagado',expired:'Vencido sin pago',refunded:'Reembolsado',active:'Publicado',draft:'Borrador',hidden:'Oculto'};
const errors = {credentials:'Correo o contraseña incorrectos.',auth:'Tu sesión terminó. Entra de nuevo.',rate:'Demasiados intentos. Espera unos minutos.',invalid:'Revisa los datos.',status:'Ese cambio de estado no es posible.',tracking:'Escribe el número de rastreo y elige la empresa.',stock:'No puede quedar menos de cero.'};
let csrf = null, tab = 'orders', filter = 'open';
function el(tag,text,props = {}) { const node = document.createElement(tag); if (text !== undefined && text !== '') node.textContent = text; Object.assign(node,props); return node; }
function add(parent,...children) { parent.append(...children); return parent; }
function say(text,bad = false) { $('message').textContent = text; $('message').className = bad ? 'bad' : ''; }
async function call(action,values = {}) {
  csrf ??= (await (await fetch('/shop-api.php?a=session',{cache:'no-store'})).json()).csrf;
  const response = await fetch('/shop-api.php?a=' + action,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(values)});
  const answer = await response.json();
  if (response.ok) return answer;
  if (answer.error === 'auth') gate(false);
  throw Object.assign(new Error(answer.error),{data:answer});
}
async function act(work,done) {
  try { await work(); await show(); say(done); }
  catch (error) { say(errors[error.message] || 'No se pudo guardar. Inténtalo de nuevo.',true); }
}
function button(text,run,outline = false) { return el('button',text,{type:'button',className:'btn' + (outline ? ' outline' : ''),onclick:run}); }
function field(label,input) { return add(el('label',label),input); }
function gate(open) { $('login').hidden = open; $('tabs').hidden = !open; $('logout').hidden = !open; if (!open) $('view').replaceChildren(); }
function table(heads,rows) { const t = el('table'), h = el('tr'); heads.forEach(text => h.append(el('th',text,{scope:'col'}))); add(t,add(el('thead'),h),add(el('tbody'),...rows.map(cells => add(el('tr'),...cells.map(cell => cell instanceof Node ? add(el('td'),cell) : el('td',String(cell ?? ''))))))); return add(el('div','',{className:'scroll',tabIndex:0}),t); }
const cents = value => Math.round(Number(value) * 100);

const views = {
  async orders() {
    const {orders} = await call('admin-orders',{filter});
    const select = el('select'); for (const [value,text] of [['open','Por hacer'],['review','Por revisar'],['done','Terminados'],['unpaid','Sin pagar'],['all','Todos']]) select.add(new Option(text,value));
    select.value = filter; select.onchange = () => { filter = select.value; show(); };
    const out = [add(el('div','',{className:'row'}),field('Mostrar',select)),el('p',orders.length + (orders.length === 1 ? ' pedido' : ' pedidos'),{className:'muted'})];
    const inventory = await call('admin-inventory'); const colorName = Object.fromEntries(inventory.colors.map(c => [c.id,c.es]));
    for (const order of orders) {
      const card = el('article','',{className:'card'}); card.dataset.order = order.number;
      add(card,add(el('div','',{className:'head'}),el('h2',order.number + ' · ' + order.name),add(el('div'),el('span',words[order.payment],{className:'pill'}),document.createTextNode(' '),el('span',words[order.status],{className:'pill'}))));
      if (order.review) add(card,el('p','Revisar: ' + order.review,{className:'warn'}),button('Ya lo revisé',() => act(() => call('admin-reviewed',{id:order.id}),'Marcado como revisado.'),true));
      const list = el('ul'); for (const item of order.items) list.append(el('li',item.count + ' × ' + item.name + (Object.keys(item.opts).length ? ': ' + Object.values(item.opts).map(v => colorName[v] || '“' + v + '”').join(', ') : '')));
      const a = order.address;
      add(card,list,el('p','Total ' + cash(order.total) + ' (envío ' + cash(order.shipping) + ', impuesto ' + cash(order.tax) + (order.discount ? ', cupón ' + order.coupon + ' −' + cash(order.discount) : '') + ')'),
        el('p',(a ? 'Enviar a: ' + [a.line1,a.line2,a.city,a.state,a.zip].filter(Boolean).join(', ') : 'Recoge en Stoughton') + ' · Fecha estimada: ' + order.etaFrom + ' a ' + order.etaTo),el('p',[order.email,order.phone].filter(Boolean).join(' · ')));
      if (order.notes) add(card,el('p','Notas: ' + order.notes));
      if (order.tracking) add(card,el('p','Rastreo: ' + order.carrier + ' ' + order.tracking));
      const actions = el('div','',{className:'row'});
      for (const next of order.next) {
        if (next === 'shipped') {
          if (order.delivery !== 'shipping') continue;
          const carrier = el('select'); ['USPS','UPS','FedEx'].forEach(name => carrier.add(new Option(name,name)));
          const tracking = el('input','',{maxLength:40});
          actions.append(field('Empresa',carrier),field('Número de rastreo',tracking),button('Marcar enviado',() => act(() => call('admin-move',{id:order.id,status:next,carrier:carrier.value,tracking:tracking.value}),'Pedido enviado. Avisamos al cliente por correo.')));
        } else if (!(next === 'delivered' && order.delivery === 'shipping' && order.status !== 'shipped')) actions.append(button(words[next],() => act(() => call('admin-move',{id:order.id,status:next}),order.number + ': ' + words[next].toLowerCase() + '.'),true));
      }
      const history = add(el('details'),el('summary','Historial y correos'),add(el('ul'),...order.log.map(entry => el('li',entry.at + ' UTC · ' + entry.who + ' · ' + entry.what)),...order.emails.map(mail => el('li','Correo ' + mail.kind + ': ' + (mail.sent_at ? 'enviado ' + mail.sent_at + ' UTC' : 'pendiente, ' + mail.attempts + ' intentos')))));
      add(card,actions,history); out.push(card);
    }
    return out;
  },
  async inventory() {
    const data = await call('admin-inventory');
    const materials = table(['Material','Quedan','Sumar o restar',''],data.materials.map(m => { const input = el('input','',{type:'number',step:1}); input.setAttribute('aria-label','Cambio de ' + m.name); return [m.name + (m.stock <= m.low_at ? ' (quedan pocos)' : ''),m.stock,input,button('Guardar',() => act(() => call('admin-material',{sku:m.sku,change:Number(input.value)}),'Inventario actualizado.'),true)]; }));
    const colors = add(el('div','',{className:'row'}),...data.colors.map(c => { const box = el('input','',{type:'checkbox',checked:Boolean(c.available)}); box.onchange = () => act(() => call('admin-color',{id:c.id,available:box.checked}),c.es + (box.checked ? ' disponible.' : ' agotado.')); return add(el('label','',{className:'check'}),box,document.createTextNode(c.es)); }));
    return [add(el('section','',{className:'card'}),el('h2','Materiales'),materials),add(el('section','',{className:'card'}),el('h2','Filamentos disponibles'),colors)];
  },
  async products() {
    const data = await call('admin-inventory');
    return data.products.map(p => {
      const status = el('select'); ['active','draft','hidden'].forEach(value => status.add(new Option(words[value],value))); status.value = p.status;
      const number = (value,step = 1) => el('input','',{type:'number',step,min:0,value:value ?? ''});
      const price = number((p.price / 100).toFixed(2),.01), stock = number(p.stock), days = number(p.days), grams = number(p.grams);
      const confirmed = el('input','',{type:'checkbox'});
      const card = add(el('article','',{className:'card'}),add(el('div','',{className:'head'}),el('h2',p.name),el('span',words[p.status],{className:'pill'})));
      if (p.reason) add(card,el('p',p.reason,{className:'muted'}));
      const extra = p.status === 'hidden' ? [add(el('label','',{className:'check'}),confirmed,document.createTextNode('Tengo la licencia o el permiso'))] : [];
      return add(card,add(el('div','',{className:'row'}),field('Estado',status),field('Precio USD',price),field('Existencias (vacío = por encargo)',stock),field('Días de producción',days),field('Peso (g)',grams),...extra,
        button('Guardar',async () => { try { await call('admin-product',{slug:p.slug,status:status.value,price:cents(price.value),stock:stock.value === '' ? null : Number(stock.value),days:Number(days.value),grams:Number(grams.value),confirm:confirmed.checked}); await show(); say(p.name + ' guardado.'); } catch (error) { say(error.message === 'confirm' ? 'Marca la casilla de licencia para publicarlo.' : errors[error.message] || 'No se pudo guardar.',true); } })));
    });
  },
  async coupons() {
    const {coupons} = await call('admin-coupons');
    const code = el('input','',{maxLength:24}), kind = el('select'), value = el('input','',{type:'number',step:.01,min:0}), min = el('input','',{type:'number',step:.01,min:0,value:0}), max = el('input','',{type:'number',min:1}), ends = el('input','',{type:'date'}), active = el('input','',{type:'checkbox',checked:true});
    kind.add(new Option('Porcentaje','percent')); kind.add(new Option('Dólares','fixed'));
    const form = add(el('section','',{className:'card'}),el('h2','Crear o cambiar un cupón'),add(el('div','',{className:'row'}),field('Código',code),field('Tipo',kind),field('Valor',value),field('Compra mínima USD',min),field('Usos máximos',max),field('Vence',ends),add(el('label','',{className:'check'}),active,document.createTextNode('Activo')),
      button('Guardar',() => act(() => call('admin-coupon',{code:code.value,kind:kind.value,value:kind.value === 'fixed' ? cents(value.value) : Number(value.value),min:cents(min.value),max:max.value ? Number(max.value) : null,ends:ends.value,active:active.checked}),'Cupón guardado.'))));
    return [form,table(['Código','Descuento','Mínimo','Usos','Vence','Activo'],coupons.map(c => [c.code,c.kind === 'percent' ? c.value + ' %' : cash(c.value),cash(c.min_cents),c.used + (c.max_uses ? ' de ' + c.max_uses : ''),c.ends_at || 'Sin fecha',c.active ? 'Sí' : 'No']))];
  },
  async settings() {
    const s = await call('admin-settings'), ship = s.shipping, tax = s.tax;
    const check = (text,value) => { const input = el('input','',{type:'checkbox',checked:value}); return [input,add(el('label','',{className:'check'}),input,document.createTextNode(text))]; };
    const [on,onLabel] = check('Ofrecer envío',ship.enabled); const mode = el('select'); mode.add(new Option('Según peso y tamaño','tiers')); mode.add(new Option('Tarifa fija','flat')); mode.value = ship.mode;
    const money = value => el('input','',{type:'number',step:.01,min:0,value:value === null ? '' : (value / 100).toFixed(2)});
    const flat = money(ship.flat_cents), free = money(ship.free_over_cents);
    const tiers = ship.tiers.map(t => ({g:el('input','',{type:'number',value:t.max_g}),v:el('input','',{type:'number',value:t.max_cm3}),c:money(t.cents)}));
    tiers.forEach((t,i) => { t.g.setAttribute('aria-label','Gramos, fila ' + (i + 1)); t.v.setAttribute('aria-label','Centímetros cúbicos, fila ' + (i + 1)); t.c.setAttribute('aria-label','Precio, fila ' + (i + 1)); });
    const [taxOn,taxLabel] = check('Cobrar impuesto',tax.enabled), [taxShip,taxShipLabel] = check('También sobre el envío',tax.tax_shipping);
    const rates = el('input','',{value:Object.entries(tax.rates).map(([k,v]) => k + '=' + v / 100).join(', ')});
    return [el('p','Modo: ' + (s.mode === 'live' ? 'pagos reales' : 'prueba') + '. Tarifas aprobadas para pagos reales: ' + (s.approved.shipping ? 'sí' : 'no') + '. Impuestos confirmados por el contador: ' + (s.approved.tax ? 'sí' : 'no') + '.',{className:'warn'}),
      add(el('section','',{className:'card'}),el('h2','Envío'),onLabel,add(el('div','',{className:'row'}),field('Cobrar',mode),field('Tarifa fija USD',flat),field('Gratis desde USD (vacío = nunca)',free)),table(['Hasta gramos','Hasta cm³','Precio USD'],tiers.map(t => [t.g,t.v,t.c])),
        add(el('div','',{className:'row'}),button('Guardar envío',() => act(() => call('admin-save',{shipping:{enabled:on.checked,mode:mode.value,flat_cents:cents(flat.value),free_over_cents:free.value === '' ? null : cents(free.value),tiers:tiers.map(t => ({max_g:Number(t.g.value),max_cm3:Number(t.v.value),cents:cents(t.c.value)}))}}),'Envío guardado.')))),
      add(el('section','',{className:'card'}),el('h2','Impuesto'),taxLabel,taxShipLabel,field('Tasas por estado, en % (ejemplo: WI=5.5)',rates),add(el('div','',{className:'row'}),button('Guardar impuesto',() => act(() => call('admin-save',{tax:{enabled:taxOn.checked,tax_shipping:taxShip.checked,rates:Object.fromEntries(rates.value.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [k,v] = x.split('='); return [k.trim().toUpperCase(),Math.round(Number(v) * 100)]; }))}}),'Impuesto guardado.'))))];
  },
  async analytics() {
    const d = await call('admin-analytics',{days:30}); const n = Object.fromEntries(d.events.map(e => [e.event,Number(e.n)]));
    const steps = [['Vieron un producto','product'],['Añadieron al carrito','cart_add'],['Abrieron el carrito para pagar','checkout'],['Crearon el pedido','order_created'],['Pagaron','purchase']];
    return [add(el('section','',{className:'card'}),el('h2','Últimos 30 días'),el('p',d.sales.orders + ' ventas · ' + cash(Number(d.sales.revenue)) + ' · descuentos ' + cash(Number(d.sales.discounts)))),
      add(el('section','',{className:'card'}),el('h2','Pasos hasta la compra'),table(['Paso','Veces'],steps.map(([text,key]) => [text,n[key] || 0])),el('p','Volvieron sin pagar: ' + (n.payment_back || 0) + ' · Cupones rechazados: ' + (n.coupon_error || 0),{className:'muted'}),el('p','Son conteos por día, sin datos personales. No se cuenta a quien pide no ser rastreado.',{className:'muted'})),
      add(el('section','',{className:'card'}),el('h2','Más vendidos'),table(['Producto','Piezas','Ventas'],d.sold.map(s => [s.slug,s.units,cash(Number(s.cents))]))),
      add(el('section','',{className:'card'}),el('h2','Más vistos'),table(['Producto','Vistas','Al carrito'],d.products.map(p => [p.slug,p.views,p.adds]))),
      add(el('section','',{className:'card'}),el('h2','Pagos rechazados'),table(['Motivo del banco','Veces'],d.declines.map(x => [x.detail || 'Sin detalle',x.n])))];
  },
};
let turn = 0;
async function show() {
  const mine = ++turn;
  for (const b of $('tabs').children) b.setAttribute('aria-current',String(b.dataset.tab === tab));
  try { const nodes = await views[tab](); if (mine === turn) $('view').replaceChildren(...nodes); }
  catch (error) { say(errors[error.message] || 'No hay conexión. Inténtalo de nuevo.',true); }
}
for (const [key,text] of [['orders','Pedidos'],['products','Productos'],['inventory','Inventario'],['coupons','Cupones'],['settings','Envío e impuesto'],['analytics','Ventas']]) { const b = button(text,() => { tab = key; say(''); show(); },true); b.dataset.tab = key; $('tabs').append(b); }
$('login').onsubmit = async event => {
  event.preventDefault(); say('');
  try { csrf = (await call('login',Object.fromEntries(new FormData(event.target)))).csrf; event.target.reset(); gate(true); show(); }
  catch (error) { say(errors[error.message] || 'No hay conexión. Inténtalo de nuevo.',true); }
};
$('logout').onclick = async () => { try { await call('logout'); } catch {} csrf = null; gate(false); };
(async () => { try { const s = await (await fetch('/shop-api.php?a=session',{cache:'no-store'})).json(); csrf = s.csrf; gate(s.admin); if (s.admin) show(); } catch { say('No hay conexión. Vuelve a cargar la página.',true); } })();
