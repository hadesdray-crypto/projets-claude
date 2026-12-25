export const T=()=>window._t,N=()=>window._t.N,E=(...a)=>window._t.N.E(...a),cv=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;},cl=(x,a,b)=>x<a?a:x>b?b:x;
// rangement propre à ces nouveautés
let D;const ouvre=()=>D??=new Promise((ok,no)=>{const r=indexedDB.open('encre-plus',1);r.onupgradeneeded=()=>{for(const n of ['casquettes','sons','corps','divers'])r.result.objectStoreNames.contains(n)||r.result.createObjectStore(n,{keyPath:'id'});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const tx=async(n,m,f)=>{const d=await ouvre();return new Promise((ok,no)=>{const t=d.transaction(n,m),r=f(t.objectStore(n));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error||new Error('mémoire pleine'));});};
export const lis=(n,k)=>tx(n,'readonly',s=>s.get(k)),tous=n=>tx(n,'readonly',s=>s.getAll()),mets=(n,v)=>tx(n,'readwrite',s=>s.put(v)),ote=(n,k)=>tx(n,'readwrite',s=>s.delete(k));
export const image=b=>new Promise((ok,no)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{ok(i);setTimeout(()=>URL.revokeObjectURL(u),2000);};i.onerror=()=>no(new Error('image illisible'));i.src=u;}),blob=(c,t='image/jpeg',q=.92)=>new Promise(ok=>c.toBlob(ok,t,q));
export const choisir=(accept,multi,f)=>{const i=E('input',{type:'file',accept,multiple:!!multi,style:'display:none',onchange:()=>{const L=[...i.files];i.remove();if(L.length)f(L);}});document.body.append(i);i.click();};
/** page plein écran avec retour */
export function page(titre,corps,bas,retour){const n=N();n.cr='plus, '+titre;n.Ta(E('div.pg.px',{},E('div.row.sp',{},E('h2',{},titre)),E('div.sc',{},corps),E('div.row',{style:'padding-top:10px'},bas)));n.ir.length=0;n.ir.push(retour);}
