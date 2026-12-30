'use strict';

// Online purchase: options for each product, cart, delivery and payment. shop-api.php checks everything again.
// When shop-api.php is missing or closed, the store keeps working with order requests.
const tienda = (() => {
  const svgSpace = 'http://www.w3.org/2000/svg';
  let data = null;
  let csrf;
  let products = new Map();
  let colors = new Map();
  const text = (es,en) => localized(es,en);
  const lang = () => languagePicker.value === 'es' ? 'es' : 'en';
  const cash = cents => money.format(cents / 100);
  const messages = {
    options:['Revisa las opciones de este producto.','Check the options for this product.'],
    color:['Ese color no está disponible ahora. Elige otro.','That color is not available now. Choose another one.'],
    color_pair:['Esos dos colores no se distinguen bien al imprimir. Elige otra combinación.','Those two colors do not stand out when printed. Choose another combination.'],
    coupon:['Este cupón no existe o no está activo.','This coupon does not exist or is not active.'],
    coupon_expired:['Este cupón ya venció.','This coupon has expired.'],
    coupon_used:['Este cupón ya alcanzó su límite de usos.','This coupon has reached its limit.'],
    coupon_min:['Tu compra no llega al mínimo de este cupón: ','Your order is below the minimum for this coupon: '],
    stock:['No quedan suficientes unidades. Baja la cantidad.','There are not enough units left. Lower the quantity.'],
    price_changed:['El total cambió. Revísalo y vuelve a pagar.','The total changed. Review it and pay again.'],
    cart_changed:['Un producto ya no está disponible. Quítalo para seguir.','A product is no longer available. Remove it to continue.'],
    shipping_quote:['Este pedido es grande para la tarifa normal. Elige recogida o pídenos una cotización.','This order is too large for the standard rate. Choose pickup or ask us for a quote.'],
    shipping_closed:['El envío no está disponible ahora. Elige recogida.','Shipping is not available now. Choose pickup.'],
    payment_unavailable:['No pudimos abrir el pago. No se cobró nada. Vuelve a intentarlo.','We could not open the payment page. You were not charged. Try again.'],
    restart:['No pudimos abrir el pago. No se cobró nada. Vuelve a intentarlo.','We could not open the payment page. You were not charged. Try again.'],
    already_paid:['Este pedido ya está pagado.','This order is already paid.'],
    minimum:['El total mínimo para pagar en línea es de $0.50.','The minimum online payment is $0.50.'],
    duplicate:['Este pedido cambió en otra ventana. Vuelve a intentarlo.','This order changed in another window. Try again.'],
    rate:['Demasiados intentos. Espera unos minutos.','Too many attempts. Wait a few minutes.'],
    invalid:['Revisa los campos marcados.','Check the highlighted fields.'],
    closed:['El pago en línea no está disponible ahora.','Online payment is not available now.'],
    offline:['No hay conexión. Tu carrito sigue guardado. Vuelve a intentarlo.','You are offline. Your cart is saved. Try again.'],
  };
  const explain = error => {
    const message = messages[error.message] || messages.offline;
    return text(...message) + (error.message === 'coupon_min' ? cash(error.data.min) + '.' : '');
  };

  async function call(action,values) {
    for (let attempt = 0; ; attempt++) {
      let response, answer;
      try {
        if (!csrf) csrf = (await (await fetch('/shop-api.php?a=session',{cache:'no-store'})).json()).csrf;
        response = await fetch('/shop-api.php?a=' + action,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(values)});
        answer = await response.json();
      } catch { throw Object.assign(new Error('offline'),{data:{}}); }
      if (response.ok) return answer;
      if (answer.error === 'session' && !attempt) { csrf = null; continue; }
      throw Object.assign(new Error(answer.error),{data:answer});
    }
  }
  function track(event,detail = '') {
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    ready.then(() => { if (data) call('event',{event,detail}).catch(() => {}); });
  }

  // ---- Catalog ----
  let loaded;
  const ready = new Promise(done => { loaded = done; });
  async function load() {
    try {
      const response = await fetch('/shop-api.php?a=catalog',{cache:'no-store'});
      const answer = await response.json();
      if (response.ok && answer.open) {
        data = answer;
        products = new Map(answer.products.map(product => [product.slug,product]));
        colors = new Map(answer.colors.map(color => [color.id,color]));
      }
    } catch {}
    loaded();
  }
  function merge(published) {
    if (!data) return published;
    const seen = new Set();
    const items = published.filter(product => !data.hidden.includes(product.slug)).map(product => {
      const own = products.get(product.slug);
      if (!own) return product;
      seen.add(product.slug);
      const copy = key => ({...product[key],description:product[key].description || own[key].description});
      return {...product,es:copy('es'),en:copy('en'),price:own.price,bulkMinimum:0,mode:own.mode,available:own.available,days:own.days,spec:own.spec,sheet:own.sheet,also:own.also,estimated:own.estimated,draft:own.draft};
    });
    for (const own of products.values()) if (!seen.has(own.slug)) items.push({bulkPrice:0,bulkMinimum:0,stock:0,visible:true,...own});
    drawNotices();
    return items;
  }
  // Texts of the home page that change when customers can pay online.
  const steps = [
    ['Paga en línea','Pay online','Las piezas con precio fijo se pagan con tarjeta. Los proyectos con foto reciben primero una cotización.','Pieces with a fixed price are paid by card. Projects from a photo get a quote first.'],
    ['Imprimimos tu pieza','We print your piece','Cada producto muestra sus días de producción. Imprimimos en 3D en Stoughton, Wisconsin.','Each product shows its production time. We 3D print in Stoughton, Wisconsin.'],
    ['Recógela o recíbela','Pick it up or get it shipped','Recogida gratis en Stoughton, o envío con el precio en tu carrito. 30 días de garantía.','Free pickup in Stoughton, or shipping with the price in your cart. 30-day warranty.'],
  ];
  function drawNotices() {
    if (!data) return;
    if (data.test) {
      let banner = document.getElementById('test-banner');
      if (!banner) { banner = catalogElement('p','','test-banner'); banner.id = 'test-banner'; document.querySelector('header').before(banner); }
      banner.textContent = text('Tienda de prueba. No se cobra nada.','Test store. No real charges.');
    }
    const list = document.querySelectorAll('.how li');
    steps.forEach(([es,en,bodyEs,bodyEn],index) => { const item = list[index + 1]; if (item) { item.querySelector('h3').textContent = text(es,en); item.querySelector('p').textContent = text(bodyEs,bodyEn); } });
  }
  document.addEventListener('store-language-change',drawNotices);
  const inCategory = (product,slug) => product.category === slug || Boolean(product.also?.includes(slug));

  // ---- Colors ----
  const light = hex => [.2126,.7152,.0722].reduce((sum,weight,index) => {
    const c = parseInt(hex.slice(1 + index * 2,3 + index * 2),16) / 255;
    return sum + weight * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  },.05);
  function pairWorks(under,over) {
    const a = colors.get(under), b = colors.get(over);
    if (!a || !b) return true;
    const x = light(a.hex), y = light(b.hex);
    return !data.colorRules.base_only.includes(over) && Math.max(x,y) / Math.min(x,y) >= data.colorRules.min_contrast;
  }
  const allowed = (product,field) => [...colors.values()].filter(color => !field.except?.includes(color.id));
  // Hides the combinations that cannot be printed well and moves to one that can.
  function fixPairs(product,opts) {
    for (const [under,over] of product.spec.pairs) {
      if (pairWorks(opts[under],opts[over])) continue;
      const field = product.spec.fields.find(entry => entry.id === over);
      opts[over] = allowed(product,field).map(color => color.id).filter(id => pairWorks(opts[under],id))
        .sort((a,b) => Math.abs(light(colors.get(opts[under]).hex) - light(colors.get(b).hex)) - Math.abs(light(colors.get(opts[under]).hex) - light(colors.get(a).hex)))[0];
    }
    return opts;
  }
  const defaults = {left:'red',right:'pink',base:'black',detail:'white'};
  const valentine = {'huella-con-nombre':{base:'pink',detail:'black'},'clicker-corazon':{base:'white',detail:'red'},'llavero-wisconsin':{base:'red',detail:'white'}};
  function startOptions(product) {
    const opts = {};
    for (const field of product.spec.fields) {
      if (field.type === 'color') { const wish = {...defaults,...valentine[product.slug]}[field.id]; opts[field.id] = colors.has(wish) ? wish : colors.keys().next().value; }
      if (field.type === 'choice') opts[field.id] = field.options[0][0];
    }
    return fixPairs(product,opts);
  }
  function describe(item) {
    const product = products.get(item.slug);
    return (product?.spec.fields || []).filter(field => item.opts[field.id]).map(field => {
      const value = item.opts[field.id];
      const shown = field.type === 'color' ? colors.get(value)?.[lang()] || value : field.type === 'choice' ? field.options.find(option => option[0] === value)?.[lang() === 'es' ? 1 : 2] : '“' + value + '”';
      return field[lang()].replace(/ \((opcional|optional)\)/,'') + ': ' + shown;
    }).join(' · ');
  }

  // ---- Drawings for products without a photo yet ----
  let gradients = 0;
  function art(product,opts) {
    const own = products.get(product.slug);
    if (!own?.art) return null;
    opts ||= startOptions(own);
    const make = (tag,attributes,content) => {
      const node = document.createElementNS(svgSpace,tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      if (content) node.textContent = content;
      return node;
    };
    const svg = make('svg',{viewBox:'0 0 240 240',class:'product-art',role:'img','aria-label':product[lang()].name + ': ' + text('ilustración del diseño','design illustration')});
    const id = 'rainbow-' + ++gradients;
    const gradient = make('linearGradient',{id});
    ['#e4352b','#f39a1d','#f4dc2a','#3fae49','#2f7fd6','#7a3fb5'].forEach((color,index) => gradient.append(make('stop',{offset:index / 5,'stop-color':color})));
    svg.append(gradient);
    const paint = name => opts[name] === 'rainbow' ? 'url(#' + id + ')' : colors.get(opts[name])?.hex || '#999';
    const ink = name => light(colors.get(opts[name])?.hex || '#999999') > .3 ? '#0008' : '#fffa';
    const ring = (x,y) => svg.append(make('circle',{cx:x,cy:y,r:15,fill:'none',stroke:'#c9ccc6','stroke-width':4}));
    const heart = 'M0,-14C-9,-34 -40,-28 -36,-2C-33,16 -14,26 0,40C14,26 33,16 36,-2C40,-28 9,-34 0,-14Z';
    const word = (value,x,y,size,color,width) => { const node = make('text',{x,y,'text-anchor':'middle','font-size':size,class:'art-text',fill:color},value); if (value.length * size * .6 > width) { node.setAttribute('textLength',width); node.setAttribute('lengthAdjust','spacingAndGlyphs'); } svg.append(node); };
    if (own.art === 'heart2') {
      ring(62,42); ring(178,42);
      const tab = 'L120,108C100,98 100,138 120,128L120,206';
      svg.append(make('path',{d:'M120,82' + tab + 'C92,178 34,156 28,104C22,50 98,36 120,82Z',fill:paint('left'),stroke:'#0005','stroke-width':1.5}),
        make('path',{d:'M124,82L124,108C104,98 104,138 124,128L124,206C152,178 210,156 216,104C222,50 146,36 124,82Z',fill:paint('right'),stroke:'#0005','stroke-width':1.5}));
      if (opts.initialsLeft) word(opts.initialsLeft,66,122,34,ink('left'),50);
      if (opts.initialsRight) word(opts.initialsRight,174,122,34,ink('right'),50);
    } else if (own.art === 'paw') {
      ring(120,18);
      const g = make('g',{fill:paint('base'),stroke:'#0004','stroke-width':1.5});
      for (const [x,y,r] of [[52,98,-24],[94,60,-8],[146,60,8],[188,98,24]]) g.append(make('ellipse',{cx:x,cy:y,rx:20,ry:27,transform:'rotate(' + r + ' ' + x + ' ' + y + ')'}));
      g.append(make('path',{d:'M120,98C168,98 206,150 198,186C190,222 148,206 120,206C92,206 50,222 42,186C34,150 72,98 120,98Z'}));
      svg.append(g); word(opts.name || own.sample,120,174,40,paint('detail'),118);
    } else if (own.art === 'clicker') {
      ring(120,20);
      svg.append(make('rect',{x:40,y:36,width:160,height:160,rx:34,fill:paint('base'),stroke:'#0004','stroke-width':1.5}),make('rect',{x:58,y:54,width:124,height:124,rx:22,fill:'#0002'}),
        make('path',{d:heart,transform:'translate(120 110) scale(1.35)',fill:paint('detail'),stroke:'#0004'}));
    } else {
      ring(46,20);
      svg.append(make('path',{d:'M30,22L39,20 63,13 74,10 76,21 86,26 95,36 126,44 156,53 165,63 163,77 171,88 159,111 167,105 179,97 189,80 182,98 174,115 168,144 162,174 165,197 80,196 67,186 64,172 62,151 42,124 15,102 17,88 13,67 30,46Z',fill:paint('base'),stroke:paint('base'),'stroke-width':8,'stroke-linejoin':'round',transform:'translate(18 26)'}),
        make('path',{d:heart,transform:'translate(140 205) scale(.5)',fill:paint('detail')}));
    }
    return svg;
  }
  function artFrame(node) {
    const frame = catalogElement('figure','','product-main-photo art-frame');
    frame.append(node,catalogElement('figcaption',text('Ilustración del diseño. La foto real está pendiente.','Design illustration. The real photo is pending.')));
    return frame;
  }

  // ---- Product page ----
  const drafts = new Map();
  const day = value => new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}).format(new Date(value + 'T12:00:00Z'));
  function optionField(product,field,opts,changed) {
    if (field.type === 'text') {
      const label = catalogElement('label',field[lang()]);
      const input = catalogElement('input');
      Object.assign(input,{name:field.id,maxLength:field.max,required:field.required,value:opts[field.id] || '',autocomplete:'off'});
      input.oninput = () => { opts[field.id] = input.value.trim(); changed(); };
      label.append(input,catalogElement('span',text('Hasta ','Up to ') + field.max + text(' letras',' characters'),'hint'));
      return label;
    }
    const group = catalogElement('fieldset','','swatches');
    const legend = catalogElement('legend',field[lang()] + ': ');
    const name = catalogElement('strong');
    legend.append(name);
    const list = catalogElement('div');
    group.append(legend,list);
    for (const color of allowed(product,field)) {
      const label = catalogElement('label','','swatch');
      const input = catalogElement('input');
      Object.assign(input,{type:'radio',name:field.id,value:color.id});
      input.setAttribute('aria-label',color[lang()]);
      input.onchange = () => { opts[field.id] = color.id; fixPairs(product,opts); changed(); };
      const dot = catalogElement('span');
      dot.dataset.color = color.id;
      dot.style.setProperty('--dot',color.hex);
      label.title = color[lang()];
      label.append(input,dot);
      list.append(label);
    }
    group.refresh = () => {
      name.textContent = colors.get(opts[field.id])?.[lang()] || '';
      const pair = product.spec.pairs.find(entry => entry[1] === field.id);
      for (const input of list.querySelectorAll('input')) {
        input.checked = input.value === opts[field.id];
        input.disabled = Boolean(pair && !pairWorks(opts[pair[0]],input.value));
      }
    };
    return group;
  }
  function purchase(product,price,media) {
    const own = products.get(product.slug);
    if (!drafts.has(product.slug)) drafts.set(product.slug,{count:1,opts:startOptions(own)});
    const draft = drafts.get(product.slug);
    const form = catalogElement('form','','purchase');
    const max = Math.min(200,product.available ?? 200);
    const changed = () => {
      for (const field of fields) field.refresh?.();
      price.textContent = cash(product.price * draft.count) + ' USD';
      const drawing = art(product,draft.opts);
      if (drawing) media.querySelector('.product-art')?.replaceWith(drawing);
    };
    const fields = own.spec.fields.map(field => optionField(own,field,draft.opts,changed));
    form.append(...fields);
    if (own.spec.pairs.length) form.append(catalogElement('p',text('Los colores tachados no se distinguen bien con el otro color elegido.','Crossed-out colors do not stand out against the other color you chose.'),'hint'));
    const submit = catalogElement('button',max < 1 ? text('Agotado','Out of stock') : text('Añadir al carrito','Add to cart'),'btn');
    submit.type = 'submit';
    submit.disabled = max < 1;
    const label = text('Cantidad','Quantity');
    form.append(catalogElement('span',label,'field-label'),quantityInput(Math.min(draft.count,Math.max(1,max)),Math.max(1,max),label,count => { draft.count = count; changed(); }),submit);
    form.addEventListener('submit',event => {
      event.preventDefault();
      addToCart({slug:product.slug,count:draft.count,opts:Object.fromEntries(Object.entries(draft.opts).filter(entry => entry[1]))});
    });
    changed();
    return form;
  }
  function sheet(product) {
    const own = products.get(product.slug);
    const box = catalogElement('dl','','product-sheet');
    if (!own) return box;
    const add = (label,value) => { if (value) box.append(row(label,value)); };
    const pending = data.preview ? text('Pendiente de medir','Measurement pending') : '';
    add(text('Medidas','Size'),own.sheet.size ? own.sheet.size[lang()] : pending);
    add(text('Material','Material'),text('Plástico impreso en 3D','3D printed plastic') + (own.spec.fields.some(field => field.type === 'color') ? text('. ','. ') + colors.size + text(' colores disponibles',' colors available') : ''));
    if (own.mode === 'cart') {
      add(text('Producción','Production'),text('Unos ','About ') + own.days + text(' días hábiles',' business days'));
      add(text('Entrega','Delivery'),text('Recogida gratis en Stoughton, WI','Free pickup in Stoughton, WI') + (data.shipping.enabled ? text('. Envío dentro de EE. UU.: el precio sale en el carrito','. US shipping: price shown in the cart') : ''));
    }
    add(text('Cuidado','Care'),own.sheet.care[lang()]);
    if (inCategory(own,data.season.slug)) add(text('Para el 14 de febrero','For February 14'),text('Pide antes del ','Order by ') + day(data.season.ship_by) + text(' con envío, o del ',' for shipping, or ') + day(data.season.pickup_by) + text(' para recoger',' for pickup'));
    return box;
  }

  // ---- 3D preview ----
  function previewColors(product,base,letters) {
    if (!data || product.mode !== 'cart' || !product.spec?.pairs.length) return;
    const own = products.get(product.slug);
    const fill = (select,list,wish) => {
      const kept = select.selectedOptions[0]?.dataset.color || wish;
      select.replaceChildren(...list.map(color => { const option = new Option(color[lang()],color.hex); option.dataset.color = color.id; option.dataset.source = color.es; return option; }));
      [...select.options].forEach(option => { option.selected = option.dataset.color === kept; });
    };
    fill(base,[...colors.values()],'light-green');
    const drawLetters = () => {
      const under = base.selectedOptions[0].dataset.color;
      fill(letters,[...colors.values()].filter(color => pairWorks(under,color.id)),'black');
      render();
    };
    drawLetters();
    base.onchange = drawLetters;
  }
  function addFromPreview(form,slug,count) {
    addToCart({slug,count,opts:{name:document.getElementById('design-text').value.trim().replace(/\s+/g,' '),
      base:document.getElementById('base').selectedOptions[0].dataset.color,detail:document.getElementById('letters').selectedOptions[0].dataset.color}});
  }

  // ---- Cart and payment ----
  const person = {delivery:'pickup',coupon:''};
  const states = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  let quote = null, quoteError = null, couponNote = '', notice = '', paying = false, quoteTurn = 0, summary = null, attempt = null;
  const items = () => cart.map(({slug,count,opts}) => ({slug,count,opts:opts || {}}));
  async function refreshQuote() {
    const turn = ++quoteTurn;
    if (!cart.length) return;
    summary?.setAttribute('aria-busy','true');
    const ask = coupon => call('price',{items:items(),coupon,delivery:person.delivery,state:person.delivery === 'shipping' ? person.state || '' : ''});
    let next = null, failure = null;
    try { next = await ask(person.coupon); }
    catch (error) {
      failure = error;
      if (error.message.startsWith('coupon')) {
        couponNote = explain(error);
        person.coupon = '';
        track('coupon_error');
        try { next = await ask(''); failure = null; } catch (second) { failure = second; }
      }
    }
    if (turn !== quoteTurn) return;
    quote = next; quoteError = failure;
    drawSummary();
  }
  function drawSummary() {
    if (!summary) return;
    summary.setAttribute('aria-busy','false');
    const totals = catalogElement('dl','','cart-totals');
    if (quote) {
      totals.append(row('Subtotal',cash(quote.subtotal)));
      if (quote.discount) totals.append(row(text('Descuento ','Discount ') + person.coupon,'−' + cash(quote.discount),'is-saving'));
      const shipping = person.delivery === 'pickup';
      totals.append(row(shipping ? text('Recogida','Pickup') : text('Envío','Shipping'),quote.shipping ? cash(quote.shipping) : text('Gratis','Free')));
      if (quote.tax) totals.append(row(text('Impuesto','Sales tax'),cash(quote.tax)));
      totals.append(row(person.delivery === 'pickup' ? text('Listo entre','Ready') : text('Llega entre','Arrives'),day(quote.etaFrom) + ' – ' + day(quote.etaTo) + text(' (estimado)',' (estimate)')),
        row('Total',cash(quote.total) + ' USD','is-total'));
    }
    summary.querySelector('.cart-totals').replaceWith(totals);
    const late = summary.querySelector('.season-note');
    const season = data.season;
    late.textContent = quote && quote.etaTo > season.day && new Date().toISOString().slice(0,10) <= season.day && cart.some(item => inCategory(products.get(item.slug) || {},season.slug))
      ? text('Con esta entrega, tu pedido puede llegar después del 14 de febrero.','With this delivery, your order may arrive after February 14.') : '';
    summary.querySelector('.coupon-note').textContent = couponNote;
    summary.querySelector('.cart-notice').textContent = quoteError ? explain(quoteError) : notice;
    const pay = summary.querySelector('button[type=submit]');
    pay.disabled = paying || Boolean(quoteError);
    pay.textContent = paying ? text('Abriendo el pago…','Opening payment…') : quote ? text('Pagar ','Pay ') + cash(quote.total) : text('Pagar','Pay');
  }
  function drawLines(list) {
    list.replaceChildren(...cart.map((item,index) => {
      const product = findProduct(item.slug);
      const line = catalogElement('li');
      const cover = chooseCover(product,product.customizable);
      const drawing = !cover && art(product,item.opts);
      if (cover) line.append(imageNode(cover,'',160));
      else if (drawing) { drawing.setAttribute('aria-hidden','true'); line.append(drawing); }
      else line.append(catalogElement('span'));
      const body = catalogElement('div','','cart-line-text');
      const name = catalogElement('a',product[lang()].name);
      name.href = productAddress(product.slug);
      body.append(name);
      if (item.opts && describe(item)) body.append(catalogElement('p',describe(item),'hint'));
      const max = Math.max(1,Math.min(200,product.available ?? 200));
      const total = catalogElement('strong',cash(product.price * item.count));
      body.append(quantityInput(item.count,max,text('Cantidad de ','Quantity of ') + product[lang()].name,count => { item.count = count; saveCart(); total.textContent = cash(product.price * count); refreshQuote(); }));
      const side = catalogElement('div','','cart-line-side');
      const remove = catalogButton(text('Quitar','Remove'),() => { cart.splice(index,1); saveCart(); notice = ''; drawCart(cartPage); cartPage.querySelector('h1').focus(); },'link-button');
      remove.setAttribute('aria-label',text('Quitar ','Remove ') + product[lang()].name);
      side.append(total,remove);
      line.append(body,side);
      return line;
    }));
  }
  function drawCart(page) {
    const heading = catalogElement('h1',text('Tu carrito','Your cart'),'page-title');
    heading.tabIndex = -1;
    summary = null;
    // Pieces saved by an older version have no valid options.
    const kept = cart.filter(item => products.get(item.slug)?.mode === 'cart' && !item.design && (item.opts || !products.get(item.slug).spec.fields.length));
    if (kept.length !== cart.length) { cart = kept; saveCart(); notice = text('Quitamos productos que ya no están disponibles.','We removed products that are no longer available.'); }
    if (!cart.length) {
      const shop = catalogElement('a',text('Ver el catálogo','Browse the catalog'),'btn');
      shop.href = '/#catalogo';
      page.replaceChildren(heading,...(notice ? [catalogElement('p',notice)] : []),catalogElement('p',text('Aún no has añadido productos.','You have not added any products yet.')),shop);
      return;
    }
    const list = catalogElement('ul','','cart-lines');
    drawLines(list);
    const form = catalogElement('form','','cart-form');
    const field = (label,name,options) => {
      const wrapper = cartField(label,name,{value:person[name],...options});
      const input = wrapper.querySelector('input,textarea');
      input.addEventListener('input',() => { person[name] = input.value; input.removeAttribute('aria-invalid'); });
      return wrapper;
    };
    const delivery = catalogElement('fieldset','','store-contact');
    const address = catalogElement('div','','address-fields');
    const drawAddress = () => {
      address.replaceChildren();
      if (person.delivery !== 'shipping') return;
      const state = catalogElement('label',text('Estado','State'));
      const select = catalogElement('select');
      Object.assign(select,{name:'state',required:true,autocomplete:'address-level1'});
      select.add(new Option(text('Elegir…','Choose…'),''));
      for (const code of states) if (!data.shipping.excluded.includes(code)) select.add(new Option(code,code));
      select.value = person.state || '';
      select.onchange = () => { person.state = select.value; refreshQuote(); };
      state.append(select);
      address.append(field(text('Dirección','Street address'),'line1',{required:true,limit:120,autocomplete:'address-line1'}),field(text('Apartamento (opcional)','Apartment (optional)'),'line2',{limit:80,autocomplete:'address-line2'}),
        field(text('Ciudad','City'),'city',{required:true,limit:80,autocomplete:'address-level2'}),state,field(text('Código postal','ZIP code'),'zip',{required:true,limit:10,autocomplete:'postal-code'}));
      const zip = address.querySelector('[name=zip]');
      zip.pattern = '\\d{5}(-\\d{4})?'; zip.inputMode = 'numeric'; zip.title = text('5 números','5 digits');
    };
    delivery.append(catalogElement('legend',text('Entrega','Delivery')));
    if (!data.shipping.enabled) person.delivery = 'pickup';
    for (const [value,label] of [['pickup',text('Recogida gratis en Stoughton, WI','Free pickup in Stoughton, WI')],
      ...(data.shipping.enabled ? [['shipping',text('Envío dentro de EE. UU.','Shipping within the US') + (data.shipping.freeOver ? text(' (gratis desde ',' (free from ') + cash(data.shipping.freeOver).replace('.00','') + ')' : '')]] : [])]) {
      const option = catalogElement('label','','choice-row');
      const input = catalogElement('input');
      Object.assign(input,{type:'radio',name:'delivery',value,checked:person.delivery === value});
      input.onchange = () => { person.delivery = value; notice = ''; drawAddress(); refreshQuote(); };
      option.append(input,catalogElement('span',label));
      delivery.append(option);
    }
    delivery.append(address);
    drawAddress();
    const contact = catalogElement('fieldset','','store-contact');
    contact.append(catalogElement('legend',text('Tus datos','Your details')),field(text('Nombre','Name'),'name',{required:true,limit:100,autocomplete:'name'}),
      field(text('Correo electrónico','Email address'),'email',{type:'email',required:true,limit:190,autocomplete:'email'}),field(text('Teléfono (opcional)','Phone (optional)'),'phone',{type:'tel',limit:24,autocomplete:'tel'}),
      field(text('Notas (opcional)','Notes (optional)'),'notes',{multiline:true,limit:1200}));
    summary = catalogElement('aside','','cart-summary');
    summary.append(catalogElement('h2',text('Resumen','Summary')),catalogElement('dl','','cart-totals'));
    const code = cartField(text('Código de descuento (opcional)','Discount code (optional)'),'coupon',{value:person.coupon,limit:24});
    const codeInput = code.querySelector('input');
    const apply = () => { person.coupon = codeInput.value.trim().toUpperCase(); couponNote = person.coupon ? text('Descuento aplicado.','Discount applied.') : ''; refreshQuote(); };
    codeInput.addEventListener('keydown',event => { if (event.key === 'Enter') { event.preventDefault(); apply(); } });
    const codeRow = catalogElement('div','','coupon-row');
    codeRow.append(code,catalogButton(text('Aplicar','Apply'),apply));
    const couponStatus = catalogElement('p','','hint coupon-note'); couponStatus.setAttribute('role','status');
    const seasonNote = catalogElement('p','','hint season-note'); seasonNote.setAttribute('role','status');
    const alert = catalogElement('p','','cart-notice'); alert.setAttribute('role','alert');
    const pay = catalogElement('button','','btn'); pay.type = 'submit';
    const terms = catalogElement('p','','hint');
    const policy = catalogElement('a',text('Garantía de 30 días y devoluciones','30-day warranty and returns'));
    policy.href = '/policies.html' + (lang() === 'es' ? '?lang=es' : '');
    terms.append(policy);
    summary.append(codeRow,couponStatus,seasonNote,alert,pay,catalogElement('p',text('Pagas en la página segura de Stripe. Nunca vemos tu tarjeta.','You pay on Stripe’s secure page. We never see your card.'),'hint'),terms);
    form.append(delivery,contact,summary);
    form.addEventListener('submit',event => { event.preventDefault(); checkout(form); });
    page.replaceChildren(heading,list,form);
    drawSummary();
    refreshQuote();
  }
  async function checkout(form) {
    if (paying || !quote) return;
    paying = true; notice = ''; drawSummary();
    const values = {items:items(),total:quote.total,coupon:person.coupon,delivery:person.delivery,lang:lang(),name:person.name || '',email:person.email || '',phone:person.phone || '',notes:person.notes || ''};
    if (person.delivery === 'shipping') for (const key of ['line1','line2','city','state','zip']) values[key] = person[key] || '';
    // Trying again with the same order never creates a second one.
    const content = JSON.stringify(values);
    if (attempt?.content !== content) attempt = {content,key:[...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2,'0')).join('')};
    try {
      const answer = await call('checkout',{...values,key:attempt.key});
      location.assign(answer.url);
      return;
    } catch (error) {
      notice = explain(error);
      if (error.message === 'already_paid') { location.assign(error.data.url); return; }
      if (['duplicate','restart'].includes(error.message)) attempt = null;
      if (error.data.field) { const input = form.elements[error.data.field]; if (input?.focus) { input.setAttribute('aria-invalid','true'); input.focus(); } }
      paying = false;
      if (['price_changed','stock','cart_changed','color'].includes(error.message)) { await refreshPublicCatalog().catch(() => {}); return; }
      drawSummary();
    }
  }
  // Coming back from the payment page with the browser button.
  addEventListener('pageshow',event => { if (event.persisted) { paying = false; drawSummary(); } });

  return {load,merge,inCategory,art,artFrame,describe,purchase,sheet,previewColors,addFromPreview,drawCart,track,get active() { return Boolean(data); }};
})();
