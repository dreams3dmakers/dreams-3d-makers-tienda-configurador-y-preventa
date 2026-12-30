'use strict';
// Shows the studio photos listed in /fotos/lista.json, for example ["impresora.webp","taller.jpg"].
// Real photos only. While one is missing, customers see nothing and the test store shows where it goes.
(async () => {
  const read = async url => { try { const r = await fetch(url,{cache:'no-cache'}); return r.ok ? await r.json() : null; } catch { return null; } };
  const [list,shop] = await Promise.all([read('/fotos/lista.json'),read('/shop-api.php?a=catalog')]);
  const files = (Array.isArray(list) ? list : []).filter(name => /^[a-z]+\.(webp|jpg|png)$/.test(name));
  for (const section of document.querySelectorAll('.photos')) {
    for (const figure of section.querySelectorAll('[data-photo]')) {
      const file = files.find(name => name.split('.')[0] === figure.dataset.photo);
      const caption = figure.querySelector('figcaption').textContent;
      if (file) { const image = new Image(); image.src = '/fotos/' + file; image.alt = caption; image.loading = 'lazy'; figure.prepend(image); }
      else if (shop?.test) { const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = section.closest('[lang=es]') ? 'Foto real pendiente' : 'Real photo pending'; figure.prepend(empty); }
      else figure.remove();
    }
    section.hidden = !section.querySelector('figure');
  }
})();
