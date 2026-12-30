'use strict';

const homeKey = 'forma3d-demo-home-v1';
const socialNetworks = {instagram:'Instagram', facebook:'Facebook', tiktok:'TikTok', youtube:'YouTube'};

function refreshBrandCopy(content) {
  for (const section of [content, ...(content.slides || [])]) {
    for (const language of ['es','en']) {
      const copy = section[language];
      if (!copy) continue;
      for (const [key, value] of Object.entries(copy)) {
        if (typeof value === 'string') copy[key] = value.replace(/\bforma[ -]3d\b/gi, 'Dreams 3D Makers');
      }
      if (copy.mark === 'F3') copy.mark = 'D3';
    }
  }
  return content;
}
const homeFields = {
  brand:['Nombre de la tienda','Store name'],
  mark:['Sigla del logotipo','Logo initials'],
  navHome:['Menú de Inicio','Home menu'],
  navCustomize:['Menú de Personalizar','Customize menu'],
  navCatalog:['Menú de Catálogo','Catalog menu'],
  navCustom:['Menú de Diseño personalizado','Custom design menu'],
  catalogEyebrow:['Antetítulo del catálogo','Catalog eyebrow'],
  catalogTitle:['Título del catálogo','Catalog title'],
  catalogText:['Descripción del catálogo','Catalog description'],
  personalizeEyebrow:['Antetítulo de Personalizar','Customize eyebrow'],
  personalizeTitle:['Título de Personalizar','Customize title'],
  personalizeText:['Descripción de Personalizar','Customize description'],
  footer:['Pie de página','Footer'],
  footerShipping:['Texto de envíos del pie de página','Footer shipping text'],
  footerExplore:['Título de navegación del pie de página','Footer navigation heading'],
  footerFollow:['Título de redes del pie de página','Footer social heading'],
  banner:['Aviso de promoción (opcional)','Promotional banner (optional)'],
  intro:['Texto sobre el título','Text above the headline'],
  headline:['Primera línea del título','First headline line'],
  accent:['Segunda línea del título','Second headline line'],
  description:['Descripción','Description'],
  catalogButton:['Botón de catálogo','Catalog button'],
  customButton:['Botón de proyecto a medida','Custom project button'],
  caption:['Crédito o descripción del video','Video credit or description'],
  customizerTitle:['Título del configurador','Customizer title'],
  customizerText:['Descripción del configurador','Customizer description'],
  customizerButton:['Botón del configurador','Customizer button'],
  projectTitle:['Título de proyectos a medida','Custom projects title'],
  projectText:['Descripción de proyectos a medida','Custom projects description'],
  projectButton:['Botón de solicitud','Request button'],
  requestIntro:['Texto sobre el formulario','Text above the form'],
  requestTitle:['Título del formulario','Form title'],
  requestText:['Descripción del formulario','Form description'],
  requestTipsText:['Detalles sugeridos para la solicitud','Suggested request details'],
};
const slideKeys = ['intro','headline','accent','description','catalogButton','customButton'];
const slideLimit = 8;
const animationLibrary = {
  vase:['Impresión 3D · Florero','3D print · Vase'],
  gear:['Impresión 3D · Engranaje','3D print · Gear'],
  token:['Impresión 3D · Medallón','3D print · Token'],
  timelapse:['Video real · Timelapse de impresión','Real footage · Print timelapse'],
  none:['Sin animación','No animation'],
};
const hero = document.querySelector('.home-heading');
const heroContent = hero.querySelector('.hero-slide');
const heroBackground = hero.querySelector('.slide-background');
const draftMedia = new WeakMap();
const slideControls = hero.querySelector('.slide-controls');
const slideDots = slideControls.querySelector('.slide-dots');
const heroMotion = hero.querySelector('.print-motion');
const heroFootage = hero.querySelector('.print-footage');
const slideCounter = slideControls.querySelector('output');
const reduceSlideMotion = matchMedia('(prefers-reduced-motion: reduce)');
let slideIndex = 0;
let slideTimer;
let slidesPaused = reduceSlideMotion.matches;
let slidesHovered = false;
Object.assign(english, {
  'Recogida en Stoughton, WI. El envío se cotiza con tu pedido.':'Pickup in Stoughton, WI. Shipping quoted with your order.',
  'Explora':'Explore',
  'Síguenos':'Follow us',
  'Timelapse de muestra · Wendigovan Studio':'Sample timelapse · Wendigovan Studio',
  'Abrir video original':'Open original video',
  'Reproducir timelapse':'Play timelapse',
  'Editar página de Inicio':'Edit homepage',
  'Contenido de la tienda':'Store content',
  'Guardar contenido':'Save content',
  'Color de acento':'Accent color',
  'Marca y navegación':'Brand and navigation',
  'Textos del catálogo':'Catalog text',
  'Inicio y timelapse':'Home and timelapse',
  'Formulario a medida':'Custom request form',
  'Los cambios guardados se publican en la tienda.':'Saved changes are published to the store.',
  'Los cambios se guardan en este navegador.':'Changes are saved in this browser.',
  'Enlace del timelapse (YouTube o MP4 HTTPS)':'Timelapse link (YouTube or HTTPS MP4)',
  'Guardar Inicio':'Save homepage',
  'Restaurar ejemplo':'Restore sample',
  'Cambios guardados.':'Changes saved.',
  'Ejemplo restaurado.':'Sample restored.',
  'Usa un enlace válido de YouTube o un MP4 con HTTPS.':'Use a valid YouTube link or an HTTPS MP4.',
  'No se pudo guardar el cambio.':'The change could not be saved.',
});
const editableHome = [...document.querySelectorAll('[data-home]')];
const defaultVideo = 'https://www.youtube.com/watch?v=IbH26Drg47Y';
const defaults = {url: defaultVideo, theme:'#dcfc71', es:{}, en:{}};
for (const element of editableHome) {
  const key = element.dataset.home;
  const text = element.textContent;
  defaults.es[key] = text;
  defaults.en[key] = english[text] || text;
}

let home = defaults;
let logoDraft = {};
let logoPreviewUrl;
function defaultSlide(content) {
  return Object.fromEntries(['es','en'].map(language => [language,
    Object.fromEntries(slideKeys.map(key => [key,content[language][key]]))]));
}
function currentSlides() {
  return home.slides?.length ? home.slides : [defaultSlide(home)];
}
// The homepage shows three slides at most. A slide waits while its collection is empty or its license is pending.
const shownSlides = 3;
const heldCollections = ['/collections/magical-collection'];
function visibleSlides() {
  const all = currentSlides();
  if (all.length <= shownSlides) return all;
  const ready = all.filter(slide => {
    const link = slideLink(slide);
    if (heldCollections.includes(link)) return false;
    const collection = link.match(/^\/collections\/([^/?#]+)/)?.[1];
    return !collection || typeof publicProducts !== 'undefined' && publicProducts?.some(product => product.category === collection);
  });
  const season = ready.filter(slide => slideLink(slide) === '/collections/san-valentin');
  return [...season,...ready.filter(slide => !season.includes(slide))].slice(0,shownSlides);
}
try {
  const saved = server ? null : JSON.parse(localStorage.getItem(homeKey) || 'null');
  if (saved && readVideo(saved.url)) home = refreshBrandCopy({...defaults, ...saved, es:{...defaults.es,...saved.es}, en:{...defaults.en,...saved.en}});
} catch {}

const editor = document.createElement('form');
editor.className = 'home-editor';
editor.id = 'home-editor';
const editorStatus = document.createElement('p');
editorStatus.setAttribute('role','status');
const slideStatus = document.createElement('p');
slideStatus.setAttribute('role','status');
let editorMessage = '';
let editorDirty = false;

function editorText(tag, source) {
  const element = document.createElement(tag);
  element.textContent = translate(source);
  return element;
}

function slideText(es,en) {
  return languagePicker.value === 'en' ? en : es;
}

function readSlideFields(form) {
  return [...editor.querySelectorAll('.slide-draft')].map((item, index) => ({
    ...Object.fromEntries(['es','en'].map(language => [language,
      Object.fromEntries(slideKeys.map(key => [key,String(form.get('slide-' + index + '-' + language + '-' + key) ?? '')]))])),
    ...draftMedia.get(item),
  }));
}

function slideImageUrl(image, width = 1600) {
  return '/shop-image.php?kind=slide&id=' + encodeURIComponent(image) + '&w=' + width;
}

function slideshowEditor(drafts) {
  const group = document.createElement('fieldset');
  group.className = 'editor-group';
  const title = document.createElement('legend');
  title.textContent = slideText('Diapositivas de Inicio','Homepage slides');
  const hint = document.createElement('p');
  hint.textContent = slideText('Inicio muestra tres como máximo, en este orden. No salen las de colecciones vacías ni con licencia pendiente. Usa Actualizar diapositivas para publicar los cambios.','The homepage shows three at most, in this order. Slides for empty collections or pending licenses are left out. Select Update slides to publish changes.');
  const list = document.createElement('div');
  list.className = 'slide-drafts';
  function control(es,en,action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn outline';
    button.textContent = slideText(es,en);
    button.onclick = action;
    return button;
  }
  function update(action, focusIndex) {
    const current = readSlideFields(new FormData(editor));
    action(current);
    editorDirty = true;
    draw(current);
    list.children[focusIndex]?.querySelector('summary').focus();
  }
  const add = control('Agregar diapositiva','Add slide',() => {
    const index = list.children.length;
    update(current => current.push(Object.fromEntries(['es','en'].map(language => [language,
      {...defaults[language],headline:'',accent:'',description:''}]))),index);
    const created = list.lastElementChild;
    created.open = true;
    created.querySelector('[name$="-headline"]').focus();
  });
  function draw(items) {
    list.replaceChildren();
    items.forEach((item,index) => {
      const details = document.createElement('details');
      details.className = 'slide-draft';
      details.open = items.length === 1;
      const summary = document.createElement('summary');
      summary.textContent = (slideText('Diapositiva','Slide') + ' ' + (index + 1)) +
        (item[languagePicker.value].headline ? ' · ' + item[languagePicker.value].headline : '');
      const fields = document.createElement('div');
      fields.className = 'row';
      for (const key of slideKeys) {
        for (const lang of ['es','en']) {
          const label = document.createElement('label');
          label.textContent = slideText(...homeFields[key]) + ' · ' + lang.toUpperCase();
          const input = document.createElement(key === 'description' ? 'textarea' : 'input');
          input.name = 'slide-' + index + '-' + lang + '-' + key;
          input.lang = lang;
          input.required = ['headline','description','catalogButton','customButton'].includes(key);
          input.maxLength = key === 'description' ? 450 : 96;
          input.value = item[lang][key];
          input.addEventListener('invalid',() => { details.open = true; });
          label.append(input);
          fields.append(label);
        }
      }
      const actions = document.createElement('div');
      actions.className = 'actions';
      if (index > 0) actions.append(control('Subir','Move up',() => update(current => {
        [current[index - 1],current[index]] = [current[index],current[index - 1]];
      },index - 1)));
      if (index < items.length - 1) actions.append(control('Bajar','Move down',() => update(current => {
        [current[index],current[index + 1]] = [current[index + 1],current[index]];
      },index + 1)));
      if (items.length > 1) actions.append(control('Quitar diapositiva','Remove slide',() => {
        if (confirm(slideText('¿Quitar esta diapositiva?','Remove this slide?'))) {
          update(current => current.splice(index,1),Math.min(index,items.length - 2));
        }
      }));
      const media = {animation:item.animation ?? 'vase', link:slideLink(item), ...(item.video ? {video:item.video} : {}), ...(item.image ? {image:item.image} : {}), ...(item.file ? {file:item.file} : {})};
      draftMedia.set(details,media);
      const imageOptions = document.createElement('div');
      imageOptions.className = 'slide-image-options';
      const imageLabel = document.createElement('label');
      imageLabel.textContent = slideText('Imagen de fondo (opcional)','Background image (optional)');
      const imageInput = document.createElement('input');
      imageInput.type = 'file';
      imageInput.accept = 'image/jpeg,image/png,image/webp';
      imageLabel.append(imageInput);
      const guidance = document.createElement('p');
      guidance.className = 'hint';
      guidance.textContent = slideText('Recomendado: 1920 × 720 px. JPG, PNG o WebP, hasta 2 MB.','Recommended: 1920 × 720 px. JPG, PNG or WebP, up to 2 MB.');
      const selectedImage = document.createElement('p');
      selectedImage.className = 'hint';
      const preview = document.createElement('img');
      preview.className = 'slide-image-preview';
      preview.alt = slideText('Vista previa del fondo','Background preview');
      const clear = control('Quitar imagen','Remove image',() => {
        delete media.image;
        delete media.file;
        imageInput.value = '';
        editorDirty = true;
        renderMedia();
      });
      function renderMedia() {
        preview.hidden = !media.image || Boolean(media.file);
        if (!preview.hidden) preview.src = slideImageUrl(media.image);
        else preview.removeAttribute('src');
        clear.hidden = !media.image && !media.file;
        selectedImage.textContent = media.file?.name || '';
      }
      imageInput.onchange = () => {
        const file = imageInput.files[0];
        if (!file) return;
        if (file.size > 2097152 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
          alert(slideText('Selecciona un JPG, PNG o WebP de hasta 2 MB.','Choose a JPG, PNG or WebP up to 2 MB.'));
          imageInput.value = '';
          return;
        }
        media.file = file;
        editorDirty = true;
        renderMedia();
      };
      renderMedia();
      imageOptions.append(imageLabel,guidance,selectedImage,preview,clear);
      const linkLabel = document.createElement('label');
      linkLabel.textContent = slideText('A dónde lleva el botón principal','Where the main button leads');
      const linkPicker = document.createElement('select');
      const destinations = [['/#catalogo',slideText('Todo el catálogo','Full catalog')],['/#personalizar',slideText('Personalizar','Customize')],
        ['/#a-medida',slideText('Proyecto a medida','Custom project')],
        ...(typeof publicCategories === 'undefined' ? [] : publicCategories).map(entry => ['/collections/' + entry.slug,slideText('Colección: ','Collection: ') + entry[languagePicker.value]]),
        ...(typeof publicProducts === 'undefined' || !publicProducts ? [] : publicProducts).map(product => ['/products/' + product.slug,slideText('Producto: ','Product: ') + product[languagePicker.value].name])];
      if (!destinations.some(([value]) => value === media.link)) destinations.push([media.link,media.link]);
      for (const [value,label] of destinations) linkPicker.add(new Option(label,value));
      linkPicker.value = media.link;
      linkPicker.onchange = () => { media.link = linkPicker.value; editorDirty = true; };
      linkLabel.append(linkPicker);
      const animation = document.createElement('label');
      animation.textContent = slideText('Animación de esta diapositiva','Animation for this slide');
      const animationPicker = document.createElement('select');
      for (const [id,labels] of Object.entries(animationLibrary)) animationPicker.add(new Option(slideText(...labels),id));
      animationPicker.value = media.animation;
      animation.append(animationPicker);
      const videoLabel = document.createElement('label');
      videoLabel.textContent = slideText('Enlace del timelapse de esta diapositiva','Timelapse link for this slide');
      const videoInput = document.createElement('input');
      videoInput.type = 'url';
      videoInput.maxLength = 2048;
      videoInput.placeholder = 'https://…';
      videoInput.value = media.video ?? '';
      videoInput.oninput = () => { media.video = videoInput.value.trim(); };
      videoLabel.append(videoInput);
      const videoHint = document.createElement('span');
      videoHint.className = 'hint';
      videoHint.textContent = slideText('Pega un enlace de YouTube o un MP4 por HTTPS. Si lo dejas vacío, se usa el video general de Inicio.','Paste a YouTube link or an HTTPS MP4 URL. Leave blank to use the homepage video.');
      videoLabel.append(videoHint);
      function updateVideoVisibility() {
        videoLabel.hidden = media.animation !== 'timelapse';
        videoInput.disabled = videoLabel.hidden;
      }
      animationPicker.onchange = () => { media.animation = animationPicker.value; editorDirty = true; updateVideoVisibility(); };
      updateVideoVisibility();
      details.append(summary,fields,linkLabel,imageOptions,animation,videoLabel,actions);
      list.append(details);
    });
    add.disabled = items.length >= slideLimit;
  }
  draw(drafts);
  const updateButton = document.createElement('button');
  updateButton.type = 'submit';
  updateButton.value = 'slides';
  updateButton.className = 'btn';
  updateButton.formNoValidate = true;
  updateButton.textContent = slideText('Actualizar diapositivas','Update slides');
  const buttons = document.createElement('div');
  buttons.className = 'actions';
  buttons.append(add,updateButton);
  group.append(title,hint,list,buttons,slideStatus);
  return group;
}

function buildEditor(previous, publishedSlides, savedLogo) {
  if (savedLogo !== undefined || !previous) logoDraft = {key:savedLogo !== undefined ? savedLogo : home.logo};
  const isEnglish = languagePicker.value === 'en';
  const title = editorText('h3','Contenido de la tienda');
  const hint = editorText('p','Los cambios guardados se publican en la tienda.');
  const videoLabel = editorText('label','Enlace del timelapse (YouTube o MP4 HTTPS)');
  const url = document.createElement('input');
  url.name = 'url';
  url.type = 'url';
  url.required = true;
  url.value = previous?.get('url') ?? home.url;
  videoLabel.append(url);
  const colorLabel = editorText('label','Color de acento');
  const color = document.createElement('input');
  color.type = 'color';
  color.name = 'theme';
  color.value = previous?.get('theme') ?? home.theme;
  colorLabel.append(color);
  const groups = ['Marca y navegación','Textos del catálogo','Inicio y timelapse','Formulario a medida'].map(source => {
    const group = document.createElement('fieldset');
    group.className = 'editor-group';
    const fields = document.createElement('div');
    fields.className = 'row';
    group.append(editorText('legend',source),fields);
    return group;
  });
  groups[0].lastElementChild.append(colorLabel);
  const logoPanel = document.createElement('div');
  logoPanel.className = 'brand-logo-editor';
  const logoLabel = document.createElement('label');
  logoLabel.textContent = slideText('Logo de la tienda','Store logo');
  const logoInput = document.createElement('input');
  logoInput.type = 'file';
  logoInput.accept = 'image/png,image/webp,image/jpeg';
  logoLabel.append(logoInput);
  const logoHint = document.createElement('p');
  logoHint.className = 'hint';
  logoHint.textContent = slideText('PNG, WebP o JPG de hasta 2 MB. Usa fondo transparente si lo tienes.','PNG, WebP or JPG up to 2 MB. Use a transparent background if available.');
  const logoPreview = document.createElement('img');
  logoPreview.alt = slideText('Vista previa del logo','Logo preview');
  const removeLogo = document.createElement('button');
  removeLogo.type = 'button';
  removeLogo.className = 'btn outline';
  removeLogo.textContent = slideText('Quitar logo','Remove logo');
  function updateLogoPreview() {
    if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    logoPreviewUrl = logoDraft.file ? URL.createObjectURL(logoDraft.file) : null;
    logoPreview.hidden = !logoPreviewUrl && !logoDraft.key;
    if (logoPreview.hidden) logoPreview.removeAttribute('src');
    else logoPreview.src = logoPreviewUrl || slideImageUrl(logoDraft.key,480);
    removeLogo.hidden = logoPreview.hidden;
  }
  logoInput.onchange = () => {
    const file = logoInput.files[0];
    if (!file) return;
    if (file.size > 2097152 || !['image/png','image/webp','image/jpeg'].includes(file.type)) {
      logoInput.value = '';
      alert(slideText('Selecciona un PNG, WebP o JPG de hasta 2 MB.','Choose a PNG, WebP or JPG up to 2 MB.'));
      return;
    }
    logoDraft.file = file;
    editorDirty = true;
    updateLogoPreview();
  };
  removeLogo.onclick = () => {
    logoDraft = {};
    logoInput.value = '';
    editorDirty = true;
    updateLogoPreview();
  };
  updateLogoPreview();
  logoPanel.append(logoLabel,logoHint,logoPreview,removeLogo);
  groups[0].lastElementChild.append(logoPanel);
  const socialGroup = document.createElement('fieldset');
  socialGroup.className = 'editor-group';
  const socialFields = document.createElement('div');
  socialFields.className = 'row';
  for (const [key, name] of Object.entries(socialNetworks)) {
    const label = editorText('label', name);
    const input = document.createElement('input');
    input.type = 'url';
    input.name = 'social-' + key;
    input.maxLength = 500;
    input.pattern = 'https://.+';
    input.placeholder = 'https://';
    input.value = previous?.get(input.name) ?? home.socials?.[key] ?? '';
    label.append(input);
    socialFields.append(label);
  }
  socialGroup.append(editorText('legend',slideText('Redes sociales','Social links')),socialFields);
  groups.push(socialGroup);
  groups[2].lastElementChild.append(videoLabel);
  for (const [key, labels] of Object.entries(homeFields)) {
    if (slideKeys.includes(key)) continue;
    const section = key.startsWith('request') ? 3 :
      /^(catalog|personalize)(Eyebrow|Title|Text)$/.test(key) ? 1 :
      /^(brand|mark|nav|footer|banner)/.test(key) ? 0 : 2;
    const fields = groups[section].lastElementChild;
    for (const language of ['es','en']) {
      const label = editorText('label', labels[isEnglish ? 1 : 0] + ' · ' + language.toUpperCase());
      const input = document.createElement(key.endsWith('Text') || key === 'description' ? 'textarea' : 'input');
      input.name = language + '-' + key;
      input.lang = language;
      input.required = key !== 'banner';
      input.maxLength = key === 'mark' ? 8 : input.tagName === 'TEXTAREA' ? 450 : 96;
      input.value = previous?.get(input.name) ?? home[language][key];
      label.append(input);
      fields.append(label);
    }
  }
  const actions = document.createElement('div');
  actions.className = 'actions';
  const save = document.createElement('button');
  save.textContent = slideText('Publicar cambios','Publish changes');
  save.className = 'btn';
  const draftButton = document.createElement('button');
  draftButton.type = 'submit';
  draftButton.value = 'draft';
  draftButton.className = 'btn outline';
  draftButton.textContent = slideText('Guardar borrador','Save draft');
  const loadDraft = document.createElement('button');
  loadDraft.type = 'button';
  loadDraft.className = 'btn outline';
  loadDraft.textContent = slideText('Cargar borrador','Load draft');
  loadDraft.onclick = async () => {
    try {
      const {home:saved} = await server.call('home-draft');
      if (!saved?.url) {
        editorStatus.textContent = slideText('Aún no hay un borrador guardado.','There is no saved draft yet.');
        return;
      }
      refreshBrandCopy(saved);
      const values = new FormData();
      for (const key of Object.keys(socialNetworks)) values.set('social-' + key, saved.socials?.[key] ?? '');
      values.set('url',saved.url);
      values.set('theme',saved.theme || defaults.theme);
      for (const language of ['es','en']) {
        for (const key of Object.keys(homeFields)) values.set(language+'-'+key,saved[language]?.[key] ?? defaults[language][key]);
      }
      editorDirty = true;
      buildEditor(values,saved.slides?.length ? saved.slides : [defaultSlide(saved)],saved.logo ?? null);
      editorStatus.textContent = slideText('Borrador cargado en el editor.','Draft loaded into the editor.');
    } catch (error) { editorStatus.textContent = server.error(error); }
  };
  const preview = document.createElement('a');
  preview.className = 'btn outline';
  preview.target = '_blank';
  preview.rel = 'noopener';
  preview.href = '/?vista=borrador#inicio';
  preview.textContent = slideText('Vista previa del borrador','Preview draft');
  const reset = editorText('button','Restaurar ejemplo');
  reset.type = 'button';
  reset.className = 'btn outline';
  reset.onclick = () => {
    const prompt = isEnglish ? 'Restore the sample content across the store?' : '¿Restaurar el contenido de ejemplo de toda la tienda?';
    if (confirm(prompt)) saveHome(defaults, 'Ejemplo restaurado.');
  };
  actions.append(save, draftButton, loadDraft, preview, reset);
  editorStatus.textContent = translate(editorMessage);
  const slides = slideshowEditor(publishedSlides ?? (previous ? readSlideFields(previous) : currentSlides()));
  editor.replaceChildren(title, hint, ...groups, slides, actions, editorStatus);
}

function readVideo(value) {
  let source;
  try { source = new URL(value); } catch { return null; }
  if (source.protocol !== 'https:' || source.username || source.password) return null;
  let id;
  if (source.hostname === 'youtu.be') id = source.pathname.split('/')[1];
  if (['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(source.hostname)) {
    id = source.pathname === '/watch' ? source.searchParams.get('v') : source.pathname.match(/^\/(?:shorts|embed)\/([^/]+)\/?$/)?.[1];
  }
  if (id && /^[\w-]{11}$/.test(id)) return {id, url:'https://www.youtube.com/watch?v=' + id};
  if (/\.mp4$/i.test(source.pathname)) return {url:source.href};
  return null;
}

function refreshSlideTimer() {
  clearTimeout(slideTimer);
  if (visibleSlides().length > 1 && !slidesPaused && !slidesHovered && !document.hidden
      && !document.getElementById('inicio').hidden) {
    slideTimer = setTimeout(() => displaySlide(slideIndex + 1,true),9000);
  }
}

// Slides saved before links existed open the page that matches their English title.
const slideDestinations = [[/magical collection/i,'/collections/magical-collection'],[/valentine/i,'/collections/san-valentin'],
  [/mini version/i,'/products/personaje-personalizado'],[/your pet/i,'/products/tu-mascota-en-3d-desde-tu-foto'],
  [/clickers/i,'/collections/juguetes-relajantes']];
function slideLink(slide) {
  return slide.link || slideDestinations.find(([title]) => title.test(slide.en.headline))?.[1] || '/#catalogo';
}
function displaySlide(index, animate = false, announce = false) {
  const slides = visibleSlides();
  slideIndex = (index + slides.length) % slides.length;
  const copy = slides[slideIndex][languagePicker.value];
  const image = slides[slideIndex].image;
  hero.classList.toggle('has-slide-image',Boolean(image));
  heroBackground.hidden = !image;
  if (image) heroBackground.setAttribute('src',slideImageUrl(image,innerWidth * devicePixelRatio > 1000 ? 1600 : 960));
  else heroBackground.removeAttribute('src');
  for (const element of heroContent.querySelectorAll('[data-home]')) {
    element.textContent = copy[element.dataset.home];
  }
  const main = heroContent.querySelector('[data-home=catalogButton]');
  const destination = slideLink(slides[slideIndex]);
  main.setAttribute('href',destination + (destination.startsWith('/#') || languagePicker.value === 'en' ? '' : '?lang=es'));
  if (/^\/(products|collections)\//.test(destination) && ['Explorar catálogo','Browse the catalog'].includes(copy.catalogButton)) {
    main.textContent = destination.startsWith('/products/') ? slideText('Ver producto','See this product') : slideText('Ver colección','Shop the collection');
  }
  slideControls.hidden = slides.length < 2;
  if (slideDots.children.length !== slides.length) {
    slideDots.replaceChildren(...slides.map((_,position) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'slide-dot';
      dot.onclick = () => displaySlide(position,true,true);
      return dot;
    }));
  }
  [...slideDots.children].forEach((dot,position) => {
    dot.setAttribute('aria-label',slideText('Ir a diapositiva ','Go to slide ')+(position+1));
    dot.setAttribute('aria-current',position === slideIndex ? 'true' : 'false');
  });
  renderSlideMotion(slides[slideIndex].animation ?? 'vase');
  slideCounter.setAttribute('aria-live',announce ? 'polite' : 'off');
  slideCounter.textContent = slideText('Diapositiva ','Slide ') + (slideIndex + 1) + ' / ' + slides.length;
  if (animate && !reduceSlideMotion.matches) {
    heroContent.getAnimations().forEach(animation => animation.cancel());
    heroContent.animate([{opacity:.1,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
      {duration:380,easing:'ease-out'});
  }
  refreshSlideTimer();
}

function renderSlideMotion(animation) {
  const onHome = !document.getElementById('inicio').hidden;
  hero.classList.toggle('no-slide-motion',animation === 'none');
  heroMotion.hidden = animation === 'none' || animation === 'timelapse';
  heroFootage.hidden = animation !== 'timelapse';
  if (heroMotion.dataset.model !== animation || heroMotion.dataset.slide !== String(slideIndex)) {
    heroMotion.dataset.model = animation;
    heroMotion.dataset.slide = String(slideIndex);
    heroMotion.dispatchEvent(new Event('print-model-change'));
  }
  const video = animation === 'timelapse' && onHome ? readVideo(visibleSlides()[slideIndex].video || home.url) : null;
  if (!video) {
    heroFootage.replaceChildren();
    delete heroFootage.dataset.source;
    return;
  }
  const source = video.url + (reduceSlideMotion.matches ? '#still' : '');
  if (heroFootage.dataset.source !== source) {
    heroFootage.dataset.source = source;
    const element = document.createElement(video.id ? 'iframe' : 'video');
    if (video.id) {
      element.src = 'https://www.youtube-nocookie.com/embed/' + video.id + '?autoplay=' + (reduceSlideMotion.matches ? '0' : '1') + '&mute=1&controls=0&playsinline=1&loop=1&playlist=' + video.id;
      element.allow = 'autoplay; encrypted-media';
      element.referrerPolicy = 'strict-origin-when-cross-origin';
    } else {
      element.src = video.url;
      element.muted = true;
      element.playsInline = true;
      element.autoplay = !reduceSlideMotion.matches;
      element.loop = true;
    }
    heroFootage.replaceChildren(element);
  }
  heroFootage.firstElementChild.title = slideText('Impresión 3D real en cámara rápida','Real 3D printing timelapse');
}
hero.addEventListener('pointerenter',event => {
  if (event.pointerType === 'mouse') {
    slidesHovered = true;
    refreshSlideTimer();
  }
});
// Keyboard users get the same pause as the mouse.
hero.addEventListener('focusin',() => { slidesHovered = true; refreshSlideTimer(); });
hero.addEventListener('focusout',() => { slidesHovered = false; refreshSlideTimer(); });
document.addEventListener('store-catalog-change',() => displaySlide(slideIndex));
hero.addEventListener('pointerleave',() => {
  slidesHovered = false;
  refreshSlideTimer();
});
document.addEventListener('visibilitychange',refreshSlideTimer);
reduceSlideMotion.addEventListener('change',event => {
  if (event.matches) slidesPaused = true;
  displaySlide(slideIndex);
});

function renderHome(rebuildPlayer = false) {
  const socialLinks = document.getElementById('social-links');
  let hasSocials = false;
  socialLinks.setAttribute('aria-label',slideText('Redes sociales','Social media'));
  for (const link of socialLinks.querySelectorAll('[data-social]')) {
    const url = home.socials?.[link.dataset.social];
    link.hidden = typeof url !== 'string' || !/^https:\/\//i.test(url);
    if (!link.hidden) {
      link.href = url;
      hasSocials = true;
    }
  }
  socialLinks.hidden = !hasSocials;
  document.getElementById('footer-social').hidden = socialLinks.hidden;
  const brandLogo = document.querySelector('.brand-logo');
  const footerLogo = document.getElementById('footer-logo');
  const favicon = document.getElementById('brand-favicon');
  const logoUrl = home.logo ? slideImageUrl(home.logo,160) : '';
  for (const logo of [brandLogo, footerLogo]) {
    logo.hidden = !logoUrl;
    if (logoUrl) logo.src = logoUrl;
    else logo.removeAttribute('src');
  }
  if (logoUrl) {
    if (favicon.getAttribute('href') !== logoUrl) favicon.setAttribute('href',logoUrl);
  } else {
    favicon.removeAttribute('href');
  }
  document.querySelector('.brand .mark').hidden = Boolean(home.logo);
  for (const element of editableHome) {
    const value = home[languagePicker.value][element.dataset.home];
    if (!heroContent.contains(element)) element.textContent = value;
    if (element.dataset.home === 'banner') element.hidden = !value;
  }
  displaySlide(slideIndex);
  if (location.pathname === '/' || location.pathname.endsWith('.html')) document.title = home[languagePicker.value].brand + ' · ' + slideText('Impresión 3D y regalos personalizados en Stoughton y Madison, WI','3D printing and custom gifts in Stoughton and Madison, WI');
  const theme = /^#[0-9a-f]{6}$/i.test(home.theme) ? home.theme : defaults.theme;
  document.documentElement.style.setProperty('--lime', theme);
  const values = theme.slice(1).match(/../g).map(channel => {
    const intensity = parseInt(channel,16) / 255;
    return intensity <= .04045 ? intensity / 12.92 : ((intensity + .055) / 1.055) ** 2.4;
  });
  const luminance = values[0] * .2126 + values[1] * .7152 + values[2] * .0722;
  document.documentElement.style.setProperty('--accent-ink',luminance > .179 ? '#000' : '#fff');
  const sourceLink = document.getElementById('film-source');
  sourceLink.textContent = translate('Abrir video original');
  const player = document.getElementById('film-player');
  if (document.getElementById('inicio').hidden) {
    player.replaceChildren();
    return;
  }
  const video = readVideo(home.url);
  sourceLink.href = video.url;
  if (!rebuildPlayer && player.firstElementChild) {
    const label = player.querySelector('.btn');
    if (label) label.textContent = translate('Reproducir timelapse');
    const frame = player.querySelector('iframe');
    if (frame) frame.title = home[languagePicker.value].caption;
    return;
  }
  if (video.id) {
    const cover = document.createElement('button');
    cover.type = 'button';
    cover.className = 'film-cover';
    cover.style.backgroundImage = 'linear-gradient(#12161130,#12161180),url(https://i.ytimg.com/vi/' + video.id + '/hqdefault.jpg)';
    const play = editorText('span','Reproducir timelapse');
    play.className = 'btn';
    cover.append(play);
    cover.onclick = () => {
      const frame = document.createElement('iframe');
      frame.title = home[languagePicker.value].caption;
      frame.src = 'https://www.youtube-nocookie.com/embed/' + video.id + '?autoplay=1';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      player.replaceChildren(frame);
      frame.focus();
    };
    player.replaceChildren(cover);
  } else {
    const element = document.createElement('video');
    element.src = video.url;
    element.controls = true;
    element.playsInline = true;
    element.preload = 'metadata';
    player.replaceChildren(element);
  }
}

async function saveHome(next, message, files = {}, preservedFields = null, asDraft = false) {
  if (editor.dataset.saving) return;
  editor.dataset.saving = 'true';
  for (const control of editor.elements) control.disabled = true;
  try {
    if (server) {
      const result = await server.call(asDraft ? 'home-draft' : 'home', {
        home:JSON.stringify(next),slidesOnly:preservedFields && !asDraft ? '1' : '0',...files,
      });
      next = result.home ?? next;
    }
    else localStorage.setItem(homeKey, JSON.stringify(next));
    if (asDraft) {
      editorDirty = true;
      buildEditor(preservedFields,next.slides,next.logo ?? null);
      editorStatus.textContent = slideText('Borrador guardado. Puedes abrir la vista previa.','Draft saved. You can now open its preview.');
      return;
    }
    home = refreshBrandCopy(next);
    editorDirty = Boolean(preservedFields);
    editorMessage = preservedFields ? '' : message;
    slideStatus.textContent = preservedFields ? slideText('Diapositivas actualizadas.','Slides updated.') : '';
    buildEditor(preservedFields,currentSlides());
    renderHome(true);
  } catch (error) {
    (preservedFields && !asDraft ? slideStatus : editorStatus).textContent =
      server ? server.error(error) : translate('No se pudo guardar el cambio.');
  } finally {
    delete editor.dataset.saving;
    for (const control of editor.elements) control.disabled = false;
  }
}

editor.addEventListener('input', () => { editorDirty = true; });
editor.addEventListener('submit', (event) => {
  event.preventDefault();
  const slideOnly = event.submitter?.value === 'slides';
  const status = slideOnly ? slideStatus : editorStatus;
  status.textContent = '';
  if (slideOnly) {
    for (const field of editor.querySelectorAll('.slide-draft [required]')) {
      if (!field.reportValidity()) return;
    }
  }
  const values = new FormData(editor);
  const url = slideOnly ? home.url : values.get('url').trim();
  if (!readVideo(url)) {
    status.textContent = translate('Usa un enlace válido de YouTube o un MP4 con HTTPS.');
    return;
  }
  const slides = readSlideFields(values);
  const files = {};
  let uploadBytes = 0;
  if (!slideOnly && logoDraft.file) {
    files.brandLogo = logoDraft.file;
    uploadBytes += logoDraft.file.size;
  }
  slides.forEach((slide,index) => {
    if (!slide.file) return;
    uploadBytes += slide.file.size;
    files['slideImage' + index] = slide.file;
    delete slide.file;
  });
  if (uploadBytes > 3 * 1024 * 1024) {
    status.textContent = slideText('Puedes subir hasta 3 MB de imágenes por guardado. Agrega las demás en otro guardado.','You can upload up to 3 MB of images per save. Add the others in a later save.');
    return;
  }
  for (const [index,slide] of slides.entries()) {
    if (slide.video && !readVideo(slide.video)) {
      if (slide.animation === 'timelapse') {
        status.textContent = slideText('Revisa el enlace del timelapse en la diapositiva ','Check the timelapse link in slide ') + (index+1) + '.';
        editor.querySelectorAll('.slide-draft')[index].open = true;
        return;
      }
      delete slide.video;
    }
    for (const language of ['es','en']) {
      for (const key of slideKeys) slide[language][key] = slide[language][key].trim();
    }
  }
  if (slideOnly) {
    saveHome({...home, slides, es:{...home.es,...slides[0].es}, en:{...home.en,...slides[0].en}}, '',files,values);
    return;
  }
  const next = {url, theme:values.get('theme'), slides, es:{...slides[0].es}, en:{...slides[0].en}};
  next.socials = Object.fromEntries(Object.keys(socialNetworks).map(key => [key, values.get('social-' + key).trim()]));
  if (logoDraft.key) next.logo = logoDraft.key;
  for (const language of ['es','en']) {
    for (const key of Object.keys(homeFields)) {
      if (slideKeys.includes(key)) continue;
      const text = values.get(language + '-' + key).trim();
      next[language][key] = key === 'banner' ? text : text || defaults[language][key];
    }
  }
  const asDraft = event.submitter?.value === 'draft';
  saveHome(next, 'Cambios guardados.',files,asDraft ? values : null,asDraft);
});

document.getElementById('panel-demo').append(editor);
document.addEventListener('store-language-change', () => {
  buildEditor(editorDirty ? new FormData(editor) : null);
  renderHome();
});
document.addEventListener('store-page-change', (event) => {
  for (const section of document.querySelectorAll('main > section')) section.classList.remove('store-entrance');
  const section = document.getElementById(event.detail);
  void section.offsetWidth;
  section.classList.add('store-entrance');
  renderHome();
});
buildEditor();
renderHome();
document.addEventListener('store-catalog-change',() => { if (!editorDirty) buildEditor(); },{once:true});
if (server) {
  const initialHome = home;
  const preview = new URLSearchParams(location.search).get('vista') === 'borrador';
  const loadContent = async () => {
    if (!preview) return server.call('home');
    const notice = document.createElement('p');
    notice.className = 'store-banner';
    document.querySelector('main').before(notice);
    let draft;
    try { draft = await server.call('home-draft'); }
    catch (error) {
      notice.textContent = slideText('Inicia sesión como administrador para ver el borrador.','Sign in as an administrator to preview the draft.');
      return server.call('home');
    }
    notice.textContent = draft.home?.url ? slideText('Vista previa del borrador','Draft preview') :
      slideText('Sin borrador guardado. Se muestra la versión publicada.','No saved draft. Showing the published version.');
    return draft.home?.url ? draft : server.call('home');
  };
  loadContent().then(({home:saved}) => {
    if (!saved || !readVideo(saved.url) || home !== initialHome) return;
    home = refreshBrandCopy({...defaults, url:saved.url, theme:saved.theme || defaults.theme, slides:saved.slides, logo:saved.logo,
      socials:saved.socials, es:{...defaults.es,...saved.es}, en:{...defaults.en,...saved.en}});
    if (!editorDirty) buildEditor();
    renderHome(true);
  }).catch(() => {});
}

