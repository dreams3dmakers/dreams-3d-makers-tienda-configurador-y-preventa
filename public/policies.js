'use strict';
const language = document.getElementById('language');
const spanishAnchors = ['#garantia','#devoluciones','#cuidado'];
let saved;
try { saved = localStorage.getItem('forma3d-language'); } catch {}
const requested = new URLSearchParams(location.search).get('lang');
language.value = requested === 'es' || requested !== 'en' && (spanishAnchors.includes(location.hash) || saved === 'es') ? 'es' : 'en';
function showLanguage() {
  document.documentElement.lang = language.value;
  for (const article of document.querySelectorAll('[data-lang]')) article.hidden = article.dataset.lang !== language.value;
  document.title = document.querySelector('[data-lang=' + language.value + '] h1').textContent + ' · Dreams 3D Makers';
}
language.addEventListener('change', () => {
  try { localStorage.setItem('forma3d-language', language.value); } catch {}
  showLanguage();
});
showLanguage();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
