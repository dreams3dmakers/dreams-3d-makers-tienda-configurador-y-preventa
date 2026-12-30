'use strict';
const token=location.hash.slice(1);
const language=document.getElementById('language');
language.value=new URLSearchParams(location.search).get('lang')==='en'?'en':'es';
const tr=(es,en)=>language.value==='en'?en:es;
const content=document.getElementById('content');
const notice=document.getElementById('notice');
const amount=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const moneyText=cents=>amount.format(cents/100)+' USD';
let responseData,csrf,submitting=false;
const labels={
  open:['Pendiente de tu respuesta','Waiting for your response'],accepted:['Cotización aceptada','Quote accepted'],
  changes:['Cambio solicitado','Change requested'],expired:['Cotización vencida','Quote expired'],
  rejected:['Solicitud rechazada','Request declined'],cancelled:['Pedido cancelado','Order cancelled'],
  superseded:['Cotización reemplazada. Pide el enlace más reciente.','Quote replaced. Ask for the latest link.'],
  confirmed:['Confirmado','Confirmed'],printing:['En impresión','Printing'],delivered:['Entregado','Delivered']
};
function element(tag,text){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  return node;
}
async function call(action,values){
  const params=new URLSearchParams({action});
  const options={cache:'no-store',referrerPolicy:'no-referrer'};
  if(values){
    if(!csrf)csrf=(await call('session')).csrf;
    options.method='POST';
    options.headers={'X-CSRF-Token':csrf};
    options.body=new URLSearchParams({token,...values});
  }else if(action==='quote') params.set('token',token);
  const res=await fetch('/api.php?'+params,options);
  const payload=await res.json();
  if(!res.ok){
    if(payload.error==='session')csrf=null;
    throw Error(payload.error);
  }
  return payload;
}
function button(text,handler,primary=false){
  const node=element('button',text);
  node.type='button';if(primary)node.className='primary';
  if(handler)node.onclick=handler;
  return node;
}
function textarea(name,label,max){
  const wrap=element('label',label),field=element('textarea');
  field.name=name;field.required=true;field.maxLength=max;field.rows=3;wrap.append(field);
  return wrap;
}
function bind(form,submit,handler){
  submit.type='submit';
  form.append(submit);
  form.addEventListener('submit',event=>{event.preventDefault();handler(Object.fromEntries(new FormData(form)));});
}
async function act(action,data){
  if(submitting)return;
  submitting=true;
  notice.textContent=tr('Guardando…','Saving…');
  try{responseData=await call(action,data);if(action==='quote-decision')responseData=await call('quote');render();notice.textContent=action==='review-create' ? tr('Reseña enviada.','Review submitted.') : '';}
  catch(error){
    const messages={closed:['Esta cotización ya no admite cambios.','This quote no longer accepts changes.'],
      stock:['Ya no hay suficientes unidades. Escribe al taller para ajustar tu pedido.','There are not enough units left. Contact the shop to update your order.'],
      invalid:['Revisa los datos ingresados.','Check the details you entered.']};
    notice.textContent=tr(...(messages[error.message]||['No se pudo guardar. Intenta de nuevo.','Could not save. Try again.']));
  }finally{submitting=false;}
}
async function pay(){
  if(submitting)return;
  submitting=true;
  notice.textContent=tr('Abriendo el pago seguro…','Opening secure payment…');
  try{location.assign((await call('quote-pay',{lang:language.value})).url);}
  catch{notice.textContent=tr('No se pudo abrir el pago. Intenta de nuevo o escribe al taller.','Could not open the payment. Try again or contact the shop.');}
  finally{submitting=false;}
}
function paymentSection(payment){
  const nodes=[];
  if(payment.test&&(payment.enabled||payment.paid))nodes.push(element('p',tr('Modo de prueba: no se cobra dinero real.','Test mode: no real money is charged.')));
  if(payment.paid)nodes.push(element('p',tr('Pagado en línea: ','Paid online: ')+moneyText(payment.paid)+(payment.rest?tr(' · Falta: ',' · Remaining: ')+moneyText(payment.rest):'')));
  if(payment.enabled){
    const label=payment.kind==='deposit'?tr('Pagar anticipo del 50 %: ','Pay 50% deposit: '):tr('Pagar el resto: ','Pay the balance: ');
    const actions=element('div');actions.className='actions';
    actions.append(button(label+moneyText(payment.due),pay,true));
    nodes.push(actions,element('p',tr('El pago se hace en la página segura de Stripe. No vemos ni guardamos los datos de tu tarjeta.','You pay on Stripe\'s secure page. We never see or store your card details.')));
  }
  return nodes;
}
function render(){
  document.documentElement.lang=language.value;
  document.getElementById('heading').textContent=tr('Tu cotización','Your quote');
  document.title='Dreams 3D Makers · '+tr('Cotización','Quote');
  if(!responseData)return;
  const {quote,design,status,quantity,canReview,reviewed}=responseData;
  const state=element('p',tr(...labels[quote.decision]));
  state.className='status';
  const rows=element('dl');
  for(const [name,value] of [[tr('Diseño','Design'),quote.designFee],[tr('Fabricación','Production'),quote.printFee],
    [tr('Entrega','Delivery'),quote.deliveryFee],[tr('Descuento','Discount'),-quote.discount],[tr('Total','Total'),quote.total]]){
    const term=element('dt',name),price=element('dd',moneyText(value));
    if(name==='Total')term.className=price.className='total';
    rows.append(term,price);
  }
  const product=tr(design.product,design.productEn||design.product)||tr('Proyecto a medida','Custom project');
  const breakdown=[product,design.design,design.base,design.letters,quantity+' '+tr('unidades','units')].filter(Boolean).join(' · ');
  content.replaceChildren(state,element('p',breakdown));
  if(design.description)content.append(element('p',design.description));
  content.append(rows,element('p',tr('Entrega prevista: ','Estimated delivery: ')+quote.due+'\n'+tr('Válida hasta: ','Valid through: ')+quote.expires),element('p',quote.terms));
  if(quote.note)content.append(element('p',tr('Tu solicitud de cambio: ','Your change request: ')+quote.note));
  if(quote.decision==='open'){
    const actions=element('div');actions.className='actions';
    const accept=button(tr('Aceptar cotización','Accept quote'),()=>act('quote-decision',{decision:'accepted'}),true);
    const changes=element('form');changes.hidden=true;
    changes.append(textarea('note',tr('¿Qué quieres cambiar?','What would you like to change?'),1800));
    bind(changes,button(tr('Enviar cambios','Send changes'),null,true),values=>act('quote-decision',{decision:'changes',...values}));
    actions.append(accept,button(tr('Pedir un cambio','Request a change'),()=>{changes.hidden=!changes.hidden;if(!changes.hidden)changes.querySelector('textarea').focus();}));
    content.append(element('p',tr('Al aceptar se confirma tu pedido. Si necesitas un ajuste, envía una nota al taller.','Accepting confirms your order. To request an adjustment, send a note to the shop.')),actions,changes);
  }
  if(quote.decision==='accepted'&&labels[status])content.append(element('p',tr('Estado del pedido: ','Order status: ')+tr(...labels[status])));
  if(responseData.payment)content.append(...paymentSection(responseData.payment));
  if(quote.decision==='changes')content.append(element('p',tr('Tu nota quedó registrada. El taller puede enviarte una cotización actualizada.','Your note was recorded. The shop can send you an updated quote.')));
  if(canReview){
    const form=element('form');
    const label=element('label',tr('Calificación','Rating'));
    const rating=element('select');rating.name='rating';
    for(const n of [5,4,3,2,1]){const option=element('option',n+' / 5');option.value=n;rating.append(option);}
    label.append(rating);
    form.append(element('h2',tr('Escribe una reseña','Write a review')),label,textarea('comment',tr('Tu experiencia','Your experience'),1500));
    bind(form,button(tr('Enviar reseña','Send review'),null,true),values=>act('review-create',values));
    content.append(form);
  }else if(reviewed)content.append(element('p',tr('Ya recibimos tu reseña.','We received your review.')));
}
language.onchange=()=>{
  const url=new URL(location.href);url.searchParams.set('lang',language.value);
  history.replaceState(null,'',url);
  render();
};
render();
call('home').then(({home})=>{
  if (!home?.logo) return;
  const logo = document.getElementById('quote-logo');
  logo.addEventListener('load',()=>{logo.hidden=false;},{once:true});
  logo.src='/api.php?action=slide-image&id='+encodeURIComponent(home.logo)+'&w=160';
}).catch(()=>{});
if(/^[a-f0-9]{64}$/i.test(token))call('quote').then(async data=>{
  responseData=data;render();
  const expected=Number(new URLSearchParams(location.search).get('pago'));
  if(!expected)return;
  const arrived=()=>(responseData.payment?.paid||0)>=expected;
  // Stripe confirms the payment to the shop separately, usually within seconds.
  for(let i=0;i<5&&!arrived();i++){
    notice.textContent=tr('Confirmando tu pago…','Confirming your payment…');
    await new Promise(done=>setTimeout(done,2000));
    responseData=await call('quote');
  }
  render();
  notice.textContent=arrived()?tr('Recibimos tu pago. ¡Gracias!','We received your payment. Thank you!'):
    tr('Tu pago se está confirmando. Vuelve a abrir este enlace en unos minutos.','Your payment is being confirmed. Open this link again in a few minutes.');
  const url=new URL(location.href);url.searchParams.delete('pago');history.replaceState(null,'',url);
}).catch(()=>{
  notice.textContent=tr('El enlace no está disponible. Pide uno nuevo al taller.','This link is unavailable. Ask the shop for a new link.');
});
else notice.textContent=tr('Falta el enlace privado de tu cotización.','Your private quote link is missing.');

