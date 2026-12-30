'use strict';

// Cart, product pages and collections. Prices come from the catalog; api.php calculates them again.
const figurePacks = {'knitted-magical-chibi':1,'chibi-set-2':2,'chibi-set-3':3,'chibi-set-4':4};
const looseFigure = 'knitted-magical-chibi';
const cartKey = 'dreams3d-cart-v1';
const whatsappNumber = '16084496093';
const pagePath = location.pathname.match(/^\/(products|collections)\/([a-z0-9][a-z0-9-]*)\/?$/);
const pageProduct = pagePath?.[1] === 'products' ? pagePath[2] : null;
const pageCollection = pagePath?.[1] === 'collections' ? pagePath[2] : null;

let cartCounted = false;
function track(event, detail = '') {
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const body = new URLSearchParams({event,detail});
  if (!navigator.sendBeacon?.('/api.php?action=event',body)) {
    fetch('/api.php?action=event',{method:'POST',body,keepalive:true}).catch(() => {});
  }
}
function visitSource() {
  let host = '';
  try { host = new URL(document.referrer).hostname; } catch {}
  if (host === location.hostname) return null;
  if (!host) return 'direct';
  return ['google','instagram','facebook','tiktok'].find(name => host.split('.').includes(name)) || 'other';
}

function badgeText(product) {
  const badge = product[languagePicker.value].badge;
  return badge === 'Design preview' ? localized('Vista previa del diseño','Design preview') : badge;
}
// Some designers are credited only in the Spanish description. Their licenses ask for credit in every language.
function designCredit(product) {
  if (languagePicker.value === 'es' || /Design by|License:/.test(product.en.description)) return '';
  const credit = product.es.description.match(/Diseño de ([^(.,]+?)\s*(\(CC[^)]*\))?\s*\.?\s*$/);
  return credit ? 'Design by ' + credit[1] + (credit[2] ? ' ' + credit[2] : '') + '.' : '';
}
function productAddress(slug) { return '/products/' + slug + (languagePicker.value === 'es' ? '?lang=es' : ''); }
function collectionAddress(slug) { return '/collections/' + slug + (languagePicker.value === 'es' ? '?lang=es' : ''); }
function findProduct(slug) { return publicProducts?.find(product => product.slug === slug); }

// ---- Prices ----
function figuresPrice(count) {
  const packs = Object.entries(figurePacks).map(([slug,size]) => [size,findProduct(slug)?.price]).filter(pack => pack[1]);
  const best = [0];
  for (let n = 1; n <= count; n++) {
    best[n] = Math.min(...packs.map(([size,price]) => size <= n ? best[n - size] + price : Infinity));
  }
  return best[count];
}
function priceItems(items) {
  const units = {};
  for (const item of items) units[item.slug] = (units[item.slug] || 0) + item.count;
  let subtotal = 0, listed = 0, figures = 0;
  const lines = items.map(item => {
    const product = findProduct(item.slug);
    const unit = product.bulkMinimum && units[item.slug] >= product.bulkMinimum ? product.bulkPrice : product.price;
    const total = unit * item.count;
    subtotal += total;
    if (Object.hasOwn(figurePacks,item.slug)) { figures += figurePacks[item.slug] * item.count; listed += total; }
    return {item,product,unit,total};
  });
  const saving = figures ? Math.max(0,listed - figuresPrice(figures)) : 0;
  return {lines,subtotal,saving,total:subtotal - saving};
}

// ---- Cart ----
let cart = [];
let cartNotice = '';
let coupon = {code:'',discount:0};
let sentOrder = null;
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey) || '{}');
    cart = Array.isArray(saved.items) ? saved.items.filter(item => item && typeof item.slug === 'string' && Number.isInteger(item.count)) : [];
    return saved.requestId || '';
  } catch { cart = []; return ''; }
}
let cartRequestId = loadCart();
function saveCart() {
  // The same cart keeps its number, so sending it twice creates one order.
  cartRequestId = cart.length ? [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2,'0')).join('') : '';
  try { localStorage.setItem(cartKey,JSON.stringify({items:cart,requestId:cartRequestId})); } catch {}
  coupon.discount = 0;
  drawCartButton();
}
function sameItem(a,b) {
  return a.slug === b.slug && a.slug !== looseFigure &&
    JSON.stringify([a.choice,a.design,a.base,a.letters,a.opts]) === JSON.stringify([b.choice,b.design,b.base,b.letters,b.opts]);
}
function addToCart(item) {
  sentOrder = null;
  const existing = cart.find(entry => sameItem(entry,item));
  const loose = item.slug === looseFigure && cart.find(entry => entry.slug === looseFigure);
  if (loose && loose.count + item.count <= 24) { loose.count += item.count; loose.choice.push(...item.choice); }
  else if (existing) existing.count = Math.min(200,existing.count + item.count);
  else cart.push(item);
  saveCart();
  track('cart_add',item.slug);
  tienda.track('cart_add',item.slug);
  showToast(findProduct(item.slug)[languagePicker.value].name);
}
function describeItem(item) {
  if (item.opts) return tienda.describe(item);
  if (item.choice) {
    const options = productChoices[item.slug]?.options || [];
    return item.choice.map(key => { const option = options.find(entry => entry[0] === key); return option ? localized(option[1],option[2]) : key; }).join(', ');
  }
  return item.design ? '“' + item.design + '” · ' + translate(item.base) + ' / ' + translate(item.letters) : '';
}

const cartLink = catalogElement('a','','cart-link');
cartLink.href = '/#carrito';
cartLink.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7.5H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/></svg><span></span>';
document.querySelector('header nav').insertBefore(cartLink,languagePicker);
function drawCartButton() {
  const units = cart.reduce((total,item) => total + item.count,0);
  cartLink.lastElementChild.textContent = units || '';
  cartLink.setAttribute('aria-label',localized('Carrito, ','Cart, ') + units + localized(units === 1 ? ' artículo' : ' artículos',units === 1 ? ' item' : ' items'));
}

const toast = catalogElement('div','','cart-toast');
toast.setAttribute('role','status');
document.body.append(toast);
let toastTimer;
function showToast(name) {
  const open = catalogElement('a',localized('Ver carrito','View cart'),'btn');
  open.href = '/#carrito';
  open.onclick = () => { toast.classList.remove('is-open'); };
  toast.replaceChildren(catalogElement('span',localized('Añadido: ','Added: ') + name),open);
  toast.classList.add('is-open');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-open'),6000);
}

const whatsapp = catalogElement('a','','whatsapp-button');
whatsapp.target = '_blank';
whatsapp.rel = 'noopener noreferrer';
whatsapp.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.500 0-3-.4-4.200-1.200l-.3-.2-3 .8.8-2.900-.2-.3A8.200 8.200 0 1 1 12 20.200zm4.500-6.100c-.2-.1-1.500-.7-1.700-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.700 6.700 0 0 1-3.300-2.900c-.3-.4.2-.4.7-1.300.1-.2 0-.3 0-.4l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3A2.900 2.900 0 0 0 7 9.500c0 1.300 1 2.500 1.100 2.700s1.800 2.800 4.400 3.900c1.600.7 2.300.8 3.100.6.500-.1 1.500-.6 1.700-1.200s.2-1.100.2-1.200-.300-.1-1-.2z"/></svg>';
document.body.append(whatsapp);
function whatsappAddress(text) { return 'https://wa.me/' + whatsappNumber + '?text=' + encodeURIComponent(text); }
document.addEventListener('click',event => { if (event.target.closest('a[href^="https://wa.me/' + whatsappNumber + '"]')) track('whatsapp'); });

const cartPage = catalogElement('section','','wrap catalog cart-page');
cartPage.id = 'carrito';
cartPage.hidden = true;
// page.php already sends this section, drawn, on product pages.
const productPage = document.getElementById('producto') || catalogElement('section','','wrap catalog product-page');
if (!productPage.id) {
  productPage.id = 'producto';
  productPage.hidden = true;
  document.querySelector('main').append(productPage);
}
document.querySelector('main').append(cartPage);

function quantityInput(value,max,label,change) {
  const box = catalogElement('div','','quantity');
  const input = catalogElement('input');
  Object.assign(input,{type:'number',min:1,max,step:1,value,required:true,inputMode:'numeric'});
  input.setAttribute('aria-label',label);
  const set = next => { input.value = Math.max(1,Math.min(max,Math.trunc(next) || 1)); change(Number(input.value)); };
  const less = catalogButton('−',() => set(Number(input.value) - 1),'quantity-step');
  const more = catalogButton('+',() => set(Number(input.value) + 1),'quantity-step');
  less.setAttribute('aria-label',localized('Quitar uno','Remove one'));
  more.setAttribute('aria-label',localized('Añadir uno','Add one'));
  input.onchange = () => set(Number(input.value));
  box.append(less,input,more);
  return box;
}
function row(label,value,className = '') {
  const line = catalogElement('div','',className);
  line.append(catalogElement('dt',label),catalogElement('dd',value));
  return line;
}
function cartField(label,name,options = {}) {
  const wrapper = labeledInput(label,name,options.value,options);
  const input = wrapper.querySelector('input,textarea');
  if (options.autocomplete) input.autocomplete = options.autocomplete;
  if (options.placeholder) input.placeholder = options.placeholder;
  return wrapper;
}
const customer = {delivery:'pickup'};
let cartBusy = false;

function drawCart(focusNotice = false) {
  if (cartPage.hidden) return;
  if (tienda.active) return tienda.drawCart(cartPage);
  const heading = catalogElement('h1',localized('Tu carrito','Your cart'),'page-title');
  if (sentOrder) return drawConfirmation();
  if (!publicProducts) { cartPage.replaceChildren(heading,catalogElement('p',localized('Cargando…','Loading…'))); return; }
  const kept = cart.filter(item => findProduct(item.slug));
  if (kept.length !== cart.length) {
    cart = kept;
    saveCart();
    cartNotice = localized('Quitamos productos que ya no están disponibles.','We removed products that are no longer available.');
  }
  if (!cart.length) {
    const shop = catalogElement('a',localized('Ver el catálogo','Browse the catalog'),'btn');
    shop.href = '/#catalogo';
    cartPage.replaceChildren(heading,...(cartNotice ? [catalogElement('p',cartNotice)] : []),
      catalogElement('p',localized('Aún no has añadido productos.','You have not added any products yet.')),shop);
    return;
  }
  const priced = priceItems(cart);
  const list = catalogElement('ul','','cart-lines');
  priced.lines.forEach(({item,product,unit,total},index) => {
    const line = catalogElement('li');
    const cover = chooseCover(product,product.customizable);
    if (cover) line.append(imageNode(cover,'',160));
    const text = catalogElement('div','','cart-line-text');
    const name = catalogElement('a',product[languagePicker.value].name);
    name.href = productAddress(product.slug);
    text.append(name);
    const details = describeItem(item);
    if (details && item.slug !== looseFigure) text.append(catalogElement('p',details,'hint'));
    text.append(catalogElement('p',money.format(unit / 100) + localized(' cada uno',' each'),'hint'));
    const label = localized('Cantidad de ','Quantity of ') + product[languagePicker.value].name;
    if (item.slug === looseFigure) {
      const figures = catalogElement('div','','figure-list');
      item.choice.forEach((key,position) => {
        const chip = catalogButton(describeItem({slug:item.slug,choice:[key]}) + ' ×',() => {
          item.choice.splice(position,1);
          item.count--;
          if (!item.count) cart.splice(index,1);
          saveCart(); drawCart();
        },'chip');
        chip.setAttribute('aria-label',localized('Quitar ','Remove ') + describeItem({slug:item.slug,choice:[key]}));
        figures.append(chip);
      });
      text.append(figures);
    } else {
      text.append(quantityInput(item.count,product.fulfillment === 'stock' && !product.customizable ? Math.min(200,product.stock) : 200,label,
        count => { item.count = count; saveCart(); drawCart(); }));
    }
    const side = catalogElement('div','','cart-line-side');
    const remove = catalogButton(localized('Quitar','Remove'),() => { cart.splice(index,1); saveCart(); drawCart(); },'link-button');
    remove.setAttribute('aria-label',localized('Quitar ','Remove ') + product[languagePicker.value].name);
    side.append(catalogElement('strong',money.format(total / 100)),remove);
    line.append(text,side);
    list.append(line);
  });

  const form = catalogElement('form','','cart-form');
  form.noValidate = false;
  const delivery = catalogElement('fieldset','','store-contact');
  delivery.append(catalogElement('legend',localized('Entrega','Delivery')));
  for (const [value,label] of [['pickup',localized('Recogida gratis en Stoughton, WI','Free pickup in Stoughton, WI')],
    ['shipping',localized('Envío dentro de EE. UU. (se cotiza aparte)','Shipping within the US (quoted separately)')]]) {
    const option = catalogElement('label','','choice-row');
    const input = catalogElement('input');
    Object.assign(input,{type:'radio',name:'delivery',value,checked:customer.delivery === value});
    input.onchange = () => { customer.delivery = value; remember(); drawCart(); cartPage.querySelector('[name=delivery][value=' + value + ']').focus(); };
    option.append(input,catalogElement('span',label));
    delivery.append(option);
  }
  if (customer.delivery === 'shipping') delivery.append(cartField(localized('Dirección de envío','Shipping address'),'shipTo',
    {value:customer.shipTo,required:true,limit:200,autocomplete:'shipping street-address',placeholder:localized('Calle, ciudad, estado y código postal','Street, city, state and ZIP code')}));
  const contact = catalogElement('fieldset','','store-contact');
  contact.append(catalogElement('legend',localized('Tus datos','Your details')),
    cartField(localized('Nombre','Name'),'name',{value:customer.name,required:true,limit:100,autocomplete:'name'}),
    cartField(localized('Correo electrónico','Email address'),'email',{value:customer.email,type:'email',required:true,limit:190,autocomplete:'email'}),
    cartField(localized('Teléfono o WhatsApp (opcional)','Phone or WhatsApp (optional)'),'phone',{value:customer.phone,type:'tel',limit:24,autocomplete:'tel'}),
    cartField(localized('Notas (opcional)','Notes (optional)'),'notes',{value:customer.notes,multiline:true,limit:1200}));
  const remember = () => { for (const field of form.elements) if (['name','email','phone','notes','shipTo'].includes(field.name)) customer[field.name] = field.value; };
  form.addEventListener('input',remember);

  const summaryBox = catalogElement('aside','','cart-summary');
  summaryBox.append(catalogElement('h2',localized('Resumen','Summary')));
  const code = cartField(localized('Código de descuento (opcional)','Discount code (optional)'),'coupon',{value:coupon.code,limit:24});
  const codeInput = code.querySelector('input');
  const codeStatus = catalogElement('p',coupon.message || '','hint');
  codeStatus.setAttribute('role','status');
  const applyCoupon = async () => {
    coupon = {code:codeInput.value.trim().toUpperCase(),discount:0};
    if (coupon.code) {
      try {
        const answer = await server.call('cart-price',{items:JSON.stringify(cart),coupon:coupon.code});
        coupon.discount = answer.discount;
        coupon.message = localized('Descuento aplicado.','Discount applied.');
      } catch (error) { coupon = {code:'',discount:0,message:server.error(error)}; }
    }
    drawCart();
  };
  codeInput.addEventListener('keydown',event => { if (event.key === 'Enter') { event.preventDefault(); applyCoupon(); } });
  const codeRow = catalogElement('div','','coupon-row');
  codeRow.append(code,catalogButton(localized('Aplicar','Apply'),applyCoupon));
  const totals = catalogElement('dl','','cart-totals');
  totals.append(row('Subtotal',money.format(priced.subtotal / 100)));
  if (priced.saving) totals.append(row(localized('Ahorro por paquete','Bundle saving'),'−' + money.format(priced.saving / 100),'is-saving'));
  if (coupon.discount) totals.append(row(localized('Descuento ','Discount ') + coupon.code,'−' + money.format(coupon.discount / 100),'is-saving'));
  totals.append(row(customer.delivery === 'pickup' ? localized('Recogida','Pickup') : localized('Envío','Shipping'),
      customer.delivery === 'pickup' ? localized('Gratis','Free') : localized('Se cotiza aparte','Quoted separately')),
    row(localized('Impuestos','Tax'),localized('Se confirman en tu cotización','Confirmed in your quote')),
    row(localized('Total estimado','Estimated total'),money.format((priced.total - coupon.discount) / 100) + ' USD','is-total'));
  const notice = catalogElement('p',cartNotice,'cart-notice');
  notice.setAttribute('role','alert');
  const submit = catalogElement('button',cartBusy ? localized('Enviando…','Sending…') : localized('Enviar pedido','Place order request'),'btn');
  submit.type = 'submit';
  submit.disabled = cartBusy;
  const terms = catalogElement('p','','hint');
  const policy = catalogElement('a',localized('Garantía de 30 días y devoluciones','30-day warranty and returns'));
  policy.href = '/policies.html' + (languagePicker.value === 'es' ? '?lang=es' : '');
  terms.append(policy);
  summaryBox.append(totals,codeRow,codeStatus,notice,submit,catalogElement('p',translate(server.paymentNote),'hint'),terms);
  form.append(delivery,contact,summaryBox);
  form.addEventListener('submit',event => { event.preventDefault(); remember(); sendCart(priced.total); });
  cartPage.replaceChildren(heading,list,form);
  if (focusNotice && cartNotice) notice.scrollIntoView({block:'center'});
}

async function sendCart(total) {
  if (cartBusy) return;
  cartBusy = true;
  cartNotice = '';
  drawCart();
  const units = cart.reduce((sum,item) => sum + item.count,0);
  const lines = priceItems(cart).lines.map(({item,product}) => item.count + ' × ' + product[languagePicker.value].name + (describeItem(item) ? ' (' + describeItem(item) + ')' : ''));
  try {
    const answer = await server.call('request',{kind:'cart',requestId:cartRequestId,items:JSON.stringify(cart),total,delivery:customer.delivery,
      ...(customer.delivery === 'shipping' ? {shipTo:customer.shipTo} : {}),name:customer.name,email:customer.email,phone:customer.phone,
      notes:customer.notes,coupon:coupon.discount ? coupon.code : ''});
    sentOrder = {id:answer.id,lines,units,total:total - coupon.discount,delivery:customer.delivery,email:customer.email};
    cart = [];
    coupon = {code:'',discount:0};
    customer.notes = '';
    saveCart();
    track('order');
  } catch (error) {
    if (['price_changed','cart_changed','stock'].includes(error.message)) await refreshPublicCatalog().catch(() => {});
    cartNotice = server.error(error);
  } finally {
    cartBusy = false;
    drawCart(true);
  }
}
function drawConfirmation() {
  const heading = catalogElement('h1',localized('¡Recibimos tu pedido!','We received your order!'),'page-title');
  heading.tabIndex = -1;
  const reference = sentOrder.id.slice(0,8).toUpperCase();
  const list = catalogElement('ul');
  for (const line of sentOrder.lines) list.append(catalogElement('li',line));
  const contact = catalogElement('a',localized('Escribir por WhatsApp','Message us on WhatsApp'),'btn');
  contact.href = whatsappAddress(localized('Hola, acabo de hacer el pedido ','Hi, I just placed order ') + reference + '.');
  contact.target = '_blank';
  contact.rel = 'noopener noreferrer';
  const more = catalogElement('a',localized('Seguir comprando','Keep shopping'),'btn outline');
  more.href = '/#catalogo';
  const actions = catalogElement('div','','actions');
  actions.append(contact,more);
  cartPage.replaceChildren(heading,catalogElement('p',localized('Referencia: ','Reference: ') + reference,'order-number'),list,
    catalogElement('p',localized('Total estimado: ','Estimated total: ') + money.format(sentOrder.total / 100) + ' USD'
      + (sentOrder.delivery === 'shipping' ? localized(' + envío',' + shipping') : '')),
    catalogElement('p',localized('Guarda esta referencia. Te responderemos a ','Save this reference. We will reply to ') + sentOrder.email + '.'),
    catalogElement('p',translate(server.paymentNote)),actions);
  heading.focus({preventScroll:true});
  scrollTo({top:0});
}

// ---- Product page ----
function choiceSelects(product,count,previous) {
  const choice = productChoices[product.slug];
  const total = product.slug === looseFigure ? count : choice.pick;
  const group = catalogElement('fieldset','','store-contact figure-choices');
  group.append(catalogElement('legend',localized(...choice.question)));
  for (let index = 0; index < total; index++) {
    const label = catalogElement('label',total > 1 ? localized('Figura ','Figure ') + (index + 1) : localized('Elige uno','Choose one'));
    const select = catalogElement('select');
    select.name = 'choice';
    select.required = true;
    select.add(new Option(localized('Elegir…','Choose…'),''));
    for (const [key,es,en] of choice.options) select.add(new Option(localized(es,en),key));
    select.value = previous[index] || '';
    label.append(select);
    group.append(label);
  }
  return group;
}
let productDraft = {count:1,choice:[]};
function drawProductPage() {
  if (productPage.hidden || !publicProducts) return;
  const product = findProduct(pageProduct);
  if (!product) {
    const back = catalogElement('a',localized('Ver el catálogo','Browse the catalog'),'btn');
    back.href = '/#catalogo';
    productPage.replaceChildren(catalogElement('h1',localized('Este producto ya no está disponible','This product is no longer available'),'page-title'),back);
    return;
  }
  const copy = product[languagePicker.value];
  document.title = copy.name + ' · Dreams 3D Makers';
  const trail = catalogElement('p','','breadcrumb');
  const shop = catalogElement('a',localized('Catálogo','Catalog'));
  shop.href = '/#catalogo';
  trail.append(shop);
  const category = publicCategories.find(entry => entry.slug === product.category);
  if (category) {
    const link = catalogElement('a',category[languagePicker.value]);
    link.href = collectionAddress(category.slug);
    trail.append(link);
  }
  const sells = tienda.active && product.mode === 'cart';
  const cover = chooseCover(product,false);
  const media = catalogElement('div','','product-media');
  const art = !cover && tienda.art(product);
  if (art) media.append(tienda.artFrame(art));
  if (cover) {
    let shown = cover;
    const main = catalogButton('',() => displayProductGallery(product,{photo:shown.id,mode:'photo'}),'product-main-photo');
    main.setAttribute('aria-label',localized('Ampliar foto de ','Enlarge photo of ') + copy.name);
    const show = photo => {
      shown = photo;
      const image = imageNode(photo,copy.name,960);
      image.loading = 'eager';
      image.fetchPriority = 'high';
      main.replaceChildren(image);
    };
    show(cover);
    media.append(main);
    if (product.images.length > 1) {
      const thumbs = catalogElement('div','','product-photo-thumbs');
      product.images.forEach((photo,index) => {
        const thumb = catalogButton('',() => {
          show(photo);
          for (const other of thumbs.children) other.setAttribute('aria-current',String(other === thumb));
        },'product-photo-thumb');
        thumb.setAttribute('aria-label',localized('Foto ','Photo ') + (index + 1));
        thumb.setAttribute('aria-current',String(photo === cover));
        thumb.append(imageNode(photo,'',160));
        thumbs.append(thumb);
      });
      media.append(thumbs);
    }
    if (product.model) media.append(catalogButton(localized('Ver en 3D','View in 3D'),() => displayProductGallery(product,{mode:'model'})));
  }
  const info = catalogElement('div','','product-info');
  if (badgeText(product)) info.append(catalogElement('span',badgeText(product),'product-badge'));
  info.append(catalogElement('h1',copy.name,'page-title'));
  const price = catalogElement('p','','product-price');
  price.setAttribute('aria-live','polite');
  info.append(price);
  const description = [tidyCopy(copy.description),designCredit(product)].filter(Boolean).join(' ');
  if (description) info.append(catalogElement('p',description));
  if (sells) info.append(tienda.purchase(product,price,media));
  else if (product.customizable) {
    price.textContent = money.format(product.price / 100) + ' USD';
    const cartable = ['keychain','plate'].includes(product.slug);
    const customize = catalogButton(localized('Personalizar','Customize'),() => {},'btn');
    customize.dataset.product = product.slug;
    info.append(catalogElement('p',cartable ? localized('Elige el texto y los colores, y míralo en la vista previa.','Choose the text and colors, and see them in the preview.')
      : localized('Cuéntanos cómo la quieres y añade una foto. Confirmamos el diseño contigo antes de imprimir.','Tell us how you want it and add a photo. We confirm the design with you before printing.'),'hint'),customize);
  } else info.append(purchaseForm(product,price));
  if (tienda.active) info.append(tienda.sheet(product));
  const facts = catalogElement('ul','','product-facts');
  const preview = product.en.badge === 'Design preview' || product.en.description.startsWith('Design preview');
  for (const fact of [
    sells ? false : product.fulfillment === 'stock' && !product.customizable ? localized('En inventario: ','In stock: ') + product.stock : localized('Se fabrica bajo pedido. Confirmamos la fecha en tu cotización.','Made to order. We confirm the date in your quote.'),
    preview && localized('La imagen es una vista previa del diseño, no una foto de la pieza impresa.','The image is a design preview, not a photo of the printed piece.'),
    !sells && localized('Recogida gratis en Stoughton, WI. El envío se cotiza aparte.','Free pickup in Stoughton, WI. Shipping is quoted separately.'),
    localized('Pieza decorativa, no es un juguete para niños pequeños: puede tener partes pequeñas.','Decorative piece, not a toy for young children: it may have small parts.'),
  ]) if (fact) facts.append(catalogElement('li',fact));
  const warranty = catalogElement('li');
  const link = catalogElement('a',localized('Garantía de 30 días','30-day warranty'));
  link.href = '/policies.html' + (languagePicker.value === 'es' ? '?lang=es' : '');
  warranty.append(link);
  facts.append(warranty);
  info.append(facts);
  const layout = catalogElement('div','','product-layout');
  layout.append(media,info);
  const reviews = catalogElement('div','','product-reviews');
  productPage.replaceChildren(trail,layout,reviews);
  drawReviews(product,reviews);
  const related = publicProducts.filter(entry => entry.category === product.category && entry !== product).slice(0,4);
  if (related.length) {
    const grid = catalogElement('div','','product-list');
    grid.append(...related.map(entry => productCard(entry,false)));
    productPage.append(catalogElement('h2',localized('También te puede gustar','You may also like'),'related-title'),grid);
  }
}
function purchaseForm(product,price) {
  const form = catalogElement('form','','purchase');
  const hasChoice = Object.hasOwn(productChoices,product.slug);
  const max = product.fulfillment === 'stock' ? Math.min(200,product.stock) : product.slug === looseFigure ? 24 : 200;
  const choices = catalogElement('div');
  const keep = () => { productDraft.choice = [...form.querySelectorAll('select[name=choice]')].map(select => select.value); };
  const update = () => {
    if (hasChoice) choices.replaceChildren(choiceSelects(product,productDraft.count,productDraft.choice));
    const {total,saving} = priceItems([{slug:product.slug,count:productDraft.count}]);
    price.textContent = money.format(total / 100) + ' USD' + (saving ? ' · ' + localized('ahorras ','you save ') + money.format(saving / 100) : '');
  };
  const label = product.slug === looseFigure ? localized('Número de figuras','Number of figures') : localized('Cantidad','Quantity');
  form.append(catalogElement('span',label,'field-label'),quantityInput(productDraft.count,max,label,count => { keep(); productDraft.count = count; update(); }));
  if (product.slug === looseFigure) form.append(catalogElement('p',[1,2,3,4].map(count => count + ' = ' + money.format(figuresPrice(count) / 100).replace('.00','')).join(' · '),'hint'));
  if (product.bulkMinimum) form.append(catalogElement('p',money.format(product.bulkPrice / 100) + localized(' cada uno desde ',' each from ') + product.bulkMinimum + localized(' unidades',' units'),'hint'));
  const submit = catalogElement('button',localized('Añadir al carrito','Add to cart'),'btn');
  submit.type = 'submit';
  if (max < 1) { submit.disabled = true; submit.textContent = localized('Agotado','Out of stock'); }
  form.append(choices,submit);
  update();
  form.addEventListener('change',keep);
  form.addEventListener('submit',event => {
    event.preventDefault();
    keep();
    addToCart({slug:product.slug,count:productDraft.count,...(hasChoice ? {choice:[...productDraft.choice]} : {})});
    productDraft = {count:1,choice:[]};
    drawProductPage();
  });
  return form;
}
let loadedReviews;
async function drawReviews(product,box) {
  try { loadedReviews ??= (await server.call('reviews',null,{slug:product.slug})).reviews; } catch { return; }
  if (!loadedReviews.length || !box.isConnected) return;
  const average = loadedReviews.reduce((total,item) => total + Number(item.rating),0) / loadedReviews.length;
  box.append(catalogElement('h2',localized('Reseñas de compras verificadas','Verified purchase reviews'),'related-title'),
    catalogElement('p',average.toFixed(1) + ' / 5 · ' + loadedReviews.length));
  for (const item of loadedReviews) {
    const card = catalogElement('article','','workflow-review');
    card.append(catalogElement('strong',item.name + ' · ' + item.rating + '/5'),catalogElement('p',item.comment));
    box.append(card);
  }
}

// ---- Collections ----
const collectionHeading = document.querySelector('.collection-heading') || catalogElement('div','','collection-heading');
if (pageCollection) {
  const catalogPage = document.getElementById('catalogo');
  for (const element of catalogPage.querySelectorAll('[data-home]')) element.hidden = true;
  if (!collectionHeading.isConnected) catalogPage.prepend(collectionHeading);
  categoryFilters.set('catalogo',pageCollection);
}
function drawCollection() {
  if (!pageCollection || !publicProducts) return;
  const category = publicCategories.find(entry => entry.slug === pageCollection);
  const name = category?.[languagePicker.value] || localized('Colección','Collection');
  document.title = name + ' · Dreams 3D Makers';
  const all = catalogElement('a',localized('Todo el catálogo','Full catalog'));
  all.href = '/#catalogo';
  const trail = catalogElement('p','','breadcrumb');
  trail.append(all);
  collectionHeading.replaceChildren(trail,catalogElement('h1',name,'page-title'));
  const empty = !publicProducts.some(product => tienda.inCategory(product,pageCollection));
  document.querySelector('#catalogo .catalog-tools').hidden = empty;
  document.querySelector('#catalogo .catalog-count').hidden = empty;
  if (!empty) return;
  const ask = catalogElement('a',localized('Pregúntanos por WhatsApp','Ask us on WhatsApp'),'btn');
  ask.href = whatsappAddress(localized('Hola, quiero saber cuándo sale la colección ','Hi, I would like to know when this collection launches: ') + name);
  ask.target = '_blank';
  ask.rel = 'noopener noreferrer';
  const custom = catalogElement('a',localized('Pedir algo a medida','Request something custom'),'btn outline');
  custom.href = '/#a-medida';
  const actions = catalogElement('div','','actions');
  actions.append(ask,custom);
  const message = catalogElement('div','','coming-soon');
  message.append(catalogElement('h2',category ? localized('Muy pronto','Coming soon') : localized('No encontramos esta colección','We could not find this collection')),
    catalogElement('p',!category ? localized('Mira todo el catálogo o pregúntanos.','See the full catalog or ask us.') : localized('Estamos preparando esta colección. Si ya tienes una idea, podemos hacerla a medida.','We are preparing this collection. If you already have an idea, we can make it to order.')),actions);
  document.querySelector('#catalogo .product-list').replaceChildren(message);
}

const collectionsMenu = document.querySelector('.collections-menu');
function drawCollections() {
  if (!publicProducts) return;
  const links = [catalogElement('a',localized('Todo el catálogo','Full catalog'))];
  links[0].href = '/#catalogo';
  for (const category of publicCategories) {
    if (!publicProducts.some(product => tienda.inCategory(product,category.slug))) continue;
    const link = catalogElement('a',category[languagePicker.value]);
    link.href = collectionAddress(category.slug);
    if (category.slug === pageCollection) link.setAttribute('aria-current','page');
    links.push(link);
  }
  document.getElementById('collections-list').replaceChildren(...links);
}
document.addEventListener('click',event => { if (!event.target.closest('.collections-menu summary')) collectionsMenu.open = false; });
collectionsMenu.addEventListener('keydown',event => {
  if (event.key === 'Escape' && collectionsMenu.open) { collectionsMenu.open = false; collectionsMenu.querySelector('summary').focus(); }
});

const seasonSlug = 'san-valentin';
function drawShelf(id,title,items,address) {
  const shelf = document.getElementById(id);
  shelf.hidden = !items.length;
  const grid = catalogElement('div','','product-list');
  grid.append(...items.slice(0,4).map(product => productCard(product,product.customizable)));
  const heading = catalogElement('div','','shelf-heading');
  const more = catalogElement('a',localized('Ver todos','See all'));
  more.href = address;
  more.setAttribute('aria-label',localized('Ver todos: ','See all: ') + title);
  heading.append(catalogElement('h2',title),more);
  shelf.replaceChildren(heading,grid);
}
function drawShelves() {
  if (!publicProducts) return;
  const inCategory = slug => publicProducts.filter(product => tienda.inCategory(product,slug));
  drawShelf('shelf-season',localized('Preventa de San Valentín','Valentine’s Day pre-order'),inCategory(seasonSlug),collectionAddress(seasonSlug));
  const custom = sortFeatured(publicProducts.filter(product => product.customizable)).slice(0,4);
  drawShelf('shelf-custom',localized('Hecho para ti','Made just for you'),custom,'/#personalizar');
  // Standard pieces with a fixed price, best sellers first. Collections with a pending license are not promoted.
  const standard = publicProducts.filter(product => !product.customizable && !heldCollections.includes('/collections/' + product.category));
  const best = product => product.category === 'los-mas-vendidos' ? 0 : 1;
  drawShelf('shelf-best',localized('Listos para pedir','Ready to order'),standard.sort((a,b) => best(a) - best(b)),'/#catalogo');
}
function sortFeatured(items) { return [...items].sort((a,b) => catalogOrder(a) - catalogOrder(b)); }
document.body.classList.toggle('valentine',pageCollection === seasonSlug);

function drawShop() {
  drawCollections();
  drawShelves();
  drawCartButton();
  whatsapp.href = whatsappAddress(localized('Hola, tengo una pregunta sobre Dreams 3D Makers.','Hi, I have a question about Dreams 3D Makers.'));
  whatsapp.setAttribute('aria-label',localized('Escríbenos por WhatsApp','Message us on WhatsApp'));
  drawProductPage();
  drawCart();
  drawCollection();
}
document.addEventListener('store-language-change',drawShop);
document.addEventListener('store-catalog-change',drawShop);
document.addEventListener('store-page-change',event => {
  document.body.classList.toggle('is-admin',location.hash === '#panel-demo');
  if (event.detail === 'carrito') { toast.classList.remove('is-open'); drawCart(); if (cart.length && !cartCounted) { cartCounted = true; track('checkout'); tienda.track('checkout'); } }
  if (event.detail === 'producto') drawProductPage();
});
// The address keeps the page, so the link only moves the focus.
document.querySelector('.skip-link').addEventListener('click',event => { event.preventDefault(); document.getElementById('main').focus(); });
addEventListener('storage',event => { if (event.key === cartKey) { cartRequestId = loadCart(); drawCartButton(); if (!cartBusy) drawCart(); } });
showPage();
drawShop();
const source = visitSource();
if (source) track('visit',source);
if (pageProduct) { track('product',pageProduct); tienda.track('product',pageProduct); }
refreshPublicCatalog().catch(error => {
  for (const container of document.querySelectorAll('#catalogo .product-list,#customizable-catalog .product-list')) {
    container.replaceChildren(catalogElement('p',server.error(error)));
  }
});
