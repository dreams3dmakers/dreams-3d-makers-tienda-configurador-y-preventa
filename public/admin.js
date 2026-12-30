'use strict';

const adminDashboard = document.getElementById('panel-demo');
const adminHeading = adminDashboard.querySelector('h2');
adminHeading.textContent = 'Administración de la tienda';
adminHeading.classList.add('store-admin-title');
const dashboardBody = catalogElement('div','','admin-workspace');
const dashboardNavigation = catalogElement('nav','','admin-sidebar');
const dashboardMain = catalogElement('div','','admin-workspace-content');
const requestView = document.querySelector('#order-list').parentElement;
const calculatorView = document.getElementById('calculator');
const previousLayout = requestView.parentElement;
const customizableProductsView = catalogElement('section');
const readyProductsView = catalogElement('section');
const allProductsView = catalogElement('section');
const allProductsStatus = catalogElement('p');
allProductsStatus.setAttribute('role','status');
customizableProductsView.append(productEditor);
const spaces = [
  {node:requestView, es:'Pedidos', en:'Orders'},
  {node:allProductsView, es:'Todos los productos', en:'All products', load:loadAllProducts},
  {node:customizableProductsView, es:'Productos personalizables', en:'Customizable products', customizable:true},
  {node:readyProductsView, es:'Productos listos', en:'Ready-made products', customizable:false},
  {node:categoryEditor, es:'Categorías', en:'Categories'},
  {node:editor, es:'Contenido y apariencia', en:'Content and appearance'},
  {node:couponWorkspace, es:'Cupones', en:'Coupons', load:loadCoupons},
  {node:reviewWorkspace, es:'Reseñas', en:'Reviews', load:loadReviews},
  {node:productionWorkspace, es:'Producción', en:'Production', load:loadProduction},
  {node:statsWorkspace, es:'Estadísticas', en:'Statistics', load:loadStats},
  {node:calculatorView, es:'Calculadora', en:'Calculator'},
];
let activeSpace = 0;

function openProductEditor(product) {
  const target = spaces.findIndex(space=>space.customizable===product.customizable);
  showAdminSpace(target);
  selection = product.slug;
  productSelections.set(product.customizable,product.slug);
  drawManagement();
  productEditor.querySelector('h3')?.scrollIntoView({block:'nearest'});
}

function showAllProducts(items) {
  allProductsView.replaceChildren(catalogElement('h3',localized('Todos los productos','All products')),allProductsStatus);
  if (!items.length) {
    allProductsView.append(catalogElement('p',localized('Aún no hay productos.','No products yet.')));
    return;
  }
  const list = catalogElement('ul','','admin-product-list');
  for (const product of items) {
    const row = catalogElement('li','','admin-product-row');
    const name = product[languagePicker.value].name;
    const cover = chooseCover(product,product.customizable);
    const picture = cover ? imageNode(cover,name) :
      catalogElement('span',localized('Sin foto','No photo'),'admin-product-no-photo');
    picture.classList.add('admin-product-thumbnail');
    const details = catalogElement('div','','admin-product-details');
    details.append(catalogElement('strong',name),
      catalogElement('p',product.customizable ? localized('Personalizable','Customizable') : localized('Listo','Ready-made'),'hint'),
      catalogElement('span',product.visible ? localized('Publicado','Published') : localized('Oculto','Hidden'),'admin-product-state'));
    const price = catalogElement('strong',money.format(product.price/100)+' USD','admin-product-price');
    const actions = catalogElement('div','','gallery-actions');
    actions.append(catalogButton(localized('Editar','Edit'),()=>openProductEditor(product)),
      catalogButton(product.visible ? localized('Ocultar','Hide') : localized('Publicar','Publish'),()=>{
        runManagement('product-visibility',{slug:product.slug,visible:product.visible ? '0':'1'},
          ()=>showAllProducts(adminProducts),allProductsStatus);
      }),
      catalogButton(localized('Eliminar','Delete'),()=>{
        if (!confirm(localized('¿Eliminar definitivamente «','Permanently delete “')+name+localized('» del catálogo?','” from the catalog?'))) return;
        runManagement('product-delete',{slug:product.slug},()=>{
          if (selection===product.slug) selection=null;
          if (productSelections.get(product.customizable)===product.slug) productSelections.delete(product.customizable);
          showAllProducts(adminProducts);
        },allProductsStatus);
      }));
    row.append(picture,details,price,actions);
    list.append(row);
  }
  allProductsView.append(list);
}

async function loadAllProducts() {
  allProductsView.replaceChildren(catalogElement('h3',localized('Todos los productos','All products')),allProductsStatus);
  allProductsStatus.textContent=localized('Cargando productos…','Loading products…');
  try {
    const {products,categories}=await server.call('admin-catalog');
    if (!managementOpen || allProductsView.hidden) return;
    adminProducts = products;
    adminCategories = categories;
    allProductsStatus.textContent='';
    showAllProducts(products);
  } catch(error) {
    if (managementOpen) allProductsStatus.textContent=server.error(error);
  }
}
const dashboardButtons = spaces.map(({node}, index) => {
  node.id ||= 'admin-section-' + index;
  const button = catalogButton('', () => showAdminSpace(index), 'admin-nav-button');
  button.setAttribute('aria-controls',node.id);
  dashboardMain.append(node);
  dashboardNavigation.append(button);
  return button;
});
dashboardNavigation.append(catalogElement('a','', 'admin-store-link'));
dashboardNavigation.lastElementChild.href = '/';
dashboardBody.append(dashboardNavigation,dashboardMain);
adminDashboard.append(dashboardBody);
previousLayout.remove();

function showAdminSpace(index) {
  activeSpace = index;
  const next = spaces[index];
  if (Object.hasOwn(next,'customizable')) {
    next.node.append(productEditor);
    selectProductType(next.customizable);
  }
  spaces.forEach(({node},position) => {
    const selected = position === activeSpace;
    node.hidden = !selected;
    dashboardButtons[position].setAttribute('aria-pressed',String(selected));
  });
  clearInterval(productionTimer);
  if (!adminDashboard.classList.contains('admin-locked')) next.load?.();
}
function translateAdminWorkspace() {
  adminHeading.textContent = localized('Administración de la tienda','Store administration');
  dashboardNavigation.setAttribute('aria-label',localized('Secciones de administración','Administration sections'));
  spaces.forEach(({es,en},index) => { dashboardButtons[index].textContent = localized(es,en); });
  dashboardNavigation.lastElementChild.textContent = localized('Ver tienda','View store');
}
document.addEventListener('store-language-change',translateAdminWorkspace);
document.addEventListener('store-language-change',() => {
  if (!adminDashboard.classList.contains('admin-locked')) spaces[activeSpace].load?.();
});
document.addEventListener('store-admin-change',event => {
  if (event.detail) spaces[activeSpace].load?.();
  else {
    clearInterval(productionTimer);
    for (const panel of [allProductsView,couponWorkspace,reviewWorkspace,productionWorkspace,statsWorkspace]) panel.replaceChildren();
  }
});
showAdminSpace(0);
translateAdminWorkspace();

