const byId = (id) => document.getElementById(id);
const object = byId('object');
const scene = byId('scene');
const config = byId('config');
const design = byId('design-text');
const quantity = byId('quantity');
const base = byId('base');
const letters = byId('letters');
const dialog = byId('summary');
const money = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});
const products = {
  keychain:{name:'Llavero con nombre', label:'Nombre para tu llavero', sample:'LUNA', unitPrice:(count)=>count >= 20 ? 300 : 350},
  plate:{name:'Placa de escritorio', label:'Texto para tu placa', sample:'ESTUDIO', unitPrice:()=>1200}
};
// Removes the ordering notes repeated in many products; the page shows them in their own place.
// Keep in sync with tidyDescription in page.php.
function tidyCopy(text) {
  return [
    /\s*(?:Vista previa del diseño|Design preview)\s*—\s*/g,
    /\s*(?:Hecho por encargo|Made to order)\./g,
    /\s*(?:No se promete fecha de entrega|No delivery date is promised)\./g,
    /\s*(?:Recogida gratuita en|Free pickup in) Stoughton, WI\./g,
    /\s*Shipping quoted separately(?: \/ Envío se cotiza aparte)?\./g,
    /\s*El envío se cotiza aparte\./g,
    /\s*(?:Escríbenos para pedirlo|Write to us to order)\./g,
    / (?:al escribirnos|when you write to us)/g,
  ].reduce((copy,note) => copy.replace(note,''),text)
    // The policies say these pieces are not toys.
    .replace(/juguete/g,'pieza').replace(/Juguete/g,'Pieza').replace(/\btoy\b/g,'piece').trim();
}
let current = 'keychain';
let rotation = -12;
const svgSpace = 'http://www.w3.org/2000/svg';
const previewFont = "900 100px Impact, Haettenschweiler, 'Arial Narrow', 'Roboto Condensed', system-ui, sans-serif";
const textRuler = document.createElement('canvas').getContext('2d');
// Every layer draws the same piece at a different height. The last ones are the raised letters.
const previewLayers = [0,2,4,6,8,10,12,14,16,18].map(depth => {
  const layer = document.createElement('div');
  layer.className = 'layer';
  layer.style.setProperty('--depth', depth + 'px');
  layer.style.setProperty('--shade', depth === 12 || depth === 18 ? 1 : .63 + depth * .018);
  const drawing = document.createElementNS(svgSpace,'svg');
  layer.append(drawing);
  object.append(layer);
  return {layer,drawing,raised:depth > 12,top:depth === 18};
});
function svgNode(tag,attributes) {
  const node = document.createElementNS(svgSpace,tag);
  for (const [name,value] of Object.entries(attributes)) node.setAttribute(name,value);
  return node;
}
function drawPiece(text,plate) {
  textRuler.font = previewFont;
  const size = textRuler.measureText(text);
  const left = Math.max(0,size.actualBoundingBoxLeft), right = Math.max(size.width,size.actualBoundingBoxRight);
  const up = Math.max(75,size.actualBoundingBoxAscent), down = Math.max(2,size.actualBoundingBoxDescent);
  const border = 13;
  // The keychain leaves room on the left for its loop and metal ring.
  const box = plate ? [-left - 45,-up - 45,left + right + 90,up + down + 90]
    : [-left - 104,-up - border - 4,left + right + 104 + border + 4,up + down + border * 2 + 8];
  for (const {drawing,raised,top} of previewLayers) {
    drawing.setAttribute('viewBox',box.join(' '));
    drawing.replaceChildren();
    if (!raised) {
      if (plate) drawing.append(svgNode('rect',{x:box[0] + 3,y:box[1] + 3,width:box[2] - 6,height:box[3] - 6,rx:16,class:'piece-base'}));
      else {
        const outline = svgNode('text',{class:'piece-outline','stroke-width':border * 2});
        outline.textContent = text;
        drawing.append(svgNode('circle',{cx:-left - 27,cy:-37,r:15,class:'piece-loop'}),outline);
      }
      continue;
    }
    const letters = svgNode('text',{class:'piece-letters'});
    letters.textContent = text;
    if (top) letters.id = 'preview-text';
    drawing.append(letters);
    if (top && !plate) drawing.append(svgNode('circle',{cx:-left - 66,cy:-37,r:31,class:'piece-ring'}));
  }
}
function render() {
  object.style.setProperty('--base', base.value);
  object.style.setProperty('--letters', letters.value);
  const shown = design.value.trim() || products[current].sample;
  drawPiece(shown,products[current].shape === 'plate');
  const count = Number(quantity.value);
  byId('total').textContent = quantity.validity.valid ? money.format(count * products[current].unitPrice(count) / 100) + ' USD' : '—';
}
function rotate(x,y) {
  object.style.setProperty('--rx', x + 'deg');
  object.style.setProperty('--ry', y + 'deg');
}
scene.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  const rect = scene.getBoundingClientRect();
  rotate(43 + (event.clientY - rect.top - rect.height / 2) / 18, rotation + (event.clientX - rect.left - rect.width / 2) / 15);
});
scene.addEventListener('pointerleave', () => rotate(43,rotation));
byId('rotate-left').onclick = () => rotate(43, rotation = Math.max(-70, rotation - 18));
byId('rotate-right').onclick = () => rotate(43, rotation = Math.min(70, rotation + 18));
config.addEventListener('input', render);
function productName(product) {
  return product.copy ? product.copy[languagePicker.value].name : translate(product.name);
}
function renderSelectedProduct() {
  const product = products[current];
  const item = typeof publicProducts === 'undefined' ? null : publicProducts?.find(entry => entry.slug === current);
  const template = current === 'keychain' || current === 'plate';
  byId('config-product-name').textContent = productName(product);
  byId('config-product-description').textContent = tidyCopy(product.copy?.[languagePicker.value].description || '');
  byId('text-label').firstChild.textContent = translate(product.label);
  byId('template-fields').hidden = !template;
  byId('piece-fields').hidden = template;
  design.required = template;
  config.elements.instructions.required = !template;
  scene.hidden = !template || Boolean(item?.model);
  byId('scene-note').hidden = scene.hidden;
  byId('editor-eyebrow').textContent = translate(template ? 'Vista previa y precio' : 'Diseño y precio');
  const contact = config.querySelector('.store-contact');
  if (contact) {
    contact.disabled = contact.hidden = template;
    for (let next = contact.nextElementSibling; next?.classList.contains('hint'); next = next.nextElementSibling) next.hidden = template;
  }
  config.querySelector('button[type=submit]').textContent = translate(template ? 'Añadir al carrito' : 'Pedir cotización');
  object.classList.toggle('plate', product.shape === 'plate');
  const media = byId('config-product-media');
  media.replaceChildren();
  if (item && typeof chooseCover === 'function') {
    const cover = chooseCover(item, true);
    if (cover) {
      const photo = imageNode(cover,productName(product),960);
      photo.loading = 'eager';
      media.append(photo,catalogButton(localized('Ver fotos','View photos'),()=>displayProductGallery(item,{photo:cover.id,mode:'photo'})));
    }
    if (item.model) media.append(catalogButton(localized('Ver en 3D','View in 3D'),()=>displayProductGallery(item,{mode:'model'})));
  }
  media.hidden = !media.children.length;
  if (item) tienda.previewColors(item,base,letters);
  render();
}
function openCustomizer(slug) {
  if (!Object.hasOwn(products,slug)) return;
  if (current !== slug) {
    design.value = products[slug].sample;
    config.elements.instructions.value = '';
    config.elements.pieceReference.value = '';
    config.elements.pieceReference.setCustomValidity('');
    if (config.elements.notes) config.elements.notes.value = '';
    quantity.value = '1';
  }
  current = slug;
  byId('customizable-catalog').hidden = true;
  byId('product-editor').hidden = false;
  renderSelectedProduct();
  location.hash = 'personalizar';
  (design.required ? design : config.elements.instructions).focus({preventScroll:true});
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-product]');
  if (button) openCustomizer(button.dataset.product);
});
document.addEventListener('store-language-change', renderSelectedProduct);
function showCustomizableCatalog() {
  byId('product-editor').hidden = true;
  byId('customizable-catalog').hidden = false;
}
byId('back-to-customizable').onclick = () => {
  showCustomizableCatalog();
  byId('customizable-catalog').querySelector('[data-product="' + current + '"]')?.focus();
};
document.querySelectorAll('a[href="/#personalizar"]').forEach((link) => link.addEventListener('click', showCustomizableCatalog));
const photoTypes = ['image/png','image/jpeg','image/webp','image/gif'];
const photoJobs = new WeakMap();
async function shrinkPhoto(file, limit = 1900000) {
  if (file.size <= limit && photoTypes.includes(file.type)) return file;
  const image = await createImageBitmap(file);
  try {
    for (const side of [2000,1600,1200]) {
      const scale = Math.min(1,side / Math.max(image.width,image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(image.width * scale));
      canvas.height = Math.max(1,Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const blob = await new Promise(done => canvas.toBlob(done,'image/jpeg',.85));
      if (blob && blob.size <= limit) return new File([blob],file.name.replace(/\.[^.]*$/,'') + '.jpg',{type:'image/jpeg'});
    }
  } finally {
    image.close();
  }
  throw new Error('image');
}
// Shrinks each selected photo once; the preview and the request share the result.
function preparePhoto(input) {
  const file = input.files[0];
  if (!file) return Promise.resolve(undefined);
  if (photoJobs.get(input)?.file !== file) photoJobs.set(input,{file,result:shrinkPhoto(file)});
  return photoJobs.get(input).result;
}
function rejectPhoto(input) {
  input.setCustomValidity(translate('No pudimos leer esta foto. Prueba con otra o envía una captura de pantalla.'));
  input.reportValidity();
}
async function photoForRequest(form, input) {
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  try {
    return {file:await preparePhoto(input)};
  } catch {
    rejectPhoto(input);
    return null;
  } finally {
    submit.disabled = false;
  }
}
function showSummary(title, text, request) {
  delete dialog.dataset.requestReference;
  delete dialog.dataset.requestSentAt;
  byId('summary-download-error').textContent = '';
  byId('summary-title').textContent = title;
  byId('summary-body').textContent = text;
  document.dispatchEvent(new CustomEvent('order-preview', {detail: request}));
  dialog.showModal();
}
config.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = design.required ? design : config.elements.instructions;
  if (!text.value.trim()) { text.focus(); return; }
  const count = Number(quantity.value);
  const price = products[current].unitPrice(count);
  const templateDetails = design.required ? {
    design:design.value.trim(), base:base.selectedOptions[0].dataset.source, letters:letters.selectedOptions[0].dataset.source
  } : null;
  if (templateDetails) {
    if (tienda.active && products[current].mode === 'cart') { tienda.addFromPreview(config,current,count); return; }
    addToCart({slug:current,count,...templateDetails});
    return;
  }
  const selected = current;
  const photo = templateDetails ? {} : await photoForRequest(config,config.elements.pieceReference);
  if (!photo || current !== selected) return;
  const {file} = photo;
  showSummary(translate(server ? 'Resumen del pedido' : 'Cotización de ejemplo'), [
    productName(products[current]),
    templateDetails ? translate('Texto') + ': ' + templateDetails.design : text.value.trim(),
    ...(templateDetails ? [translate('Base') + ': ' + base.selectedOptions[0].text + ' · ' + translate('Texto') + ': ' + letters.selectedOptions[0].text] : []),
    ...(file ? [translate('Referencia') + ': ' + file.name] : []),
    count + ' × ' + money.format(price / 100) + ' = ' + money.format(count * price / 100) + ' USD',
    translate(server ? 'Envío por cotizar.' : 'Envío por cotizar. Demostración sin pedido.')
  ].join('\n'), {kind:'catalog', productKey:current, product:productName(products[current]), count, total:price * count,
    ...(templateDetails || {description:text.value.trim(), file, reference:file?.name})});
});
config.elements.pieceReference.addEventListener('change',event=>{
  const input = event.target;
  const chosen = input.files[0];
  input.setCustomValidity('');
  preparePhoto(input).catch(() => { if (input.files[0] === chosen) rejectPhoto(input); });
});
const customForm = byId('custom-form');
const referenceInput = customForm.elements.reference;
const descriptionInput = customForm.elements.description;
let referencePreviewUrl;
referenceInput.addEventListener('change', async () => {
  const chosen = referenceInput.files[0];
  const preview = byId('reference-preview');
  if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
  referencePreviewUrl = undefined;
  preview.removeAttribute('src');
  preview.hidden = true;
  referenceInput.setCustomValidity('');
  let file;
  try {
    file = await preparePhoto(referenceInput);
  } catch {
    if (referenceInput.files[0] === chosen) rejectPhoto(referenceInput);
    return;
  }
  if (file && referenceInput.files[0] === chosen) {
    referencePreviewUrl = URL.createObjectURL(file);
    preview.src = referencePreviewUrl;
    preview.hidden = false;
  }
});
descriptionInput.addEventListener('input', () => descriptionInput.setCustomValidity(''));
customForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const description = descriptionInput.value.trim();
  if (!description) {
    descriptionInput.setCustomValidity(translate('Describe qué quieres crear o cambiar.'));
    descriptionInput.reportValidity();
    return;
  }
  const data = new FormData(customForm);
  const photo = await photoForRequest(customForm,referenceInput);
  if (!photo) return;
  const {file} = photo;
  showSummary(translate('Borrador de solicitud a medida'), [
    description,
    translate('Cantidad') + ': ' + data.get('units'),
    translate('Referencia') + ': ' + (file?.name || translate('Sin referencia')),
    translate(server ? 'Revisaremos tu solicitud y te contactaremos.' : 'El resumen incluye el nombre del archivo. Conserva el archivo original.')
  ].join('\n'), {kind:'custom', description, count:Number(data.get('units')), reference:file?.name, file});
});
byId('download').onclick = async (event) => {
  const button = event.currentTarget;
  const error = byId('summary-download-error');
  const reference = dialog.dataset.requestReference;
  const englishSummary = byId('language').value === 'en';
  button.disabled = true;
  error.textContent = '';
  try {
    const product = publicProducts?.find(item => item.slug === draft.productKey);
    const cover = product && chooseCover(product, !draft.ready);
    const file = await buildSummaryPdf({
      title: byId('summary-title').textContent,
      request: {
        ...draft,
        product: product?.[languagePicker.value].name || draft.product,
        base: draft.base && translate(draft.base),
        letters: draft.letters && translate(draft.letters)
      },
      logo: document.querySelector('.brand-logo'),
      photo: cover ? imageNode(cover, '') : null,
      reference,
      sentAt: dialog.dataset.requestSentAt,
      english: englishSummary
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = englishSummary ? 'dreams-3d-makers-summary.pdf' : 'dreams-3d-makers-resumen.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    error.textContent = englishSummary ? 'Unable to download the PDF. Please try again.' : 'No se pudo descargar el PDF. Inténtalo de nuevo.';
  } finally {
    button.disabled = false;
  }
};
render();
