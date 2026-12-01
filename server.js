onst express=require('express'),Database=require('better-sqlite3'),multer=require('multer'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const {ADMIN_EMAIL,ADMIN_PASSWORD,SESSION_SECRET}=process.env;
if(!ADMIN_EMAIL||!ADMIN_PASSWORD||!SESSION_SECRET||SESSION_SECRET.length<32){console.error('Configurá ADMIN_EMAIL, ADMIN_PASSWORD y SESSION_SECRET (32+ caracteres).');process.exit(1)}
const DATA=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(DATA+'/uploads',{recursive:true});
const db=new Database(DATA+'/store.db');db.exec('CREATE TABLE IF NOT EXISTS docs(col TEXT,id TEXT,data TEXT,PRIMARY KEY(col,id))');
const sign=v=>v+'.'+crypto.createHmac('sha256',SESSION_SECRET).update(v).digest('hex');
const unsign=s=>{if(!s)return null;const i=s.lastIndexOf('.'),v=s.slice(0,i);return sign(v)===s?v:null};
const h=x=>crypto.createHash('sha256').update(String(x)).digest(),eq=(a,b)=>crypto.timingSafeEqual(h(a),h(b));
const ck=r=>Object.fromEntries((r.headers.cookie||'').split(';').map(c=>c.trim()).filter(Boolean).map(c=>{const i=c.indexOf('=');return[c.slice(0,i),decodeURIComponent(c.slice(i+1))]}));
const app=express();app.set('trust proxy',1);app.disable('x-powered-by');app.use(express.json({limit:'1mb'}));
app.use((q,s,n)=>{s.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});
 const c=ck(q),opt='; Path=/; HttpOnly; SameSite=Lax'+(q.secure?'; Secure':'');
 let uid=unsign(c.fs_uid);if(!uid){uid='u'+crypto.randomBytes(12).toString('hex');s.append('Set-Cookie','fs_uid='+encodeURIComponent(sign(uid))+opt+'; Max-Age=31536000')}
 q.uid=uid;const a=unsign(c.fs_admin);q.admin=!!a&&a.startsWith('admin:')&&+a.split(':')[1]>Date.now();q.opt=opt;n()});
const tries={};
app.post('/api/login',(q,s)=>{const k=q.ip,t=tries[k]=(tries[k]||[]).filter(x=>x>Date.now()-9e5);if(t.length>=8)return s.status(429).json({error:'Demasiados intentos'});
 const{email='',password=''}=q.body||{};if(eq(email.toLowerCase(),ADMIN_EMAIL.toLowerCase())&eq(password,ADMIN_PASSWORD)){const exp=Date.now()+12*36e5;s.append('Set-Cookie','fs_admin='+encodeURIComponent(sign('admin:'+exp))+q.opt+'; Max-Age=43200');return s.json({ok:true})}
 t.push(Date.now());s.status(401).json({error:'Datos incorrectos'})});
app.post('/api/logout',(q,s)=>{s.append('Set-Cookie','fs_admin=; Max-Age=0'+q.opt);s.json({ok:true})});
app.get('/api/me',(q,s)=>s.json({admin:q.admin,uid:q.uid}));
const PUB=['products','settings'],OWN=['orders','messages'];
const can=(q,col,id,write)=>PUB.includes(col)?(!write||q.admin):OWN.includes(col)?(q.admin||(id&&id===q.uid)):false;
app.get('/api/c/:col',(q,s)=>{const c=q.params.col;if(!(PUB.includes(c)||q.admin&&OWN.includes(c)))return s.status(403).json({error:'No permitido'});
 s.json(db.prepare('SELECT id,data FROM docs WHERE col=?').all(c).map(r=>({id:r.id,data:JSON.parse(r.data)})))});
app.get('/api/c/:col/:id',(q,s)=>{const{col,id}=q.params;if(!can(q,col,id,false))return s.status(403).json({error:'No permitido'});
 const r=db.prepare('SELECT data FROM docs WHERE col=? AND id=?').get(col,id);r?s.json(JSON.parse(r.data)):s.status(404).json({error:'No existe'})});
const put=db.prepare('INSERT INTO docs(col,id,data) VALUES(?,?,?) ON CONFLICT(col,id) DO UPDATE SET data=excluded.data');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sent={};
async function notify(o,uid){const key=process.env.RESEND_API_KEY;if(!key)return;const t=sent[uid]=(sent[uid]||[]).filter(x=>x>Date.now()-36e5);if(t.length>=3)return;t.push(Date.now());
 const m=n=>'$'+Number(n||0).toLocaleString('es-AR'),it=(o.items||[]).map(i=>esc(i.name)+' ×'+esc(i.q)+' ('+m(i.price)+')').join('<br>');
 const html=`<h2>Nuevo pedido en Feria Sophie</h2><p style="font-size:18px"><b>Medio de pago: ${esc(o.payment)}</b></p><p><b>${esc(o.name)}</b><br>${esc(o.email)} · ${esc(o.phone)}</p><p>${esc(o.address)} ${esc(o.number)} ${esc(o.floor)}, ${esc(o.city)}, ${esc(o.province)} (${esc(o.zip)})<br>Indicaciones: ${esc(o.notes)}</p><p>${it}</p><p>Envío: ${esc((o.shipping||{}).name)} ${m((o.shipping||{}).price)}<br><b>Total: ${m(o.total)}</b><br>Pago: ${esc(o.payment)}</p><p>Entrá al panel (Acceso administrador → Admin → Pedidos) para gestionarlo.</p>`;
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MAIL_FROM||'Feria Sophie <onboarding@resend.dev>',to:[process.env.NOTIFY_EMAIL||ADMIN_EMAIL],subject:'Nuevo pedido de '+String(o.name||'').slice(0,60)+' · '+String(o.payment||'').slice(0,30),html})});if(!r.ok)console.error('Resend:',r.status,await r.text())}catch(e){console.error('Error enviando mail',e.message)}}
app.put('/api/c/:col/:id',(q,s)=>{const{col,id}=q.params;if(!can(q,col,id,true))return s.status(403).json({error:'No permitido'});
 let fresh=[];if(col==='orders'&&!q.admin){const r=db.prepare('SELECT data FROM docs WHERE col=? AND id=?').get(col,id),old=new Set(((r?JSON.parse(r.data):{}).list||[]).map(o=>o.oid));fresh=((q.body||{}).list||[]).filter(o=>o&&o.oid&&!old.has(o.oid))}
 put.run(col,id,JSON.stringify(q.body||{}));s.json({ok:true});fresh.slice(0,1).forEach(o=>notify(o,q.uid))});
app.patch('/api/c/:col/:id',(q,s)=>{const{col,id}=q.params;if(!can(q,col,id,true))return s.status(403).json({error:'No permitido'});
 const r=db.prepare('SELECT data FROM docs WHERE col=? AND id=?').get(col,id);put.run(col,id,JSON.stringify({...(r?JSON.parse(r.data):{}),...q.body}));s.json({ok:true})});
app.delete('/api/c/:col/:id',(q,s)=>{if(!q.admin)return s.status(403).json({error:'No permitido'});db.prepare('DELETE FROM docs WHERE col=? AND id=?').run(q.params.col,q.params.id);s.json({ok:true})});
const EXT={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
const up=multer({storage:multer.diskStorage({destination:DATA+'/uploads',filename:(q,f,cb)=>cb(null,crypto.randomBytes(10).toString('hex')+EXT[f.mimetype])}),limits:{fileSize:8e6},fileFilter:(q,f,cb)=>cb(null,!!EXT[f.mimetype])});
app.post('/api/upload',(q,s,n)=>q.admin?n():s.status(403).json({error:'No permitido'}),up.single('file'),(q,s)=>q.file?s.json({url:'/uploads/'+q.file.filename}):s.status(400).json({error:'Subí JPG, PNG o WEBP (máx. 8 MB)'}));
/* Integraciones pendientes: ver README */
app.get('/api/shipping/quote',(q,s)=>s.status(501).json({error:'Cotizador de envíos no configurado'}));
app.post('/api/mp/preference',(q,s)=>s.status(501).json({error:'Mercado Pago no configurado'}));
app.use('/uploads',express.static(DATA+'/uploads',{maxAge:'30d'}));
app.use(express.static(path.join(__dirname,'public'),{extensions:['html']}));
app.listen(process.env.PORT||3000,()=>console.log('Feria Sophie lista'));
