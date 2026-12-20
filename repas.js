import {initializeApp} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {getAuth,signInAnonymously,signOut} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {getFirestore,getDocsFromServer,doc,collection,getDocFromServer as read,setDoc,deleteDoc,serverTimestamp as stamp,onSnapshot,query,where,orderBy,limit,runTransaction,writeBatch,Timestamp} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
const app=initializeApp({apiKey:"AIzaSyC6bB0eIcEwMJhCNGqz8pVzM5HVHVgaueE",authDomain:"repas-17cca.firebaseapp.com",projectId:"repas-17cca",storageBucket:"repas-17cca.firebasestorage.app",messagingSenderId:"948532884345",appId:"1:948532884345:web:44c5507f5691922645b5a8"});
const auth=getAuth(app),db=getFirestore(app),$=document.getElementById("app");
const ref=(c,k)=>doc(db,c,k),col=c=>collection(db,c),own=()=>ref("sessions",auth.currentUser.uid);
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,"0")).join("");
let redraw=null,init="0000",locked=false;
let S={t:[],b:{},q:{},ev:[],l:[],s:{},c:{cut:"22:00",mode:"closed",url:""}},V={p:"home"},MEID=null,HOST=false,TICK,subs=[],proof,epoch=0;
const person=()=>S.t.find(t=>t.id===MEID), day=d=>Timestamp.fromDate(new Date(toIso(d)+"T00:00:00Z"));
function error(e){alert("Opération non confirmée. Vérifiez la connexion et vos droits. "+(e.code||e.message))}
function btn(label,f){return h("button",{class:"btn s",onclick:async e=>{const el=e.currentTarget;el.disabled=true;try{await f()}catch(x){error(x)}finally{el.disabled=false}}},label)}
function watch(q,f){
 let ready=false;
 return new Promise((resolve,reject)=>subs.push(onSnapshot(q,{includeMetadataChanges:true},snap=>{
  if(snap.metadata.hasPendingWrites||snap.metadata.fromCache)return;

  f(snap);if(!ready){ready=true;resolve();return}
  if(HOST){
   const badge=document.getElementById("requestsCount"),count=Object.keys(S.q).length;
   if(badge)badge.textContent=count?" ("+count+")":"";
   if(V.p==="hscan"||V.p==="hlist")redraw?.();
   if(V.p==="hreq"||V.p==="hlog")render();
   if(V.p==="htr"&&!document.activeElement.matches("input,select"))render();
   return
  }
  if(MEID&&(!person()?.on)){stop();$.replaceChildren(h("p",{},"Compte suspendu"),btn("Retour",logout));return}
  if(V.p==="grp"){redraw?.();return}
  if(V.p==="sheet"&&!saving&&!document.querySelector("video")){
   const d=tomorrow(),signature=JSON.stringify([S.b[d]?.[MEID],S.q[MEID+"_"+d],isOpen(),S.c.cut]);
   if(signature!==V.signature)render()
  }
 },e=>{if(!ready)reject(e);else{stop();$.replaceChildren(btn("Session interrompue · Reconnexion",logout))}})))
}
function stop(){subs.splice(0).forEach(f=>f());clearInterval(TICK);epoch++}
async function logout(){
 stop();$.replaceChildren();history.replaceState(null,"",location.href.split("#")[0]);
 try{await deleteDoc(own())}catch{}await signOut(auth);location.reload()
}
const rows=snap=>snap.docs.map(x=>({...x.data(),key:x.id,t:x.data().at?.toMillis()}));
async function sync(){
 const things=["bookings","requests"].map(c=>watch(HOST?col(c):query(col(c),where("id","==",MEID)),snap=>{
  if(c==="bookings"){S.b={};for(const b of rows(snap))(S.b[b.d]??={})[b.id]=b}
  else S.q=Object.fromEntries(rows(snap).map(x=>[x.key,{...x,s:"p"}]))
 }));
 if(HOST)things.push(watch(col("passes"),snap=>{S.s={};for(const b of rows(snap))(S.s[b.d+"|"+b.m]??={})[b.id]={ok:1,t:b.t}}),
 ...["logs","events"].map(c=>watch(query(col(c),orderBy("at","desc"),limit(300)),snap=>S[c=="logs"?"l":"ev"]=rows(snap))),
 watch(col("pins"),snap=>{S.first=new Set(rows(snap).filter(p=>p.first).map(p=>p.key))}));
 await Promise.all(things)
}
async function enter(t,p,m){
 if(!p)return;
 const lock="cmc.lock."+t.id, attempt=JSON.parse(sessionStorage.getItem(lock)||"{}");
 if(attempt.until>Date.now())return m.textContent="Trop d’essais. Réessayez dans 5 minutes.";
 m.textContent="Connexion…";
 try{
 const value=await hcid(t.id,p);
 await setDoc(own(),{id:t.id,proof:value});proof=value;sessionStorage.removeItem(lock);
 if(t.id==="@host"){HOST=true;init=(await read(ref("private","initial"))).data()?.code||"0000";await sync();return go(S.t.length?"hscan":"hset")}
 MEID=t.id;
 locked=(await read(ref("pins",MEID))).data().first;if(locked)return go("newpw",{id:MEID,first:true});
 await sync();route()
 }catch(e){
 if(e.code==="permission-denied"){let n=(attempt.n||0)+1;sessionStorage.setItem(lock,JSON.stringify(n>=5?{until:Date.now()+300000}:{n}))}
 m.textContent=e.code==="permission-denied"?"Accès refusé. Vérifiez le code et les règles.":"Connexion impossible : "+e.code}
}
async function change(t,old,a,b,m){
 if(!V.first&&await hc(t,old)!==proof)return m.textContent="Code actuel incorrect.";
 if(a.length<4||a!==b||await hc(t,a)===proof)return m.textContent="Choisissez un autre code (4 caractères min.) et confirmez-le.";
 try{
 const next=await hc(t,a);
 await setDoc(ref("pins",t.id),{proof:next,first:false});
 await setDoc(own(),{id:t.id,proof:next});proof=next;
 if(V.first){locked=false;await sync();route()}else go("profil",{id:t.id,ok:true})
 }catch(e){error(e)}
}
function route(){
 if(locked)return;
 const match=location.hash.match(SCANRE);
 if(HOST)return;
 if(match&&MEID)return checkIn(MEID,...match.slice(1));
 if(match)return go("scan",{d:match[1],m:match[2],t:match[3]});
 MEID?go("sheet",{id:MEID}):go("home")
}
async function checkIn(id,d,m,token){
 history.replaceState(null,"",location.href.split("#")[0]);$.textContent="Vérification…";
 const pass=ref("passes",id+"_"+d+"_"+m),ev=doc(col("events"));
 try{
 const r=await runTransaction(db,async tx=>{
  const prev=await tx.get(pass),r=prev.exists()?"dup":S.b[d]?.[id]?.[m]?"ok":"no";
  const data={id,d,m,token,r,at:stamp()};if(r==="ok")tx.set(pass,data);tx.set(ev,data);return r
 });go("res",{id,d,m,r})
 }catch(e){if(e.code!=="permission-denied")error(e);go("res",{id,d,m,r:"exp"})}
}
function res(){
 const failed=V.r==="exp";
 $.append(h("h1",{},person().name),h("p",{},ML[V.m]+" · "+fmt(V.d)),
 h("div",{class:"res "+(failed?"no":"nu")},h("b",{},failed?"QR expiré ou scan non confirmé":"✔ Scan enregistré"),failed?"Scannez à nouveau le QR.":"Présentez-vous à l’admin."),btn("Terminer",route))
}
function hlogin(){
 const i=h("input",{type:"password",placeholder:"Code admin"}),m=h("p");
 $.append(back("home"),h("h1",{},"Espace Admin"),i,btn("Entrer",()=>enter({id:"@host"},i.value,m)),m)
}
const hcid=(id,c)=>sha(id+":"+c),hc=(t,c)=>hcid(t.id,c),SCANRE=/#scan-(\d{8})-(pd|dej|din)-([0-9a-f]{32})$/;
let DP=null;addEventListener("beforeinstallprompt",e=>{e.preventDefault();DP=e});
if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
const MEALS=[["pd","Petit-déjeuner"],["dej","Déjeuner"],["din","Dîner"]];
const GROUPS=[["g1","1ʳᵉ année Garçons"],["g2","2ᵉ & 3ᵉ année Garçons"],["g3","1ʳᵉ année Filles"],["g4","2ᵉ & 3ᵉ année Filles"],["ex","Ex"]];
const ML=Object.fromEntries(MEALS),GL=Object.fromEntries(GROUPS);
const nm=t=>(t.n?t.n+". ":"")+t.name;
const p2=n=>String(n).padStart(2,"0"),ymd=d=>d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate());
const fmt=s=>s.slice(6)+"/"+s.slice(4,6)+"/"+s.slice(0,4),addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const morocco=()=>new Date(new Date().toLocaleString("en-US",{timeZone:"Africa/Casablanca"}));
const today=()=>ymd(morocco()),tomorrow=()=>ymd(addD(morocco(),1));
const toIso=s=>s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6),fromIso=s=>s.replace(/-/g,"");
function isOpen(){const m=S.c.mode;if(m=="open")return 1;if(m=="closed")return 0;const d=morocco(),n=d.getHours()*60+d.getMinutes(),[a,b]=S.c.cut.split(":").map(Number);return n>=405&&n<a*60+b}
function h(t,a,...k){const e=document.createElement(t);for(const x in a||{}){const v=a[x];if(x=="class")e.className=v;else if(x.startsWith("on"))e[x]=v;else e.setAttribute(x,v)}k.flat().forEach(c=>e.append(c instanceof Node?c:String(c==null?"":c)));return e}
const go=(p,o)=>{V=Object.assign({p},o||{});clearInterval(TICK);render();scrollTo(0,0)};
function render(){redraw=null;clearInterval(TICK);$.replaceChildren();({home,grp,login,newpw,profil,sheet,scan,res,hlogin,hscan,hlist,hreq,hlog,htr,hset})[V.p]()}
function back(p,o){return h("button",{class:"btn s",onclick:()=>go(p,o)},"← Retour")}
function home(){const tip=h("div",{class:"mut"});$.append(h("h1",{},"Réservation des repas"),h("div",{class:"mut"},"Internat – Cité des Métiers et des Compétences"),h("h2",{},"Stagiaires"));
 GROUPS.forEach(g=>$.append(h("button",{class:"btn",onclick:()=>go("grp",{g:g[0]})},g[1])));
 $.append(h("button",{class:"btn",onclick:()=>{if(DP){DP.prompt()}else tip.textContent="Android : menu ⋮ → « Installer l’application ». iPhone : Partager → « Sur l’écran d’accueil »."}},"📲 Installer l’application"),tip,h("button",{class:"btn s",style:"margin-top:24px",onclick:()=>go("hlogin")},"Espace Admin"))}
function grp(){if(!S.t.length){$.append(back("home"),h("p",{},"Liste non initialisée. Contactez l’administration."));return}const q=h("input",{placeholder:"Rechercher mon nom…"}),box=h("div"),list=()=>S.t.filter(t=>t.group==V.g&&t.on).sort((a,b)=>a.name.localeCompare(b.name)).map((t,i)=>({t,n:i+1}));
 const d=()=>{const v=q.value.trim().toLowerCase();box.replaceChildren(...list().filter(x=>x.t.name.toLowerCase().includes(v)).map(x=>h("button",{class:"btn",onclick:()=>go("login",{id:x.t.id,next:"sheet"})},x.n+". "+x.t.name)))};q.oninput=d;redraw=d;
 $.append(back("home"),h("h1",{},GL[V.g]),h("div",{class:"mut"},"Choisissez votre nom"),q,box);d()}
function login(){const t=S.t.find(x=>x.id==V.id),i=h("input",{type:"password",placeholder:"Code secret",autocomplete:"off"}),m=h("div",{class:"mut"});
 const ok=()=>enter(t,i.value,m);
 $.append(back(V.next=="res"?"scan":"grp",{g:t.group,d:V.d,m:V.m,t:V.t}),h("h1",{},t.name),h("div",{class:"mut"},GL[t.group]),i,h("button",{class:"btn p",onclick:ok},"Continuer"),m)}
function newpw(){const t=S.t.find(x=>x.id==V.id),old=h("input",{type:"password",placeholder:"Code actuel"}),a=h("input",{type:"password",placeholder:"Nouveau code (4 caractères min.)"}),b=h("input",{type:"password",placeholder:"Confirmer le nouveau code"}),m=h("div",{class:"mut"});
 $.append(V.first?h("div"):back("profil",{id:t.id}),h("h1",{},V.first?"Choisissez votre code":"Changer le code"),h("div",{class:"mut"},t.name+(V.first?" – première connexion":"")),V.first?h("div"):old,a,b,
 h("button",{class:"btn p",onclick:()=>change(t,old.value,a.value,b.value,m)},"Enregistrer"),m)}
function profil(){const t=S.t.find(x=>x.id==V.id),c=h("b",{},"••••");
 $.append(back("sheet",{id:t.id}),h("h1",{},"Mon profil"),h("div",{class:"li"},h("span",{},"Nom"),h("b",{},t.name)),h("div",{class:"li"},h("span",{},"Niveau"),h("span",{},GL[t.group])),V.ok?h("div",{class:"mut"},"✔ Code modifié"):"",
 h("button",{class:"btn",onclick:()=>go("newpw",{id:t.id})},"Changer mon code"),h("button",{class:"btn",onclick:()=>{logout()}},"Se déconnecter"))}
let saving=false;
function sheet(){
 const t=person(),d=tomorrow(),id=t.id,key=id+"_"+d,cur=S.b[d]?.[id],rq=S.q[key],cam=h("div"),box={};
 const approved=!!cur?.editable&&!rq,can=approved||(!cur&&!rq&&isOpen());
 V.signature=JSON.stringify([cur,rq,isOpen(),S.c.cut]);
 $.append(h("div",{class:"row"},h("h1",{},t.name),h("button",{class:"btn s",onclick:()=>go("profil",{id})},"☰ Profil")),
  h("div",{class:"mut"},GL[t.group]),h("h2",{},"Repas du "+fmt(d)));
 const msg=h("div",{class:"mut"},rq?"Demande en attente · réservation conservée":approved?"Modification autorisée. Choisissez vos repas puis appuyez sur Signer.":cur?"✔ Réservation confirmée":can?"Ouvert jusqu’à "+S.c.cut:"Réservations fermées");
 $.append(msg);
 for(const [k,l] of MEALS){const c=box[k]=h("input",{type:"checkbox"});c.checked=!!cur?.[k];c.disabled=!can;$.append(h("label",{class:"chk"},c,l))}
 const send=async kind=>{
  if(saving)return;
  if(d!==tomorrow())return render();
  const selected={id,d,day:day(d),...Object.fromEntries(MEALS.map(([k])=>[k,+box[k].checked]))};
  if(kind==="sign"&&!selected.pd&&!selected.dej&&!selected.din)return msg.textContent="Sélectionnez au moins un repas. Pour tout supprimer, demandez l’annulation.";
  const screen=V;
  saving=true;msg.textContent="Enregistrement…";
  for(const c of Object.values(box))c.disabled=true;
  try{
   if(kind==="sign"){
    await setDoc(ref("bookings",key),selected);
    (S.b[d]??={})[id]=selected;
   }else{
    // Snapshot keeps older admin clients from interpreting an edit request as a cancellation.
    const data={id,d,at:stamp(),next:kind==="edit"?{id,d,day:cur.day,pd:cur.pd,dej:cur.dej,din:cur.din}:null};
    await setDoc(ref("requests",key),data);
    S.q[key]??={id,d,kind,key,s:"p"};
   }
   if(V===screen)render()
  }catch(e){
   if(e.code==="permission-denied"){
    try{
     const [b,q]=await Promise.all(["bookings","requests"].map(c=>getDocsFromServer(query(col(c),where("id","==",id)))));
     if(V!==screen)return;
     const current=b.docs.find(x=>x.id===key)?.data(),pending=q.docs.find(x=>x.id===key)?.data();
     if(current)(S.b[d]??={})[id]=current;else if(S.b[d])delete S.b[d][id];
     if(pending)S.q[key]=pending;else delete S.q[key];
     render();
     $.prepend(h("div",{class:"mut"},"Dernière tentative refusée. État actualisé depuis le serveur. Vérifiez l’horaire et l’autorisation de modification."));
     return
    }catch{}
   }
   msg.textContent="Enregistrement non confirmé. Vérifiez votre connexion ou reconnectez-vous. "+(e.code||"");
   for(const c of Object.values(box))c.disabled=!can
  }finally{saving=false}
 };
 if(can){const sign=btn("Signer",()=>send("sign"));sign.className="btn p";$.append(sign)}
 if(cur&&!rq&&!approved)$.append(btn("✎ Edit",()=>send("edit")));
 if(cur&&!rq)$.append(btn("Demander l’annulation",()=>send("cancel")));
 $.append(h("h2",{},"Au restaurant"),btn("📷 Scanner le QR",()=>startCam(cam,t.id)),cam)
}
async function startCam(box,id){try{const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}}),v=h("video",{playsinline:"",muted:"",class:"vid"});v.srcObject=st;box.replaceChildren(v);await v.play();const cv=document.createElement("canvas"),cx=cv.getContext("2d",{willReadFrequently:true});
 const tk=()=>{if(!v.isConnected){st.getTracks().forEach(x=>x.stop());return}if(v.videoWidth){cv.width=v.videoWidth;cv.height=v.videoHeight;cx.drawImage(v,0,0);const im=cx.getImageData(0,0,cv.width,cv.height),r=window.jsQR&&jsQR(im.data,im.width,im.height),m=r&&r.data.match(SCANRE);if(m){st.getTracks().forEach(x=>x.stop());checkIn(id,...m.slice(1));return}}setTimeout(tk,250)};tk()}catch(e){box.textContent="Caméra indisponible : autorisez la caméra pour ce site."}}
function scan(){if(!V.d){$.append(back("home"),h("h1",{},"Scanner le QR"));return}
 const g=h("select",{},GROUPS.map(x=>h("option",{value:x[0]},x[1]))),n=h("select"),fill=()=>n.replaceChildren(...S.t.filter(t=>t.group==g.value&&t.on).map(t=>h("option",{value:t.id},t.name)));g.onchange=fill;fill();
 $.append(h("h1",{},ML[V.m]),h("div",{class:"mut"},"Repas du "+fmt(V.d)),h("h2",{},"Qui êtes-vous ?"),g,n,h("button",{class:"btn p",onclick:()=>{if(n.value)go("login",{id:n.value,next:"res",d:V.d,m:V.m,t:V.t})}},"Continuer"))}
function hnav(a){const n=Object.values(S.q).filter(r=>r.s=="p").length,T=[["hscan","Scan"],["hlist","Liste"],["hreq","Demandes"],["htr","Stagiaires"],["hlog","Journal"],["hset","Réglages"]];
 return h("div",{class:"nav"},T.map(([k,l])=>h("button",{class:k==a?"on":"",onclick:()=>go(k)},l,k==="hreq"?h("span",{id:"requestsCount"},n?" ("+n+")":""):"")),h("button",{onclick:()=>{logout()}},"Quitter"))}
function hlog(){if(!HOST)return go("hlogin");$.append(hnav("hlog"),h("h1",{},"Journal d’activité"));const L=S.l||[];if(!L.length)$.append(h("p",{class:"mut"},"Aucune activité."));
 L.slice(0,150).forEach(e=>{const d=new Date(e.t);$.append(h("div",{class:"li"},h("span",{},e.a),h("span",{class:"mut"},p2(d.getDate())+"/"+p2(d.getMonth()+1)+" "+p2(d.getHours())+":"+p2(d.getMinutes()))))})}
function pickers(o){V.d=V.d||today();V.m=V.m||"dej";const d=h("input",{type:"date",value:toIso(V.d)}),m=h("select",{},MEALS.map(x=>h("option",{value:x[0]},x[1])));m.value=V.m;d.onchange=()=>{V.d=fromIso(d.value);o()};m.onchange=()=>{V.m=m.value;o()};return[d,m]}
function hscan(){if(!HOST)return go("hlogin");$.append(hnav("hscan"),h("h1",{},"Scan du restaurant"));const live=h("div"),qr=h("div",{class:"c"});let lastK=-1;
 const draw=async()=>{
  lastK=Math.floor(Date.now()/60000);const d=V.d,m=V.m,key=d+"_"+m;
  if(!d)return;qr.textContent="Actualisation…";
  try{
   const token=crypto.randomUUID().replaceAll("-","");
   await setDoc(ref("qr",key),{token,at:stamp()});
   if(!qr.isConnected||d!==V.d||m!==V.m)return;
   const url=(S.c.url||location.href.split("#")[0])+"#scan-"+d+"-"+m+"-"+token;
   const q=h("div",{class:"qr"});qr.replaceChildren(q,h("div",{class:"mut"},ML[m]+" · "+fmt(d)+" · renouvelé chaque minute"),h("a",{href:url,target:"_blank",rel:"noopener"},"Lien à tester dans un navigateur privé"));
   new QRCode(q,{text:url,width:220,height:220});refresh()
  }catch(e){qr.textContent="QR indisponible. Vérifiez la connexion et les règles."}
 };

 const LM={ok:["ok","✔ Réservé"],no:["no","✖ Non réservé"],dup:["wa","Déjà passé"],susp:["no","Compte suspendu"]};
 const refresh=()=>{const E=(S.ev||[]).filter(e=>e.d==V.d&&e.m==V.m),c=r=>E.filter(e=>e.r==r).length,bk=S.b[V.d]||{},sc=S.s[V.d+"|"+V.m]||{},exp=S.t.filter(t=>t.on&&bk[t.id]&&bk[t.id][V.m]).length,L=E[0],nm=e=>S.t.find(x=>x.id==e.id)||{name:"?",group:"ex"};
  live.replaceChildren(L?h("div",{class:"res "+LM[L.r][0]},h("b",{},LM[L.r][1]),nm(L).name+" · "+GL[nm(L).group]):"",
  h("div",{class:"cnt"},h("div",{class:"ok"},"✔ "+Object.keys(sc).length),h("div",{class:"no"},"✖ "+(c("no")+c("susp"))),h("div",{class:"wa"},"↺ "+c("dup")),h("div",{style:"background:var(--mut)"},"Attendus "+Math.max(exp-Object.keys(sc).length,0))),
  ...E.slice(0,60).map(e=>{const t=nm(e),d=new Date(e.t);return h("div",{class:"li "+LM[e.r][0]},h("span",{},t.name+" · "+GL[t.group]),h("span",{},LM[e.r][1]+" · "+p2(d.getHours())+":"+p2(d.getMinutes())+" ",e.r=="ok"&&sc[e.id]?.t===e.t?h("button",{class:"btn s",onclick:()=>{cancelPass(e).catch(error)}},"Annuler"):""))}))};
 $.append(...pickers(draw),qr,h("h2",{},"Passages"),live);redraw=refresh;draw();TICK=setInterval(()=>{if(Math.floor(Date.now()/60000)!=lastK)draw();else refresh()},4000)}
function hlist(){if(!HOST)return go("hlogin");V.d=V.d||tomorrow();$.append(hnav("hlist"),h("h1",{},"Liste des réservations"),h("div",{class:"mut"},"Touchez une case pour ajouter ou retirer une réservation."));const box=h("div"),sum=h("div",{class:"cnt"});
 const draw=()=>{const bk=S.b[V.d]||{};box.replaceChildren();
  sum.replaceChildren(...MEALS.map(([k,l])=>h("div",{style:"background:var(--pri);font-size:13px"},l+" : "+S.t.filter(t=>t.on&&(bk[t.id]||{})[k]).length)));
  GROUPS.forEach(([g,l])=>{const L=S.t.filter(t=>t.group==g);if(!L.length)return;
   const tb=h("table",{},h("tr",{},h("th",{},"Nom"),MEALS.map(m=>h("th",{},m[1].slice(0,6)+".")),h("th",{},"Vu")));
   L.forEach((t,i)=>{const b=bk[t.id]||{},seen=MEALS.filter(m=>((S.s[V.d+"|"+m[0]]||{})[t.id]||{}).ok).length;
    tb.append(h("tr",{},h("td",{},(i+1)+". "+t.name+(t.on?"":" ⛔")),MEALS.map(([k])=>h("td",{class:b[k]?"y":"n",onclick:()=>toggle(t,V.d,k).catch(error)},b[k]?"✔":"–")),h("td",{},seen+"/3")))});
   box.append(h("h2",{},l+" ("+L.length+")"),h("div",{class:"tw"},tb))})};
 const[d]=pickers(draw);$.append(h("div",{class:"mut"},"Jour du repas :"),d,h("h2",{},"Résumé cuisine"),sum,box);redraw=draw;draw();TICK=setInterval(draw,5000)}
function htr(){if(!HOST)return go("hlogin");$.append(hnav("htr"),h("h1",{},"Stagiaires ("+S.t.length+")"));
 const n=h("input",{placeholder:"Nom"}),g=h("select",{},GROUPS.map(x=>h("option",{value:x[0]},x[1]))),q=h("input",{placeholder:"🔍 Rechercher un nom"}),box=h("div");
 $.append(h("h2",{},"Ajouter"),n,g,btn("Ajouter",()=>addPerson(n.value,g.value)),q,box);
 const d=()=>{const v=q.value.trim().toLowerCase();box.replaceChildren();GROUPS.forEach(([k,l])=>{const A=S.t.filter(t=>t.group==k);if(!A.length)return;const L=A.map((t,i)=>({t,n:i+1})).filter(x=>x.t.name.toLowerCase().includes(v));if(!L.length)return;box.append(h("h2",{},l+" ("+A.length+")"));
  L.forEach(({t,n})=>box.append(h("div",{class:"li"},h("span",{},n+". "+t.name+(t.on?"":" ⛔")+(!S.first?.has(t.id)?"":" · code initial")),h("span",{},
 btn(t.on?"Suspendre":"Activer",async()=>{const batch=writeBatch(db);batch.update(ref("people",t.id),{on:+!t.on});log(batch,(t.on?"Suspension ":"Activation ")+t.name);await batch.commit()}),
 btn("Réinit.",()=>resetPin(t)),btn("✕",()=>remove(t))))));})};q.oninput=d;redraw=d;d()}
function hset(){if(!HOST)return go("hlogin");$.append(hnav("hset"),h("h1",{},"Réglages"));
 const cut=h("input",{type:"time",value:S.c.cut}),mo=h("select",{},[["auto","Automatique (6:45 → heure limite)"],["open","Toujours ouvert"],["closed","Fermé"]].map(x=>h("option",{value:x[0]},x[1]))),hcd=h("input",{type:"password",placeholder:"Nouveau code admin (vide = inchangé)"}),ic=h("input",{type:"password",value:init}),u=h("input",{value:S.c.url,placeholder:"https://… (lien du site pour le QR)"}),m=h("div",{class:"mut"});mo.value=S.c.mode;
 $.append(h("div",{class:"mut"},"Heure limite de réservation"),cut,h("div",{class:"mut"},"Réservation"),mo,h("div",{class:"mut"},"Code admin"),hcd,h("div",{class:"mut"},"Code initial des stagiaires"),ic,h("div",{class:"mut"},"Lien du site (pour le QR, optionnel)"),u,
 btn("Enregistrer",async()=>{
  const cutTime=cut.value||"22:00",[hh,mm]=cutTime.split(":").map(Number),url=u.value.trim();
  if(url&&!/^https:\/\//.test(url))throw Error("Lien HTTPS requis");
  if(ic.value.length<4)throw Error("Code initial trop court");
  if(hcd.value&&hcd.value.length<4)throw Error("4 caractères minimum");
  if(ic.value!==init){await setDoc(ref("private","initial"),{code:ic.value});init=ic.value}
  await setDoc(ref("settings","site"),{cut:cutTime,end:hh*60+mm,mode:mo.value,url,offset:Math.round((morocco()-Date.now())/60000)-new Date().getTimezoneOffset()});
  await setDoc(doc(col("logs")),{at:stamp(),a:"Réglages modifiés"});
  if(hcd.value){
   const next=await hcid("@host",hcd.value);
   await setDoc(ref("private","host"),{proof:next});
   return logout()
  }
  m.textContent="✔ Enregistré"
 }),m);
 const input=h("input",{type:"file",accept:".json"});
 $.append(h("h2",{},"Migration"),h("p",{},"Sélectionnez liste.json sur le poste d’administration. Les comptes déjà présents sont ignorés."),input,
 btn("Importer la liste",async()=>importData(JSON.parse(await input.files[0].text()))),
 btn("Importer les données locales de ce navigateur",async()=>{
 const old=JSON.parse(localStorage.getItem("cmc_repas_v3")||"null");
 if(!old?.t)return alert("Aucune donnée locale sur cette origine.");
 await importData(null,old)
 }))
}
function log(tx,a){tx.set(doc(col("logs")),{at:stamp(),a})}
function editRequest(r,booking){
 return r.kind==="edit"||!!(r.next&&booking&&MEALS.every(([k])=>booking[k]===r.next[k]))
}
function hreq(){
 if(!HOST)return go("home");
 $.append(hnav("hreq"),h("h1",{},"Demandes"));
 const label=b=>MEALS.filter(([k])=>b?.[k]).map(x=>x[1]).join(", ")||"Aucun";
 if(!Object.keys(S.q).length)$.append("Aucune demande en attente.");
 for(const r of Object.values(S.q)){
 const t=S.t.find(x=>x.id===r.id);
 $.append(h("div",{class:"li"},h("div",{},t?.name||r.id," · ",fmt(r.d),h("p",{},editRequest(r,S.b[r.d]?.[r.id])?"Autoriser une modification · "+label(S.b[r.d]?.[r.id]):r.legacy?"Ancienne demande sans détail · demander une nouvelle saisie":label(S.b[r.d]?.[r.id])+" → "+(r.next?label(r.next):"Annulation"))),
 r.legacy?"":btn("Approuver",()=>decide(r,true)),btn(r.legacy?"Clôturer":"Refuser",()=>decide(r,false))))
 }
}
async function decide(r,yes){
 await runTransaction(db,async tx=>{
 const req=ref("requests",r.key),b=ref("bookings",r.key),current=(await tx.get(req)).data();
 if(!current?.at.isEqual(r.at))throw Error("Demande déjà traitée ou modifiée");
 const old=yes?(await tx.get(b)).data():null;
 if(yes&&editRequest(current,old)){
  if(!old||old.id!==r.id||old.d!==r.d)throw Error("Réservation introuvable");
  tx.set(b,{...old,editable:true})
 }else if(yes){if(current.next)tx.set(b,current.next);else tx.delete(b)}
 tx.delete(req);log(tx,(yes?"Accepté : ":"Refusé : ")+r.key)
 })
}
async function toggle(t,d,k){
 const key=t.id+"_"+d,b=ref("bookings",key);
 await runTransaction(db,async tx=>{
 const data=(await tx.get(b)).data()||{id:t.id,d,day:day(d),pd:0,dej:0,din:0};
 delete data.editable;data[k]=+!data[k];if(data.pd+data.dej+data.din)tx.set(b,data);else tx.delete(b);
 tx.delete(ref("requests",key));log(tx,"Modification "+t.name+" "+d+" "+k)
 })
}
async function cancelPass(e){
 const p=ref("passes",e.id+"_"+e.d+"_"+e.m);
 await runTransaction(db,async tx=>{if(!(await tx.get(p)).data()?.at.isEqual(e.at))throw Error("Passage modifié");tx.delete(p);log(tx,"Passage annulé "+e.id+" "+e.d+" "+e.m)})
}
function randomPin(){return String(10000000+crypto.getRandomValues(new Uint32Array(1))[0]%90000000)}
async function resetPin(t){
 const pin=init;
 const batch=writeBatch(db);batch.set(ref("pins",t.id),{proof:await hc(t,pin),first:true});log(batch,"Code réinitialisé "+t.name);await batch.commit();alert(t.name+" · "+pin)
}
async function remove(t){
 if(!confirm("Supprimer le compte "+t.name+" ? L’historique sera conservé."))return;
 const batch=writeBatch(db);for(const c of ["people","pins"])batch.delete(ref(c,t.id));log(batch,"Suppression "+t.name);await batch.commit()
}
async function addPerson(name,group){
 if(!name.trim())return;
 const id="t"+Date.now(),pin=init,batch=writeBatch(db);
 batch.set(ref("people",id),{id,name:name.trim().toUpperCase(),group,on:1});batch.set(ref("pins",id),{proof:await hcid(id,pin),first:true});log(batch,"Ajout "+name);await batch.commit();alert(name+" · "+pin);go("htr")
}
async function importData(names,old){
 const people=old?.t||[{id:"etcho",name:"etcho",group:"g1",on:1},...GROUPS.flatMap(([group])=>(names[group]||[]).map((name,i)=>({id:group+"_"+i,name,group,on:1})))];
 if(!confirm("Importer "+people.length+" profils sans écraser les données distantes ?"))return;
 for(const t of people){
  const {id,name,group}=t;if(!/^[\w-]+$/.test(id))throw Error("Identifiant invalide");
  const pin=init,keep=t.chg&&t.code,hash=keep?(/^[a-f0-9]{64}$/.test(t.code)?t.code:await hc(t,t.code)):await hc(t,pin);
  const added=await runTransaction(db,async tx=>{
   const p=ref("people",id);if((await tx.get(p)).exists())return false;
   tx.set(p,{id,name,group,on:+!!t.on});tx.set(ref("pins",id),{proof:hash,first:!keep});return true
  });
 }

 for(const [d,all] of Object.entries(old?.b||{}))for(const [id,b] of Object.entries(all)){
 const p=ref("bookings",id+"_"+d);await runTransaction(db,async tx=>{if(!(await tx.get(p)).exists())tx.set(p,{id,d,day:day(d),pd:+!!b.pd,dej:+!!b.dej,din:+!!b.din})})
 }
 if(old){
  const once=async(c,id,data)=>runTransaction(db,async tx=>{const p=ref(c,id);if(!(await tx.get(p)).exists())tx.set(p,data)});
  for(const [k,byId] of Object.entries(old.s||{})){
   const [d,m]=k.split("|");if(!/^\d{8}$/.test(d)||!ML[m])continue;
   for(const [id,v] of Object.entries(byId))if(v.ok)await once("passes",id+"_"+d+"_"+m,{id,d,m,r:"ok",at:Timestamp.fromMillis(+v.t||0)})
  }
  for(const [c,list] of [["logs",old.l],["events",old.ev]])for(const [i,x] of (list||[]).entries()){
   if(!x.t)continue;await once(c,"legacy_"+x.t+"_"+i,{...x,at:Timestamp.fromMillis(+x.t)})
  }
  for(const q of Object.values(old.q||{}))if(q.s==="p"&&q.tid&&q.d){
   const id=q.tid,d=q.d,key=id+"_"+d,b=(await read(ref("bookings",key))).data();
   if(b)await once("requests",key,{id,d,next:b,legacy:true,at:Timestamp.fromMillis(+q.t||0)})
  }
 }
 alert("Import terminé. Les données locales restent intactes.")
}
async function boot(){
 $.textContent="Connexion…";await auth.authStateReady();if(!auth.currentUser)await signInAnonymously(auth);
 await Promise.all([watch(col("people"),snap=>S.t=snap.docs.map(x=>x.data()).sort((a,b)=>a.id.localeCompare(b.id,"fr",{numeric:true}))),watch(ref("settings","site"),snap=>{if(snap.exists())S.c=snap.data()})]);
 const session=(await read(own())).data();
 if(session?.id==="@host")await deleteDoc(own());
 else if(session&&S.t.some(t=>t.id===session.id&&t.on)){
  try{const pin=(await read(ref("pins",session.id))).data();if(!pin.first){MEID=session.id;proof=session.proof;await sync()}}catch{MEID=null}
 }
 addEventListener("hashchange",route);route()
}
setInterval(()=>{if(V.p==="sheet"&&!saving&&!document.querySelector("video")){
 const d=tomorrow();if(V.signature!==JSON.stringify([S.b[d]?.[MEID],S.q[MEID+"_"+d],isOpen(),S.c.cut]))render()
}},15000);
boot().catch(e=>{$.textContent="Connexion impossible. Vérifiez Firebase et les règles. "+(e.code||e.message)})
