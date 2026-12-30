'use strict';
const {execFileSync} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname,'..'), state = path.join(root,'dev/state');
const base = 'http://127.0.0.1:8010';
const env = {...process.env,D3_CONFIG:path.join(root,'dev/config.php')};
const php = (file,...args) => execFileSync('php',['-d','sendmail_path=' + path.join(root,'dev/sendmail.sh'),path.join(root,file),...args],{env,encoding:'utf8'});
const sql = text => execFileSync('mariadb',['-h127.0.0.1','-P3307','-ud3','-plocal-only','d3_test','-N','-B','-e',text],{encoding:'utf8'}).trim();
const flag = (name,on) => on ? fs.writeFileSync(path.join(state,name),'') : fs.rmSync(path.join(state,name),{force:true});
function reset() {
  for (const name of ['offline','stripe-down','webhook-off','webhook-twice','mail-down']) flag(name,false);
  fs.rmSync(path.join(state,'mail'),{recursive:true,force:true});
  php('bin/migrate.php','down','--yes'); php('bin/migrate.php','up'); php('bin/seed.php');
  execFileSync('php',[path.join(root,'bin/admin.php'),'owner@example.test'],{env:{...env,D3_PASSWORD:'prueba-local-2027'}});
}
const mails = () => { try { return fs.readdirSync(path.join(state,'mail')).sort().map(name => {
  const raw = fs.readFileSync(path.join(state,'mail',name),'utf8'); const [head,...body] = raw.split(/\r?\n\r?\n/);
  const subject = head.replace(/\r?\n /g,'').match(/^Subject: (.*)$/m)[1].replace(/=\?UTF-8\?B\?([^?]*)\?=/g,(_,b) => Buffer.from(b,'base64').toString()).trim();
  return {to:head.match(/^To: (.*)$/m)[1].trim(),subject,body:Buffer.from(body.join('\n'),'base64').toString()}; }); } catch { return []; } };
class Client {
  cookie = ''; csrf = '';
  async raw(url,options = {}) { const r = await fetch(base + url,{redirect:'manual',...options,headers:{...options.headers,...(this.cookie ? {Cookie:this.cookie} : {})}}); const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0]; return r; }
  async start() { this.csrf = (await (await this.raw('/shop-api.php?a=session')).json()).csrf; return this; }
  async post(action,values,headers = {}) { if (!this.csrf) await this.start(); const r = await this.raw('/shop-api.php?a=' + action,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':this.csrf,...headers},body:JSON.stringify(values)}); return {status:r.status,data:await r.json()}; }
  async login() { const r = await this.post('login',{email:'owner@example.test',password:'prueba-local-2027'}); this.csrf = r.data.csrf; return this; }
}
const key = () => crypto.randomBytes(16).toString('hex');
const order = (more = {}) => ({key:key(),items:[{slug:'flexi-dragon',count:1,opts:{}}],total:2500,coupon:'',delivery:'pickup',lang:'en',name:'Ana Test',email:'ana@example.test',phone:'',notes:'',...more});
const pay = (url,card = '4242424242424242') => fetch(url,{method:'POST',redirect:'manual',body:new URLSearchParams({card})});
const signed = (event,secret = 'whsec_local',time = Math.floor(Date.now() / 1000)) => { const body = JSON.stringify(event); return fetch(base + '/shop-api.php?a=webhook',{method:'POST',body,headers:{'Stripe-Signature':`t=${time},v1=` + crypto.createHmac('sha256',secret).update(time + '.' + body).digest('hex')}}); };
module.exports = {root,state,base,php,sql,flag,reset,mails,Client,key,order,pay,signed};
