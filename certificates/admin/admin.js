import { connect } from '../firebase.js';
import { downloadPDF, verificationURL } from './pdf.js';
const $=id=>document.getElementById(id);
const defaultProgram='Taller de Escritura y Publicación Científica';
const today=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const dateOK=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const tokenOK=s=>/^[a-f0-9]{32}$/.test(s);
const numberOK=s=>/^BP-\d{4}-\d{3,}$/.test(s);
const idFor=(year,n)=>'BP-'+year+'-'+String(n).padStart(3,'0');
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const publicRecord=r=>({schema:1,number:r.number,recipient:r.recipient,program:r.program,issuedOn:r.issuedOn,hours:r.hours,status:r.status});
function validate(r){
  if(!r.recipient||r.recipient.length>160||!r.program||r.program.length>220||!dateOK(r.issuedOn)||r.issuedOn>today()||!Number.isFinite(r.hours)||r.hours<=0||r.hours>10000)throw new Error('Revisa el nombre, programa, fecha e intensidad horaria.');
}
let f,db,auth,session,records=[],editing=null,busy=false,previewRequest=0;
function message(s='',error=false){$('message').textContent=s;$('message').classList.toggle('error',error);}
function signatureKey(){return 'bioportal.certificateSignature.'+session.currentUser.uid;}
function storedSignature(){return localStorage.getItem(signatureKey())||'';}
function signatureStatus(){
  const saved=Boolean(storedSignature());
  $('signatureStatus').textContent=saved?'Firma guardada en este navegador. Se incluirá automáticamente en los certificados privados.':'Selecciona tu firma antes de emitir o descargar un certificado.';
  $('removeSignature').hidden=!saved;
}
function requiredSignature(){
  const signature=storedSignature();
  if(!signature)throw new Error('Selecciona tu firma antes de emitir o descargar un certificado.');
  return signature;
}
async function saveSignature(file){
  if(!file)return;
  if(!['image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Selecciona una firma PNG o WebP de hasta 5 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    const factor=Math.min(1,1000/bitmap.width,400/bitmap.height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*factor));canvas.height=Math.max(1,Math.round(bitmap.height*factor));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    localStorage.setItem(signatureKey(),canvas.toDataURL('image/png'));
  }finally{bitmap.close();}
  signatureStatus();message('Firma guardada.');
}
function doc(collection,id){return f.doc(db,collection,id);}
function buttons(disabled){document.querySelectorAll('button').forEach(b=>b.disabled=disabled);}
async function task(fn){
  if(busy)return;busy=true;buttons(true);message();
  try{await fn();}catch(e){message(e.message||String(e),true);}finally{busy=false;buttons(false);}
}
async function nextID(){
  if(editing)return;
  const req=++previewRequest,year=$('date').value.slice(0,4);
  if(!/^\d{4}$/.test(year))return;
  const snap=await f.getDocFromServer(doc('bpCounters',year));
  if(req===previewRequest&&!editing)$('number').value=idFor(year,(snap.exists()?snap.data().last:0)+1);
}
async function reset(){
  editing=null;$('certificateForm').reset();$('program').value=defaultProgram;$('date').value=today();$('date').max=today();
  $('formHeading').textContent='Nuevo certificado';$('save').textContent='Emitir y descargar PDF';
  await nextID();
}
async function refresh(){
  const q=await f.getDocsFromServer(f.collection(db,'bpPrivate'));
  records=q.docs.map(d=>d.data()).sort((a,b)=>b.number.localeCompare(a.number,undefined,{numeric:true}));render();
}
function render(){
  const container=$('records');container.replaceChildren();const query=$('search').value.trim().toLowerCase();
  for(const r of records.filter(r=>(r.number+' '+r.recipient).toLowerCase().includes(query))){
    const item=document.createElement('article');item.className='record';
    const title=document.createElement('strong');title.textContent=r.number+' · '+r.recipient;item.append(title);
    const info=document.createElement('p');info.textContent=(r.status==='revoked'?'Revocado':'Vigente')+' · '+r.issuedOn+' · '+r.hours+' h';item.append(info);
    const action=(title,fn)=>{const b=document.createElement('button');b.textContent=title;b.className='secondary';b.onclick=()=>task(fn);item.append(b);};
    action('Editar',async()=>{
      editing=r;previewRequest++;$('number').value=r.number;$('recipient').value=r.recipient;$('identity').value=r.identity||'';$('program').value=r.program;$('date').value=r.issuedOn;$('hours').value=r.hours;$('consent').checked=true;
      $('formHeading').textContent='Editar '+r.number;$('save').textContent=r.status==='revoked'?'Guardar cambios':'Guardar y descargar PDF';$('recipient').focus();
    });
    if(r.status==='valid'){
      action('PDF',async()=>{if(!r.identity)throw new Error('Añade el documento de identidad antes de descargar.');await downloadPDF(r,{signature:requiredSignature()});});
      action('Revocar',async()=>{
        if(!confirm('¿Revocar '+r.number+'? El enlace seguirá funcionando, pero aparecerá como revocado.'))return;
        await update(r,{...r,status:'revoked'});await refresh();await reset();message('Certificado revocado.');
      });
    }
    action('Copiar enlace',async()=>{await navigator.clipboard.writeText(verificationURL(r.token));message('Enlace copiado.');});
    container.append(item);
  }
  if(!container.children.length)container.textContent='No hay registros.';
}
async function issue(values){
  const year=values.issuedOn.slice(0,4),code=token();
  return f.runTransaction(db,async tx=>{
    const counter=doc('bpCounters',year),snap=await tx.get(counter);
    const n=(snap.exists()?snap.data().last:0)+1;
    const number=idFor(year,n),priv=doc('bpPrivate',number),pub=doc('bpPublic',code);
    if((await tx.get(priv)).exists()||(await tx.get(pub)).exists())throw new Error('Conflicto en el registro. Revisa la numeración antes de continuar.');
    const r={...values,number,token:code,status:'valid',revision:1};
    tx.set(counter,{last:n});tx.set(priv,r);tx.set(pub,publicRecord(r));return r;
  });
}
async function update(original,values){
  return f.runTransaction(db,async tx=>{
    const priv=doc('bpPrivate',original.number),snap=await tx.get(priv);
    if(!snap.exists()||snap.data().revision!==original.revision)throw new Error('El registro cambió en otra sesión. Actualiza la página antes de editarlo.');
    const r={...values,number:original.number,token:original.token,revision:original.revision+1};
    if(r.issuedOn.slice(0,4)!==original.number.slice(3,7))throw new Error('El año de expedición debe coincidir con el número original.');
    tx.set(priv,r);tx.set(doc('bpPublic',r.token),publicRecord(r));return r;
  });
}
async function initialize(){
  if(!$('confirmed').checked)throw new Error('Confirma que incluiste todos los registros anteriores.');
  const files=Array.from($('legacy').files);
  if(files.length>8)throw new Error('Contacta al administrador para importar más de 8 registros.');
  const imported=[],ids=new Set(),tokens=new Set(),max={};
  for(const file of files){
    const code=file.name.replace(/\.json$/i,'');const data=JSON.parse(await file.text());
    if(!tokenOK(code)||!numberOK(data.number)||data.schema!==1||!['valid','revoked'].includes(data.status)||ids.has(data.number)||tokens.has(code))throw new Error('Archivo inválido o duplicado: '+file.name);
    validate(data);ids.add(data.number);tokens.add(code);
    const n=Number(data.number.split('-')[2]);if(!Number.isSafeInteger(n)||data.number!==idFor(data.number.slice(3,7),n))throw new Error('Número no canónico: '+data.number);
    const year=data.number.slice(3,7);max[year]=Math.max(max[year]||0,n);
    imported.push({...publicRecord(data),identity:'',token:code,revision:1});
  }
  await f.runTransaction(db,async tx=>{
    const setting=doc('bpSettings','registry');if((await tx.get(setting)).exists())throw new Error('El registro ya fue inicializado.');
    for(const r of imported){if((await tx.get(doc('bpPrivate',r.number))).exists()||(await tx.get(doc('bpPublic',r.token))).exists())throw new Error('Conflicto con '+r.number);}
    const counters=[];
    for(const [year,n] of Object.entries(max)){const ref=doc('bpCounters',year),snap=await tx.get(ref);counters.push([ref,Math.max(n,snap.exists()?snap.data().last:0)]);}
    for(const r of imported){tx.set(doc('bpPrivate',r.number),r);tx.set(doc('bpPublic',r.token),publicRecord(r));}
    for(const [ref,last] of counters)tx.set(ref,{last});tx.set(setting,{initialized:true});
  });
  await showRegistry();message('Registro inicializado. Los enlaces anteriores se conservan.');
}
async function showRegistry(){
  const settings=await f.getDocFromServer(doc('bpSettings','registry'));
  $('migration').hidden=settings.exists();$('workspace').hidden=!settings.exists();
  if(settings.exists()){signatureStatus();await refresh();await reset();}
}
async function boot(){
  try{
    ({f,db,auth,session}=await connect());
    $('loginForm').onsubmit=e=>{e.preventDefault();task(async()=>{await auth.signInWithEmailAndPassword(session,$('email').value,$('password').value);$('password').value='';});};
    $('logout').onclick=()=>task(async()=>{await auth.signOut(session);});
    $('import').onclick=()=>task(initialize);
    $('search').oninput=render;$('date').onchange=()=>task(nextID);
    $('newCertificate').onclick=()=>task(reset);
    $('signatureFile').onchange=()=>{const file=$('signatureFile').files[0];$('signatureFile').value='';task(()=>saveSignature(file));};
    $('removeSignature').onclick=()=>task(async()=>{localStorage.removeItem(signatureKey());signatureStatus();message('Firma eliminada de este navegador.');});
    $('certificateForm').onsubmit=e=>{e.preventDefault();task(async()=>{
      const values={recipient:$('recipient').value.trim(),identity:$('identity').value.trim(),program:$('program').value.trim(),issuedOn:$('date').value,hours:Number($('hours').value)};
      validate(values);if(!values.identity||!$('consent').checked)throw new Error('Completa el documento y confirma la autorización.');
      const signature=editing?.status==='revoked'?null:requiredSignature();
      const r=editing?await update(editing,{...values,status:editing.status}):await issue(values);
      message('Guardado: '+r.number+'.');await refresh();await reset();
      if(r.status==='valid'){
        try{await downloadPDF(r,{signature});}catch(e){message(r.number+' se guardó correctamente. Descarga pendiente: '+e.message,true);}
      }
    });};
    auth.onAuthStateChanged(session,async user=>{
      $('login').hidden=!!user;$('dashboard').hidden=true;$('workspace').hidden=true;$('migration').hidden=true;
      records=[];editing=null;$('records').replaceChildren();$('certificateForm').reset();$('signatureFile').value='';$('signatureStatus').textContent='';
      if(!user)return;
      try{await showRegistry();$('account').textContent=user.email||'Administrador';$('dashboard').hidden=false;}
      catch(e){await auth.signOut(session);message('Acceso denegado o configuración incompleta: '+e.message,true);}
    });
  }catch(e){message(e.message,true);$('loginForm').querySelector('button').disabled=true;}
}
boot();
