'use strict';

function workflowDialog() {
  const dialog = catalogElement('dialog','','dialog workflow-dialog');
  const title = catalogElement('h3');
  const body = catalogElement('div','','workflow-body');
  const close = catalogButton(localized('Cerrar','Close'),()=>dialog.close());
  dialog.append(title,body,close);
  dialog.addEventListener('close',()=>dialog.remove());
  document.body.append(dialog);
  return {dialog,title,body};
}
function workflowSubmit(label) {
  const button = catalogElement('button',label,'btn');
  button.type = 'submit';
  return button;
}
function workflowField(label,name,value,options) {
  return labeledInput(label,name,value,options);
}
function addStatus(parent) {
  const status = catalogElement('p','','hint');
  status.setAttribute('role','status');
  parent.append(status);
  return status;
}
function workflowSelect(label,name,options,value) {
  const wrapper = catalogElement('label',label);
  const select = catalogElement('select');
  select.name = name;
  for (const [key,text] of options) select.add(new Option(text,key));
  select.value = value;
  wrapper.append(select);
  return wrapper;
}
function bindWorkflowForm(form,status,work) {
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('button[type=submit]');
    button.disabled=true;
    status.textContent=localized('Guardando…','Saving…');
    try { await work(new FormData(form)); }
    catch(error){ status.textContent=server.error(error); }
    finally { button.disabled=false; }
  });
}
function asCents(value) { return Math.round(Number(value)*100); }
function usd(value) { return money.format(value/100)+' USD'; }
function todayPlus(days) {
  const date=new Date();
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
function productTitle(product) { return product[languagePicker.value].name; }

// Keep these options in sync with PRODUCT_CHOICES in shop.php.
const chibiCharacters = [['harry','Harry','Harry'],['ron','Ron','Ron'],['hermione','Hermione','Hermione'],['draco','Draco','Draco'],['voldemort','Voldemort','Voldemort']];
const productChoices = {
  'knitted-magical-chibi':{pick:1,question:['¿Qué personaje?','Which character?'],options:chibiCharacters},
  'chibi-set-2':{pick:2,question:['¿Qué 2 personajes?','Which 2 characters?'],options:chibiCharacters},
  'chibi-set-3':{pick:3,question:['¿Qué 3 personajes?','Which 3 characters?'],options:chibiCharacters},
  'chibi-set-4':{pick:4,question:['¿Qué 4 personajes?','Which 4 characters?'],options:chibiCharacters},
  'magical-bookmark':{pick:1,question:['¿Qué diseño?','Which design?'],options:[['owl','Búho','Owl'],['house-elf','Elfo doméstico','House-elf'],['broom','Escoba','Broom']]},
};
function quoteLink(token){
  const url=new URL('/seguimiento.html',location.href);
  url.searchParams.set('lang',languagePicker.value);
  url.hash=token;
  return url.href;
}
function quoteSharing(order,token){
  const link=quoteLink(token);
  const controls=catalogElement('div','','actions');
  const open=catalogElement('a',localized('Abrir enlace privado','Open private link'),'btn outline');
  open.href=link; open.target='_blank'; open.rel='noopener';
  const message=localized('Hola, aquí puedes revisar tu cotización de Dreams 3D Makers: ','Hi, you can review your Dreams 3D Makers quote here: ')+link;
  const email=catalogElement('a',localized('Preparar correo','Prepare email'),'btn outline');
  email.href='mailto:'+encodeURIComponent(order.email||'')+'?subject='+encodeURIComponent(localized('Cotización de Dreams 3D Makers','Dreams 3D Makers quote'))+'&body='+encodeURIComponent(message);
  const whatsapp=catalogElement('a','WhatsApp','btn outline');
  whatsapp.href='https://wa.me/'+(order.phone||'').replace(/\D/g,'')+'?text='+encodeURIComponent(message);
  whatsapp.target='_blank'; whatsapp.rel='noopener noreferrer';
  controls.append(open,...(order.phone ? [whatsapp] : []),email);
  return controls;
}
const decisionLabels={
  open:['Pendiente de respuesta','Awaiting response'], accepted:['Aceptada','Accepted'],changes:['Cliente pidió un cambio','Customer requested a change'],
  expired:['Vencida','Expired'],superseded:['Reemplazada','Superseded']
};
async function openQuoteManager(order) {
  const {dialog,title,body}=workflowDialog();
  title.textContent=localized('Cotizaciones','Quotes')+' · '+order.id.slice(0,8);
  const status=addStatus(body);
  dialog.showModal();
  try {
    const {quotes}=await server.call('quote-admin',null,{id:order.id});
    for(const quote of quotes){
      const card=catalogElement('article','','workflow-review');
      card.append(catalogElement('strong',localized(...decisionLabels[quote.decision])+' · '+usd(quote.total)));
      if(quote.note) card.append(catalogElement('p',quote.note));
      if(['open','accepted'].includes(quote.decision)) card.append(quoteSharing(order,quote.token));
      body.append(card);
    }
    if (order.status!=='En revisión' || quotes.some(item=>item.decision==='accepted')) return;
    const previous=quotes[0];
    const customerDetails = [order.description,order.notes].filter(Boolean).join('\n');
    if (customerDetails) {
      const note = catalogElement('p', localized('Solicitud del cliente','Customer request') + ': ' + customerDetails);
      note.style.whiteSpace = 'pre-wrap';
      body.append(note);
    }
    const form=catalogElement('form');
    const fields=catalogElement('div','','row');
    for(const [name,es,en,fallback] of [
      ['designFee','Diseño (USD)','Design (USD)',0],['printFee','Fabricación (USD)','Production (USD)',order.total||0],
      ['deliveryFee','Entrega (USD)','Delivery (USD)',0]
    ]) fields.append(workflowField(localized(es,en),name,(previous?.[name]??fallback)/100,{type:'number',min:0,max:100000,step:'0.01',required:true}));
    const today=todayPlus(0);
    fields.append(workflowField(localized('Fecha de entrega','Delivery date'),'due',previous?.due>=today ? previous.due : todayPlus(7),{type:'date',min:today,required:true}),
      workflowField(localized('Válida hasta','Valid through'),'expires',previous?.expires>=today ? previous.expires : todayPlus(3),{type:'date',min:today,required:true}),
      workflowField(localized('Cupón','Coupon'),'coupon',previous?.coupon??order.coupon??'',{limit:24}));
    form.append(fields,workflowField(localized('Qué incluye y cómo se entrega','Scope and delivery details'),'terms',previous?.terms||'',{multiline:true,limit:1800,required:true}),
      catalogElement('p',localized('Al publicar se genera un enlace privado. Después puedes enviárselo al cliente por WhatsApp o correo.','Publishing creates a private link. You can then send it to the customer by WhatsApp or email.')),
      workflowSubmit(localized('Publicar cotización','Publish quote')));
    const feedback=addStatus(form);
    bindWorkflowForm(form,feedback,async values=>{
      const data=Object.fromEntries(values);
      for(const key of ['designFee','printFee','deliveryFee']) data[key]=asCents(data[key]);
      const result=await server.call('quote-publish',{id:order.id,...data});
      form.replaceChildren(catalogElement('p',localized('Cotización publicada. Comparte el enlace con el cliente.','Quote published. Share the link with the customer.')),quoteSharing(order,result.token));
    });
    body.append(form);
  } catch(error) {status.textContent=server.error(error);}
}
function orderWorkflowControls(order) {
  return catalogButton(localized('Ver o preparar cotización','View or prepare quote'),()=>openQuoteManager(order));
}

const couponWorkspace=catalogElement('section');
const reviewWorkspace=catalogElement('section');
const statsWorkspace=catalogElement('section');
async function loadStats() {
  statsWorkspace.replaceChildren(catalogElement('h3',localized('Estadísticas de la tienda','Store statistics')));
  const status=addStatus(statsWorkspace);
  try {
    const periods=await server.call('stats');
    for(const [key,label] of [['week',localized('Últimos 7 días','Last 7 days')],['month',localized('Últimos 30 días','Last 30 days')]]) {
      const totals=periods[key],get=name=>totals[name]||0;
      const list=catalogElement('dl','','cart-totals');
      const add=(name,value)=>{ const line=catalogElement('div'); line.append(catalogElement('dt',name),catalogElement('dd',String(value))); list.append(line); };
      add(localized('Visitas','Visits'),get('visit'));
      add(localized('Productos vistos','Product views'),get('product'));
      add(localized('Añadidos al carrito','Added to cart'),get('cart_add'));
      add(localized('Carritos abiertos','Carts opened'),get('checkout'));
      add(localized('Pedidos enviados','Orders sent'),get('order'));
      if(get('checkout')) add(localized('Carritos abiertos sin pedido','Carts opened without an order'),Math.round(100*Math.max(0,get('checkout')-get('order'))/get('checkout'))+'%');
      add(localized('Solicitudes personalizadas','Custom requests'),get('quote'));
      add(localized('Cotizaciones aceptadas','Accepted quotes'),get('accepted'));
      add(localized('Valor de las cotizaciones aceptadas','Value of accepted quotes'),money.format(get('acceptedCents')/100)+' USD');
      add(localized('Clics en WhatsApp','WhatsApp clicks'),get('whatsapp'));
      add(localized('Pedidos y solicitudes por cada 100 visitas','Orders and requests per 100 visits'),get('visit') ? (100*(get('order')+get('quote'))/get('visit')).toFixed(1) : '—');
      const sources=Object.entries(totals).filter(([name])=>name.startsWith('visit:')).sort((a,b)=>b[1]-a[1]).map(([name,total])=>name.slice(6)+' '+total);
      if(sources.length) add(localized('Origen','Source'),sources.join(' · '));
      const seen=Object.entries(totals).filter(([name])=>name.startsWith('product:')).sort((a,b)=>b[1]-a[1]).slice(0,5)
        .map(([name,total])=>(findProduct(name.slice(8))?.[languagePicker.value].name||name.slice(8))+' ('+total+')');
      if(seen.length) add(localized('Más vistos','Most viewed'),seen.join(', '));
      statsWorkspace.append(catalogElement('h4',label),list);
    }
    status.textContent=localized('Conteos diarios sin cookies ni datos personales. No incluyen a quien pide no ser medido.','Daily totals without cookies or personal data. Visitors who opt out are not counted.');
  } catch(error){status.textContent=server.error(error);}
}
const productionWorkspace=catalogElement('section');
let productionTimer;
async function loadCoupons() {
  couponWorkspace.replaceChildren(catalogElement('h3',localized('Cupones','Coupons')));
  const status=addStatus(couponWorkspace);
  try {
    const {coupons}=await server.call('coupon-list');
    const form=catalogElement('form');
    const picker=workflowSelect(localized('Editar un cupón','Edit a coupon'),'picker',
      [['',localized('Nuevo cupón','New coupon')],...coupons.map(item=>[item.code,item.code])],'');
    couponWorkspace.append(picker,form);
    function draw(){
      const item=coupons.find(entry=>entry.code===picker.querySelector('select').value);
      form.replaceChildren(
        workflowField(localized('Código','Code'),'code',item?.code||'',{required:true,limit:24,readOnly:Boolean(item)}),
        workflowSelect(localized('Tipo de descuento','Discount type'),'kind',[
          ['percent',localized('Porcentaje','Percentage')],['fixed',localized('Monto fijo en USD','Fixed amount in USD')]],item?.kind||'percent'),
        workflowField(localized('Valor','Value'),'amount',item?.kind==='fixed'?item.amount/100:item?.amount||10,{type:'number',min:'.01',step:'.01',required:true}),
        workflowField(localized('Vencimiento','Expiration'),'expires',item?.expires_on||todayPlus(30),{type:'date',required:true}),
        workflowField(localized('Activo','Active'),'enabled',item ? Number(item.enabled) : true,{type:'checkbox'}),
        workflowSubmit(localized('Guardar cupón','Save coupon'))
      );
    }
    picker.onchange=draw; draw();
    bindWorkflowForm(form,status,async values=>{
      const data=Object.fromEntries(values);
      if(data.kind==='fixed') data.amount=asCents(data.amount);
      await server.call('coupon-save',{...data,enabled:values.has('enabled')?'1':'0'});
      await loadCoupons();
    });
  } catch(error){status.textContent=server.error(error);}
}
async function loadReviews() {
  reviewWorkspace.replaceChildren(catalogElement('h3',localized('Reseñas de compras verificadas','Verified purchase reviews')));
  const status=addStatus(reviewWorkspace);
  try{
    const {reviews}=await server.call('reviews-admin');
    if(!reviews.length)status.textContent=localized('Aún no hay reseñas.','No reviews yet.');
    for(const item of reviews){
      const card=catalogElement('article','','workflow-review');
      card.append(catalogElement('strong',item.name+' · '+item.rating+'/5 · '+(item.slug||localized('Proyecto a medida','Custom project'))),catalogElement('p',item.comment));
      if (!item.slug) card.append(catalogElement('p',localized('Reseña del servicio visible en este panel.','Service review visible in this dashboard.'),'hint'));
      else card.append(catalogButton(Number(item.published)?localized('Ocultar','Hide'):localized('Publicar','Publish'),async ()=>{
        try {await server.call('review-publish',{id:item.id,published:Number(item.published)?'0':'1'});await loadReviews();}
        catch(error){status.textContent=server.error(error);}
      }));
      reviewWorkspace.append(card);
    }
  }catch(error){status.textContent=server.error(error);}
}
async function loadProduction(){
  clearInterval(productionTimer);
  productionWorkspace.replaceChildren(catalogElement('h3',localized('Producción · Snapmaker U1','Production · Snapmaker U1')));
  const monitor=addStatus(productionWorkspace);
  const jobList=catalogElement('div');
  productionWorkspace.append(jobList);
  let currentJobs=[];
  async function refreshPrinter(){
    if(productionWorkspace.hidden || productionWorkspace.closest('[hidden]') || document.hidden) return;
    try{
      const printer=await server.call('printer-status');
      if(printer.connection==='online'){
        const file=printer.filename?.split(/[\\/]/).pop();
        const match=file && currentJobs.find(job=>job.file===file);
        monitor.textContent=[localized('U1 conectada','U1 connected'),printer.state,printer.progress===null?'':printer.progress+'%',file,
          match && localized('Pedido ','Order ')+match.id.slice(0,8)].filter(Boolean).join(' · ');
      }else monitor.textContent=printer.connection==='unconfigured' ? localized('Monitor sin configurar. La cola de producción está disponible.','Monitor not configured. The production queue is available.') :
        localized('U1 sin conexión o sin acceso al monitor.','U1 offline or monitor unavailable.');
    }catch(error){monitor.textContent=server.error(error);}
  }
  try{
    const {jobs}=await server.call('production');
    currentJobs=jobs;
    if(!jobs.length)jobList.textContent=localized('Los pedidos aprobados aparecen aquí.','Approved orders appear here.');
    for(const job of jobs){
      const card=catalogElement('article','','workflow-review');
      const design = job.design;
      const title = localized(design.product, design.productEn || design.product) || localized('Proyecto a medida','Custom project');
      card.append(catalogElement('strong',title+' · '+job.id.slice(0,8)));
      const details = catalogElement('dl');
      for (const [label, value] of [
        [localized('Cliente','Customer'), job.customer?.name],
        [localized('Correo','Email'), job.customer?.email],
        [localized('Teléfono','Phone'), job.customer?.phone],
        [localized('Cantidad','Quantity'), String(job.quantity)],
        [localized('Descripción','Description'), design.description],
        [localized('Texto personalizado','Custom text'), design.design],
        [localized('Color de base','Base color'), design.base && translate(design.base)],
        [localized('Color del texto','Text color'), design.letters && translate(design.letters)],
        [localized('Notas del cliente','Customer notes'), design.notes],
        [localized('Alcance y entrega acordados','Agreed scope and delivery'), job.acceptedTerms],
      ]) {
        if (!value) continue;
        const term = catalogElement('dt', label);
        const description = catalogElement('dd', value);
        term.style.fontWeight = '700';
        description.style.cssText = 'margin:2px 0 10px;white-space:pre-wrap;overflow-wrap:anywhere';
        details.append(term, description);
      }
      card.append(details);
      if (job.hasImage) {
        const reference = catalogElement('a', localized('Ver imagen de referencia','View reference image'), 'btn outline');
        reference.href = '/api.php?action=image&id='+encodeURIComponent(job.id);
        reference.target = '_blank';
        reference.rel = 'noopener';
        card.append(reference);
      }
      if(job.file){
        const download=catalogElement('a',job.file);
        download.href='/api.php?action=production-file&id='+encodeURIComponent(job.id);
        card.append(download);
      }
      const form=catalogElement('form');
      form.append(workflowField(localized('Fecha de entrega','Delivery date'),'due',job.due,{type:'date',required:true}),
        workflowField(localized('Colores por cabezal','Colors by toolhead'),'colors',job.colors,{limit:400}),
        workflowSelect(localized('Estado','Status'),'status',[
          ['confirmed',localized('Confirmado','Confirmed')],['printing',localized('En impresión','Printing')],['delivered',localized('Entregado','Delivered')]],job.status),
        workflowField(localized('Archivo STL, 3MF o G-code (máx. 2 MB)','STL, 3MF or G-code file (up to 2 MB)'),'file','',{type:'file',accept:'.stl,.3mf,.gcode'}),
        workflowSubmit(localized('Guardar cambios','Save changes')));
      const feedback=addStatus(form);
      bindWorkflowForm(form,feedback,async values=>{
        await server.call('production-save',{id:job.id,...Object.fromEntries(values)});
        await loadProduction();
      });
      card.append(form);
      if (job.status === 'printing') {
        const trackingForm = catalogElement('form');
        trackingForm.append(workflowField(localized('Número de seguimiento (tracking)','Tracking number'),'tracking',job.tracking || '',{limit:120}),
          workflowSubmit(localized('Guardar seguimiento','Save tracking')));
        const trackingStatus = addStatus(trackingForm);
        bindWorkflowForm(trackingForm, trackingStatus, async values => {
          await server.call('production-tracking',{id:job.id,tracking:values.get('tracking')});
          trackingStatus.textContent = localized('Seguimiento guardado.','Tracking saved.');
        });
        card.append(trackingForm);
      }
      jobList.append(card);
    }
  }catch(error){jobList.textContent=server.error(error);}
  await refreshPrinter();
  if(!productionWorkspace.hidden) productionTimer=setInterval(refreshPrinter,10000);
}

