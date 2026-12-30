'use strict';

function localized(es, en) { return languagePicker.value === 'en' ? en : es; }
function catalogElement(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function catalogButton(text, handler, className = 'btn outline') {
  const button = catalogElement('button',text,className);
  button.type = 'button';
  button.addEventListener('click',handler);
  return button;
}
function imageNode(item, fallback, width = 480) {
  const image = document.createElement('img');
  const source = '/shop-image.php?kind=catalog&id=' + encodeURIComponent(item.id) + '&v=' + encodeURIComponent(item.version) + '&w=' + width;
  const retryDelays = [800,2500,6000];
  let attempts = 0;
  image.addEventListener('error', () => {
    if (attempts < retryDelays.length) {
      const delay = retryDelays[attempts++] + Math.random() * 500;
      // The original file is the backup when the small one fails.
      setTimeout(() => { image.src = source.replace('/shop-image.php?kind=catalog','/api.php?action=catalog-image') + '&retry=' + Date.now(); },delay);
      return;
    }
    if (image.parentElement?.classList.contains('product-photo-thumb')) {
      image.parentElement.remove();
    } else {
      image.replaceWith(catalogElement('span', localized('Foto no disponible','Photo unavailable'), 'catalog-photo-fallback'));
    }
  });
  image.alt = item[languagePicker.value] || fallback;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.classList.add('is-loading');
  image.addEventListener('load',() => image.classList.remove('is-loading'),{once:true});
  image.src = source;
  return image;
}
function chooseCover(product, customizable) {
  const id = customizable ? product.customizeCover || product.catalogCover : product.catalogCover;
  return product.images.find(item => item.id === id) || product.images[0];
}

const galleryDialog = catalogElement('dialog', '', 'dialog public-gallery');
const publicGalleryTitle = catalogElement('h3');
publicGalleryTitle.id = 'gallery-heading';
galleryDialog.setAttribute('aria-labelledby', publicGalleryTitle.id);
const publicGalleryBody = catalogElement('div', '', 'product-viewer');
const closeGallery = catalogButton('', () => galleryDialog.close());
galleryDialog.append(publicGalleryTitle,publicGalleryBody,closeGallery);
document.body.append(galleryDialog);
let openGalleryProduct;
let galleryPhotoIndex = 0;
let galleryMode = 'photo';
let viewerLibrary;
function displayProductGallery(product, options = {}) {
  if (openGalleryProduct !== product) {
    galleryPhotoIndex = 0;
    galleryMode = 'photo';
  }
  openGalleryProduct = product;
  if (options.photo) galleryPhotoIndex = Math.max(0,product.images.findIndex(image => image.id === options.photo));
  if (options.mode) galleryMode = options.mode;
  const name = product[languagePicker.value].name;
  publicGalleryTitle.textContent = name;
  closeGallery.textContent = localized('Cerrar','Close');
  const navigation = catalogElement('div','','gallery-actions');
  if (product.images.length) {
    const photos = catalogButton(localized('Fotos','Photos'),()=>displayProductGallery(product,{mode:'photo'}));
    photos.setAttribute('aria-pressed',String(galleryMode==='photo'));
    navigation.append(photos);
  }
  if (product.model) {
    const model = catalogButton(localized('Ver en 3D','View in 3D'),()=>displayProductGallery(product,{mode:'model'}));
    model.setAttribute('aria-pressed',String(galleryMode==='model'));
    navigation.append(model);
  } else if (product.customizable && ['keychain','plate'].includes(product.slug)) {
    const model = catalogButton(localized('Probar texto y colores','Try text and colors'),()=>{
      galleryDialog.close();
      openCustomizer(product.slug);
    });
    navigation.append(model);
  }
  const stage = catalogElement('div','','product-viewer-stage');
  publicGalleryBody.replaceChildren(navigation,stage);
  if (galleryMode==='model' && product.model) {
    const status = catalogElement('p',localized('Cargando modelo 3D…','Loading 3D model…'),'hint');
    stage.append(status);
    viewerLibrary ??= import('./vendor/model-viewer.min.js').catch(error=>{viewerLibrary=null;throw error;});
    viewerLibrary.then(()=>{
      if (!stage.isConnected) return;
      const viewer = document.createElement('model-viewer');
      viewer.setAttribute('camera-controls','');
      viewer.setAttribute('touch-action','pan-y');
      viewer.setAttribute('alt',name);
      viewer.setAttribute('src','/api.php?action=catalog-model&slug='+encodeURIComponent(product.slug)+'&v='+encodeURIComponent(product.model.version));
      viewer.addEventListener('load',()=>{status.textContent=localized('Arrastra para girar la pieza y usa el zoom para ver detalles.','Drag to rotate the piece and zoom to see details.');},{once:true});
      viewer.addEventListener('error',()=>{status.textContent=localized('Este modelo no se pudo abrir.','This model could not be opened.');},{once:true});
      stage.prepend(viewer);
    }).catch(()=>{
      status.textContent=localized('El visor 3D no está disponible en este navegador.','The 3D viewer is unavailable in this browser.');
    });
  } else if (product.images.length) {
    const image = imageNode(product.images[galleryPhotoIndex],name,1600);
    image.loading = 'eager';
    const viewport = catalogElement('div','','product-photo-viewport');
    const zoom = catalogButton(localized('Ampliar foto','Zoom photo'),()=>{
      const expanded = viewport.classList.toggle('is-zoomed');
      zoom.setAttribute('aria-label',expanded ? localized('Reducir foto','Zoom out') : localized('Ampliar foto','Zoom photo'));
      zoom.setAttribute('aria-pressed',String(expanded));
    },'product-photo-zoom');
    zoom.setAttribute('aria-pressed','false');
    zoom.setAttribute('aria-label',localized('Alternar ampliación de la foto','Toggle photo zoom'));
    zoom.replaceChildren(image);
    viewport.append(zoom);
    stage.append(viewport);
    if (product.images.length > 1) {
      const thumbs = catalogElement('div','','product-photo-thumbs');
      product.images.forEach((item,index)=>{
        const thumb=catalogButton('',()=>displayProductGallery(product,{photo:item.id}),'product-photo-thumb');
        thumb.setAttribute('aria-label',localized('Foto ','Photo ')+(index+1));
        thumb.setAttribute('aria-current',String(index===galleryPhotoIndex));
        const thumbnail=imageNode(item,name,160);
        thumbnail.alt='';
        thumb.append(thumbnail);
        thumbs.append(thumb);
      });
      stage.append(thumbs);
    }
  }
  if (!galleryDialog.open) galleryDialog.showModal();
}
galleryDialog.addEventListener('close',() => { openGalleryProduct = null; publicGalleryBody.replaceChildren(); });

let publicProducts = null;
let publicCategories = [];
const categoryFilters = new Map();
const featuredProducts = ['tu-mascota-en-3d-desde-tu-foto','personaje-personalizado','keychain','letrero-familiar-personalizado'];
function catalogOrder(product) {
  const position = featuredProducts.indexOf(product.slug);
  return position < 0 ? featuredProducts.length : position;
}
const catalogTools = {search:'',price:'',sort:'featured'};
const priceRanges = {'0-1500':[0,1500],'1500-3000':[1500,3000],'3000-5000':[3000,5000],'5000-':[5000,Infinity]};
function plainText(text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
function matchesSearch(product) {
  const category = publicCategories.find(entry => entry.slug === product.category);
  const text = plainText(['es','en'].flatMap(lng => [product[lng].name,tidyCopy(product[lng].description),category?.[lng] || '']).join(' '));
  return plainText(catalogTools.search).split(/\s+/).every(word => text.includes(word));
}
function inPriceRange(product) {
  const range = priceRanges[catalogTools.price];
  return !range || product.price >= range[0] && product.price < range[1];
}
function buildCatalogTools(container) {
  const tools = catalogElement('div','','catalog-tools');
  const search = catalogElement('input');
  search.type = 'search';
  search.name = 'search';
  search.maxLength = 60;
  search.oninput = () => { catalogTools.search = search.value; renderCatalogCards(); };
  const price = catalogElement('select');
  price.name = 'price';
  price.onchange = () => { catalogTools.price = price.value; renderCatalogCards(); };
  const sort = catalogElement('select');
  sort.name = 'sort';
  sort.onchange = () => { catalogTools.sort = sort.value; renderCatalogCards(); };
  const count = catalogElement('p','','hint catalog-count');
  count.setAttribute('role','status');
  tools.append(search,price,sort);
  container.before(tools,count);
  return tools;
}
function labelCatalogTools(tools) {
  const {children:[search]} = tools;
  const price = tools.querySelector('[name=price]');
  const sort = tools.querySelector('[name=sort]');
  search.placeholder = localized('Buscar productos','Search products');
  search.setAttribute('aria-label',localized('Buscar productos','Search products'));
  price.setAttribute('aria-label',localized('Filtrar por precio','Filter by price'));
  price.replaceChildren(new Option(localized('Todos los precios','All prices'),''),new Option(localized('Menos de $15','Under $15'),'0-1500'),
    new Option('$15 – $29.99','1500-3000'),new Option('$30 – $49.99','3000-5000'),new Option(localized('$50 o más','$50 and up'),'5000-'));
  price.value = catalogTools.price;
  sort.setAttribute('aria-label',localized('Ordenar','Sort'));
  sort.replaceChildren(new Option(localized('Destacados','Featured'),'featured'),new Option(localized('Precio: menor a mayor','Price: low to high'),'low'),
    new Option(localized('Precio: mayor a menor','Price: high to low'),'high'),new Option(localized('Nombre: A a Z','Name: A to Z'),'name'));
  sort.value = catalogTools.sort;
}
function sortCatalog(items) {
  const name = product => product[languagePicker.value].name;
  const order = {low:(a,b) => a.price - b.price,high:(a,b) => b.price - a.price,name:(a,b) => name(a).localeCompare(name(b),languagePicker.value),
    featured:(a,b) => catalogOrder(a) - catalogOrder(b)};
  return [...items].sort(order[catalogTools.sort]);
}
function productCard(product, custom) {
  const content = product[languagePicker.value];
  const card = catalogElement('article','','gallery-card');
  const cover = chooseCover(product,custom);
  if (cover) {
    const photo = catalogButton('',()=>displayProductGallery(product,{photo:cover.id,mode:'photo'}),'product-cover-button');
    photo.setAttribute('aria-label',localized('Ampliar foto de ','Enlarge photo of ')+content.name);
    photo.append(imageNode(cover,content.name));
    card.append(photo);
  } else {
    const placeholder = catalogElement('div','','gallery-card-sample');
    placeholder.append(tienda.art(product) || catalogElement('span',localized('Sin foto','No photo'),'catalog-photo-fallback'));
    card.append(placeholder);
  }
  const body = catalogElement('div','','gallery-card-body');
  const badge = badgeText(product);
  if (badge) body.append(catalogElement('span',badge,'product-badge'));
  const title = catalogElement('h3');
  title.setAttribute('role','heading');
  title.setAttribute('aria-level','2');
  const link = catalogElement('a',content.name);
  link.href = productAddress(product.slug);
  title.append(link);
  body.append(title);
  const description = [tidyCopy(content.description),designCredit(product)].filter(Boolean).join(' ');
  if (description) body.append(catalogElement('p',description,'card-copy'));
  const bulk = product.bulkMinimum ? ' · ' + money.format(product.bulkPrice / 100) + ' ' +
    localized('desde ','from ') + product.bulkMinimum + localized(' unidades',' units') : '';
  body.append(catalogElement('p',money.format(product.price / 100) + ' USD' + bulk,'card-price'));
  const soldOut = !product.customizable && product.fulfillment === 'stock' && product.stock < 1 || product.available < 1 && product.available !== null;
  body.append(catalogElement('p',soldOut ? localized('Agotado','Out of stock') : !product.customizable && product.fulfillment === 'stock' ?
    product.stock+' '+localized('disponibles','in stock') : localized('Se fabrica bajo pedido','Made to order'),'hint'));
  const actions = catalogElement('div','','gallery-actions');
  if (product.customizable) {
    const configure = catalogButton(localized('Personalizar','Customize'),() => {},'btn');
    configure.dataset.product = product.slug;
    actions.append(configure);
  } else if (Object.hasOwn(productChoices,product.slug) || product.spec?.fields.length) {
    const choose = catalogElement('a',localized('Elegir y pedir','Choose and order'),'btn');
    choose.href = productAddress(product.slug);
    actions.append(choose);
  } else {
    const add = catalogButton(localized('Añadir al carrito','Add to cart'),() => addToCart({slug:product.slug,count:1}),'btn');
    add.disabled = soldOut;
    actions.append(add);
  }
  const details = catalogElement('a',localized('Detalles','Details'),'btn outline');
  details.href = productAddress(product.slug);
  details.setAttribute('aria-label',localized('Detalles de ','Details of ')+content.name);
  actions.append(details);
  if (product.model) actions.append(catalogButton(localized('Ver en 3D','View in 3D'),() => displayProductGallery(product,{mode:'model'})));
  body.append(actions);
  card.append(body);
  return card;
}
function renderCatalogCards() {
  if (!publicProducts) return;
  for (const view of ['catalogo','customizable-catalog']) {
    const custom = view === 'customizable-catalog';
    const container = document.querySelector('#'+view+' .product-list');
    const available = custom ? publicProducts.filter(product => product.customizable) : sortCatalog(publicProducts);
    const choices = publicCategories.filter(category => available.some(product => product.category === category.slug));
    let filter = container.parentElement.querySelector('.category-filter');
    if (!filter) {
      filter = catalogElement('select','','category-filter');
      if (custom) container.before(filter);
      else buildCatalogTools(container).firstElementChild.after(filter);
      filter.onchange = () => { categoryFilters.set(view,filter.value); renderCatalogCards(); };
    }
    filter.setAttribute('aria-label',localized('Filtrar por categoría','Filter by category'));
    filter.replaceChildren(new Option(localized('Todas las categorías','All categories'),''));
    for (const category of choices) filter.add(new Option(category[languagePicker.value],category.slug));
    filter.value = choices.some(category => category.slug === categoryFilters.get(view)) ? categoryFilters.get(view) : '';
    filter.hidden = !choices.length || !custom && location.pathname.startsWith('/collections/');
    const visible = available.filter(product => (!filter.value || tienda.inCategory(product,filter.value)) && (custom || matchesSearch(product) && inPriceRange(product)));
    if (!custom) {
      labelCatalogTools(container.parentElement.querySelector('.catalog-tools'));
      container.parentElement.querySelector('.catalog-count').textContent = visible.length + localized(visible.length === 1 ? ' producto' : ' productos',visible.length === 1 ? ' product' : ' products');
    }
    container.classList.remove('is-preview');
    if (!visible.length) {
      const empty = catalogElement('p',localized('No encontramos productos con esos filtros.','No products match those filters.'));
      container.replaceChildren(empty,...(custom ? [] : [catalogButton(localized('Quitar filtros','Clear filters'),() => {
        Object.assign(catalogTools,{search:'',price:''});
        container.parentElement.querySelector('[name=search]').value = '';
        categoryFilters.delete(view);
        renderCatalogCards();
      })]));
      continue;
    }
    container.replaceChildren(...visible.map(product => productCard(product,custom)));
  }
}
async function refreshPublicCatalog() {
  const [{products:published,categories}] = await Promise.all([server.call('catalog'),tienda.load()]);
  const items = tienda.merge(published);
  publicProducts = items;

  publicCategories = categories;
  const previousSample = products[current].sample;
  const keys = new Set(items.filter(product => product.customizable).map(product => product.slug));
  if (!keys.has(current)) showCustomizableCatalog();
  for (const key of Object.keys(products)) {
    if (key !== current && !keys.has(key)) delete products[key];
  }
  for (const product of items) {
    products[product.slug] = {
      mode:product.mode, name:product.es.name, copy:{es:product.es,en:product.en}, sample:product.sample, shape:product.shape,
      label:product.shape === 'plate' ? 'Texto para tu placa' : 'Nombre para tu llavero',
      unitPrice:count => product.bulkMinimum && count >= product.bulkMinimum ? product.bulkPrice : product.price,
    };
  }
  if (keys.has(current)) {
    if (design.value === previousSample) design.value = products[current].sample;
    renderSelectedProduct();
  }
  renderCatalogCards();
  document.dispatchEvent(new Event('store-catalog-change'));
}

const productEditor = catalogElement('section','','home-editor');
productEditor.id = 'product-management';
const managementBody = catalogElement('div');
const managementStatus = catalogElement('p');
managementStatus.setAttribute('role','status');
productEditor.append(managementBody,managementStatus);
document.getElementById('panel-demo').append(productEditor);
let adminProducts = [];
let adminCategories = [];
let selection = null;
let editingCustomizable = true;
const productSelections = new Map();
let managementOpen = false;
let galleryPanel;
let productForm;
let busy = false;

function labeledInput(label, name, value, opts = {}) {
  const wrapper = catalogElement('label',label);
  const input = document.createElement(opts.multiline ? 'textarea' : 'input');
  input.name = name;
  if (!opts.multiline) input.type = opts.type || 'text';
  if (input.type === 'checkbox') input.checked = Boolean(value);
  else if (input.type !== 'file') input.value = value ?? '';
  if (opts.required) input.required = true;
  if (opts.limit) input.maxLength = opts.limit;
  if (opts.readOnly) input.readOnly = true;
  if (opts.pattern) input.pattern = opts.pattern;
  if (opts.accept) input.accept = opts.accept;
  if (opts.min !== undefined) input.min = opts.min;
  if (opts.max !== undefined) input.max = opts.max;
  if (opts.step) input.step = opts.step;
  wrapper.append(input);
  return wrapper;
}
const imageTypes = 'image/png,image/jpeg,image/webp,image/gif';
function createPhotoForm(label, product, photo) {
  const form = catalogElement('form');
  form.append(labeledInput(label,'file','',{type:'file',accept:imageTypes,required:true}));
  const submit = catalogElement('button',label,'btn outline');
  form.append(submit);
  form.addEventListener('submit',event => {
    event.preventDefault();
    const data = new FormData(form);
    editProductGallery(product.slug,photo ? 'replace' : 'upload',photo?.id,{file:data.get('file')});
  });
  return form;
}

function renderProductGallery(product) {
  galleryPanel.replaceChildren(catalogElement('h4',localized('Galería y portadas','Gallery and covers')));
  if (!product) {
    galleryPanel.append(catalogElement('p',localized('Guarda el producto para subir fotos.','Save the product to upload photos.')));
    return;
  }
  const modelPanel = catalogElement('section','','product-model-editor');
  modelPanel.append(catalogElement('h4',localized('Modelo 3D del producto','Product 3D model')),
    catalogElement('p',localized('Sube un GLB de hasta 2 MB con geometría y texturas incluidas.','Upload a GLB up to 2 MB with embedded geometry and textures.'),'hint'));
  const modelForm = catalogElement('form');
  modelForm.append(labeledInput(localized('Archivo GLB','GLB file'),'file','',{type:'file',accept:'.glb,model/gltf-binary',required:true}),
    catalogElement('button',product.model ? localized('Reemplazar modelo','Replace model') : localized('Subir modelo','Upload model'),'btn outline'));
  modelForm.addEventListener('submit',event=>{
    event.preventDefault();
    const file=new FormData(modelForm).get('file');
    runManagement('model-edit',{slug:product.slug,operation:'upload',file},()=>{
      if(selection===product.slug)renderProductGallery(adminProducts.find(item=>item.slug===product.slug));
    });
  });
  modelPanel.append(modelForm);
  if(product.model) {
    modelPanel.append(catalogElement('p',product.model.name),
      catalogButton(localized('Previsualizar modelo','Preview model'),()=>displayProductGallery(product,{mode:'model'})),
      catalogButton(localized('Quitar modelo','Remove model'),()=>{
        if(!confirm(localized('¿Quitar el modelo 3D?','Remove the 3D model?')))return;
        runManagement('model-edit',{slug:product.slug,operation:'delete'},()=>{
          if(selection===product.slug)renderProductGallery(adminProducts.find(item=>item.slug===product.slug));
        });
      }));
  }
  galleryPanel.append(modelPanel);
  const limits = localized('Hasta 6 imágenes de 2 MB cada una.','Up to 6 images at 2 MB each.');
  const covers = localized('Personalizar usa la portada del catálogo si no eliges otra.','Customize uses the catalog cover unless you choose a different one.');
  galleryPanel.append(catalogElement('p',product.customizable ? limits + ' ' + covers : limits));
  if (product.images.length < 6) galleryPanel.append(createPhotoForm(localized('Subir foto','Upload photo'),product));
  const grid = catalogElement('div','','gallery-grid');
  for (const [index,photo] of product.images.entries()) {
    const row = catalogElement('article','','gallery-card gallery-admin-card');
    row.append(imageNode(photo,product[languagePicker.value].name));
    const catalog = chooseCover(product,false)?.id === photo.id;
    const custom = product.customizable && chooseCover(product,true)?.id === photo.id;
    const coverStatus = [catalog && localized('Portada del catálogo','Catalog cover'), custom && localized('Portada de Personalizar','Customize cover')].filter(Boolean);
    if (coverStatus.length) row.append(catalogElement('p',coverStatus.join(' · '),'hint'));
    const controls = catalogElement('div','','gallery-actions');
    const control = (text, op, payload) => catalogButton(text,() => editProductGallery(product.slug,op,photo.id,payload));
    if (index > 0) controls.append(control(localized('Subir posición','Move earlier'),'move',{direction:'up'}));
    if (index < product.images.length - 1) controls.append(control(localized('Bajar posición','Move later'),'move',{direction:'down'}));
    controls.append(control(localized('Usar en Catálogo','Use in Catalog'),'catalogCover'));
    if (product.customizable) controls.append(control(localized('Usar en Personalizar','Use in Customize'),'customizeCover'));
    controls.append(catalogButton(localized('Quitar foto','Remove photo'),() => {
        if (confirm(localized('¿Quitar esta foto de la galería?','Remove this photo from the gallery?'))) editProductGallery(product.slug,'delete',photo.id);
    }));
    const alt = catalogElement('form');
    alt.append(labeledInput(localized('Texto alternativo (ES)','Alt text (ES)'),'es',photo.es,{limit:150}),
      labeledInput(localized('Texto alternativo (EN)','Alt text (EN)'),'en',photo.en,{limit:150}),
      catalogElement('button',localized('Guardar texto','Save alt text'),'btn outline'));
    alt.addEventListener('submit',event => {
      event.preventDefault();
      editProductGallery(product.slug,'alt',photo.id,Object.fromEntries(new FormData(alt)));
    });
    row.append(controls,alt,createPhotoForm(localized('Reemplazar foto','Replace photo'),product,photo));
    grid.append(row);
  }
  galleryPanel.append(grid);
}

async function runManagement(action, values, onSaved, feedback = managementStatus) {
  if (busy || !managementOpen) return;
  busy = true;
  feedback.textContent = localized('Guardando…','Saving…');
  try {
    await server.call(action,values);
    const {products:items,categories} = await server.call('admin-catalog');
    if (!managementOpen) return;
    adminProducts = items;
    adminCategories = categories;
    onSaved();
    feedback.textContent = localized('Cambios guardados.','Changes saved.');
    await refreshPublicCatalog();
  } catch (error) {
    if (managementOpen) feedback.textContent = server.error(error);
  } finally {
    busy = false;
  }
}
function editProductGallery(slug, operation, id, extra) {
  runManagement('gallery-edit',{slug,operation,id,...extra},() => {
    if (selection === slug) renderProductGallery(adminProducts.find(item => item.slug === slug));
  });
}

function selectProductType(customizable) {
  if (editingCustomizable === customizable) return;
  productSelections.set(editingCustomizable,selection);
  editingCustomizable = customizable;
  selection = productSelections.get(customizable) ?? null;
  managementStatus.textContent = '';
  if (managementOpen) drawManagement();
}

function drawManagement(draft) {
  const type = editingCustomizable;
  const heading = catalogElement('h3',type
    ? localized('Productos personalizables','Customizable products')
    : localized('Productos listos','Ready-made products'));
  const guidance = catalogElement('p',type
    ? localized('El cliente puede cambiar el texto y los colores antes de solicitar la pieza.','Customers can change the text and colors before requesting an item.')
    : localized('Estas piezas se publican en Catálogo y se ofrecen tal como aparecen en sus fotos.','These items appear in Catalog and are offered as pictured.'));
  const entries = adminProducts.filter(item => item.customizable === type);
  const list = catalogElement('select');
  list.setAttribute('aria-label',localized('Elegir producto','Choose product'));
  list.add(new Option(localized('Nuevo producto','New product'),''));
  for (const product of entries) list.add(new Option(product[languagePicker.value].name,product.slug));
  list.value = selection || '';
  list.onchange = () => {
    selection = list.value || null;
    managementStatus.textContent = '';
    drawManagement();
  };
  productForm = catalogElement('form');
  productForm.className = 'catalog-product-form';
  const product = entries.find(item => item.slug === selection);
  const value = (name, fallback) => draft?.get(name) ?? fallback;
  const grid = catalogElement('div','','row');
  grid.append(labeledInput(localized('Identificador','Identifier'),'slug',value('slug',product?.slug),
    {required:true,readOnly:Boolean(product),limit:40,pattern:'[a-z0-9][a-z0-9\\-]{0,39}'}));
  const categoryLabel = catalogElement('label',localized('Categoría','Category'));
  const category = catalogElement('select');
  category.name = 'category';
  category.required = true;
  category.add(new Option(localized('Selecciona una categoría','Select a category'),''));
  for (const entry of adminCategories) category.add(new Option(entry[languagePicker.value],entry.slug));
  category.value = value('category',product?.category || '');
  categoryLabel.append(category);
  grid.append(categoryLabel);
  for (const lng of ['es','en']) {
    const copy = product?.[lng] || {};
    grid.append(labeledInput(localized('Nombre','Name')+' ('+lng.toUpperCase()+')',lng+'name',value(lng+'name',copy.name),{required:true,limit:100}));
    grid.append(labeledInput(localized('Descripción','Description')+' ('+lng.toUpperCase()+')',lng+'description',value(lng+'description',copy.description),{multiline:true,limit:300}));
    grid.append(labeledInput(localized('Etiqueta','Badge')+' ('+lng.toUpperCase()+')',lng+'badge',value(lng+'badge',copy.badge),{limit:28}));
  }
  const numeric = (name,label,fallback,min,max,step) => labeledInput(label,name,value(name,fallback),{required:true,type:'number',min,max,step});
  grid.append(numeric('price',localized('Precio unitario en USD','Unit price in USD'),product ? product.price/100 : 0,0.01,100000,'0.01'),
    numeric('bulkMinimum',localized('Cantidad mínima para precio por lote (0 para desactivar)','Bulk price minimum quantity (0 to disable)'),product?.bulkMinimum||0,0,200,1),
    numeric('bulkPrice',localized('Precio unitario por lote en USD','Bulk unit price in USD'),(product?.bulkPrice||0)/100,0,100000,'0.01'));
  const shapeLabel = catalogElement('label',localized('Plantilla 3D','3D template'));
  const shape = catalogElement('select');
  shape.name = 'shape';
  shape.add(new Option(localized('Llavero','Keychain'),'keychain'));
  shape.add(new Option(localized('Placa','Nameplate'),'plate'));
  shape.value = value('shape',product?.shape || 'keychain');
  shapeLabel.append(shape);
  if (type) grid.append(
    labeledInput(localized('Texto de ejemplo en 3D','Sample 3D text'),'sample',value('sample',product?.sample || 'LUNA'),{required:true,limit:12}),
    shapeLabel
  );
  const availability = catalogElement('label',localized('Disponibilidad','Availability'));
  const fulfillment = catalogElement('select');
  fulfillment.name = 'fulfillment';
  fulfillment.add(new Option(localized('Bajo pedido','Made to order'),'made'));
  fulfillment.add(new Option(localized('En inventario','In stock'),'stock'));
  fulfillment.value = value('fulfillment',product?.fulfillment || 'made');
  availability.append(fulfillment);
  const stock = numeric('stock',localized('Unidades disponibles','Units in stock'),product?.stock || 0,0,1000000,1);
  function showStock() { stock.hidden = fulfillment.value !== 'stock'; }
  fulfillment.onchange = showStock;
  showStock();
  if (!type) grid.append(availability,stock);
  grid.append(labeledInput(localized('Publicar en Catálogo','Publish in Catalog'),'visible',draft ? draft.has('visible') : product?.visible ?? false,{type:'checkbox'}));
  productForm.append(grid,catalogElement('button',localized('Guardar producto','Save product'),'btn'));
  productForm.addEventListener('submit',event => {
    event.preventDefault();
    const data = new FormData(productForm);
    const slug = data.get('slug');
    const details = {price:Math.round(Number(data.get('price'))*100),bulkPrice:Math.round(Number(data.get('bulkPrice'))*100),
      bulkMinimum:Number(data.get('bulkMinimum')),shape:data.get('shape') ?? product?.shape ?? 'plate',
      sample:data.get('sample') ?? product?.sample ?? 'DREAMS 3D'};
    for (const lng of ['es','en']) details[lng] = Object.fromEntries(['name','description','badge'].map(key => [key,data.get(lng+key)]));
    runManagement('product-save',{slug,category:data.get('category'),details:JSON.stringify(details),visible:data.has('visible') ? '1' : '0',
      fulfillment:data.get('fulfillment') ?? 'made',stock:data.get('stock') ?? 0,
      preserveStock:product && data.get('stock') !== null && Number(data.get('stock')) === product.stock ? '1' : '0',
      customizable:type ? '1' : '0',create:product ? '0' : '1'},() => {
      productSelections.set(type,slug);
      if (editingCustomizable === type) {
        selection = slug;
        drawManagement();
      }
    });
  });
  galleryPanel = catalogElement('div','','gallery-management');
  managementBody.replaceChildren(heading,guidance,list,productForm,galleryPanel);
  renderProductGallery(product);
}

const categoryEditor = catalogElement('section','','home-editor');
categoryEditor.id = 'category-management';
const categoryBody = catalogElement('div');
const categoryStatus = catalogElement('p');
categoryStatus.setAttribute('role','status');
categoryEditor.append(categoryBody,categoryStatus);
document.getElementById('panel-demo').append(categoryEditor);
let selectedCategory = '';
let categoryForm;

function drawCategoryManagement(draft) {
  const heading = catalogElement('h3',localized('Categorías','Categories'));
  const picker = catalogElement('select');
  picker.setAttribute('aria-label',localized('Elegir categoría','Choose category'));
  picker.add(new Option(localized('Nueva categoría','New category'),''));
  for (const item of adminCategories) picker.add(new Option(item[languagePicker.value],item.slug));
  picker.value = selectedCategory;
  picker.onchange = () => {
    selectedCategory = picker.value;
    categoryStatus.textContent = '';
    drawCategoryManagement();
  };
  const item = adminCategories.find(category => category.slug === selectedCategory);
  categoryForm = catalogElement('form','','catalog-product-form');
  categoryForm.append(
    labeledInput(localized('Identificador','Identifier'),'slug',draft?.get('slug') ?? item?.slug,
      {required:true,readOnly:Boolean(item),limit:40,pattern:'[a-z0-9][a-z0-9\\-]{0,39}'}),
    labeledInput(localized('Nombre (ES)','Name (ES)'),'es',draft?.get('es') ?? item?.es,{required:true,limit:100}),
    labeledInput(localized('Nombre (EN)','Name (EN)'),'en',draft?.get('en') ?? item?.en,{required:true,limit:100}),
    catalogElement('button',localized('Guardar categoría','Save category'),'btn')
  );
  categoryForm.addEventListener('submit',event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(categoryForm));
    runManagement('category-save',{...form,create:item ? '0' : '1'},() => {
      selectedCategory = form.slug;
      drawCategoryManagement();
      if (productForm) drawManagement(new FormData(productForm));
    },categoryStatus);
  });
  categoryBody.replaceChildren(heading,picker,categoryForm);
}

document.addEventListener('store-admin-change',async event => {
  managementOpen = event.detail;
  managementStatus.textContent = '';
  if (!managementOpen) {
    adminProducts = [];
    adminCategories = [];
    selection = null;
    productSelections.clear();
    managementBody.replaceChildren();
    selectedCategory = '';
    categoryBody.replaceChildren();
    categoryStatus.textContent = '';
    return;
  }
  try {
    const {products:items,categories} = await server.call('admin-catalog');
    if (!managementOpen) return;
    adminProducts = items;
    adminCategories = categories;
    selection = items.find(item => item.customizable === editingCustomizable)?.slug || null;
    drawManagement();
    drawCategoryManagement();
  } catch (error) {
    if (managementOpen) managementStatus.textContent = server.error(error);
  }
});
document.addEventListener('store-language-change',() => {
  renderCatalogCards();
  if (openGalleryProduct) displayProductGallery(openGalleryProduct);
  if (managementOpen && productForm) drawManagement(new FormData(productForm));
  if (managementOpen && categoryForm) drawCategoryManagement(new FormData(categoryForm));
});
