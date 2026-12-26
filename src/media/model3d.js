/* ---------- modelli 3D ---------- */
// I modelli restano di tipo 'doc': le versioni precedenti dell'app possono così ripristinarne le copie.
// Misure in MB: il modello aperto occupa in memoria diverse volte il file, soprattutto OBJ (testo) e 3MF (compresso).
// Oltre M3D_EASY si chiede prima conferma; oltre M3D_MAX non si apre. Il motore STEP si ferma a 2 GB di memoria: un file da 85 MB non basta mai.
const M3D_EASY={stl:100,glb:100,ply:100,obj:40,fbx:40,gltf:40,dae:30,'3mf':30,step:20,stp:20,iges:20,igs:20,brep:20};
const M3D_MAX={stl:300,glb:300,ply:300,obj:120,fbx:120,gltf:120,dae:80,'3mf':80,step:50,stp:50,iges:50,igs:50,brep:50};
/* Il browser non dice quanta memoria ha il dispositivo. L'app impara da ciò che succede qui: la misura più grande riuscita
   e la più piccola non riuscita. Se la pagina si ricarica mentre apre un modello, al riavvio trova ancora il segno 'run'. */
const M3D_KEY='archivio.m3d';
const m3dKind=ext=>isStep(ext)?'step':ext;
const CAD_READ={step:'ReadStepFile',stp:'ReadStepFile',iges:'ReadIgesFile',igs:'ReadIgesFile',brep:'ReadBrepFile'};
function m3dMemo(){
  let m=null;try{m=JSON.parse(localStorage.getItem(M3D_KEY))}catch(e){}
  const o=v=>v&&typeof v==='object'?v:{};
  return {ok:o(m?.ok),bad:o(m?.bad),run:m?.run||null}
}
const m3dSave=m=>LS.set(M3D_KEY,JSON.stringify(m));
const M3D_HEAVY=5*1048576; // sotto questa misura la memoria non è in discussione
function m3dRun(ext,size,name,id){const m=m3dMemo();m.run={k:m3dKind(ext),size,name,id};m3dSave(m)}
// Con id chiude solo la propria apertura: nel frattempo può esserne iniziata un'altra.
function m3dRunEnd(id){const m=m3dMemo();if(m.run&&(!id||m.run.id===id)){m.run=null;m3dSave(m)}}
function m3dLearn(k,size,good){
  const m=m3dMemo();m.run=null;
  if(good){m.ok[k]=Math.max(m.ok[k]||0,size);if(m.bad[k]<=size)delete m.bad[k]}
  else{m.bad[k]=Math.min(m.bad[k]||Infinity,size);if(m.ok[k]>=m.bad[k])delete m.ok[k]}
  m3dSave(m)
}
/* '' si apre subito, 'heavy' più grande di quanto già riuscito, 'bad' vicino a una misura non riuscita. */
function m3dRisk(ext,size){
  const m=m3dMemo(),k=m3dKind(ext);
  return m.bad[k]&&size>=m.bad[k]*.9?'bad':size>Math.max(M3D_EASY[ext]*1048576,(m.ok[k]||0)*1.1)?'heavy':''
}
// Solo un'apertura rimasta dalla volta precedente: una iniziata adesso è ancora in corso.
const M3D_LAST=m3dMemo().run;
function m3dRecover(){
  const run=M3D_LAST;if(!run||m3dMemo().run?.id!==run.id)return;
  if(run.k&&run.size>0){m3dLearn(run.k,run.size,false);toast('L’app si è ricaricata aprendo «'+String(run.name).slice(0,40)+'»: il modello è troppo pesante per la memoria disponibile. I file sono al sicuro.',null,7000)}
  else m3dRunEnd()
}
setTimeout(m3dRecover,1500);
// In background o chiudendo l'app l'interruzione non dipende dal modello.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')m3dRunEnd()});
window.addEventListener('pagehide',()=>m3dRunEnd());
// Superfici esatte, da convertire: STEP, IGES e BREP usano lo stesso motore.
const isStep=ext=>Object.hasOwn(CAD_READ,ext);
const m3dExt=it=>{const e=String(it.name).split('.').pop().toLowerCase();return it.kind==='doc'&&Object.hasOwn(M3D_MAX,e)?e:''};
let m3dP=null,m3dNow=null;
function m3dLib(){
  return m3dP??=loadScript('./vendor/three-0.170.0-archivio-3.min.js').then(()=>{
    if(!window.Archivio3D)throw Error('3d');return window.Archivio3D
  }).catch(e=>{m3dP=null;throw e})
}
function m3dDispose(root){
  root.traverse(o=>{
    o.geometry?.dispose();
    for(const m of [o.material].flat())if(m){for(const v of Object.values(m))if(v?.isTexture){v.source?.data?.close?.();v.dispose()}m.dispose()}
  })
}
/* STEP descrive superfici esatte: Open CASCADE le converte in triangoli. Sono circa 8 MB, scaricati solo al primo STEP
   e conservati da sw.js. Lavora in un worker: l'app non si blocca e a fine conversione la memoria torna libera. */
const STEP_LIB=['./vendor/occt-import-js-0.0.23.js','./vendor/occt-import-js-0.0.23.wasm'];
const STEP_JOB=`onmessage=async e=>{
  try{
    const occt=await occtimportjs({wasmBinary:e.data.wasm,print(){},printErr(){}}),r=occt[e.data.how](new Uint8Array(e.data.file),null);
    if(!r.success)throw Error('step');
    const meshes=[],move=[];
    for(const m of r.meshes){
      const p=new Float32Array(m.attributes.position.array),n=m.attributes.normal?new Float32Array(m.attributes.normal.array):null,x=new Uint32Array(m.index.array),c=new Float32Array(p.length),base=m.color||[.48,.54,.6];
      for(let i=0;i<c.length;i++)c[i]=base[i%3];
      for(const f of m.brep_faces||[])if(f.color)for(let i=f.first*3;i<f.last*3+3;i++)c.set(f.color,x[i]*3);
      m.attributes=m.index=null;
      meshes.push({p,n,x,c});move.push(p.buffer,x.buffer,c.buffer);if(n)move.push(n.buffer)
    }
    postMessage({meshes},move)
  }catch(err){postMessage({error:String(err&&err.message||err)})}
}`;
const stepCached=async()=>{try{return !!await caches.match(new URL(STEP_LIB[1],location.href).href)}catch(e){return false}};
const STEP_WAIT=600; // secondi
async function stepMeshes(blob,ext,alive,say){
  if(!await stepCached())say('Scarico il convertitore CAD, circa 8 MB. Serve solo la prima volta…');
  const load=async u=>{const r=await fetch(u);if(!r.ok)throw Error('rete');return r};
  let code,wasm;
  try{[code,wasm]=await Promise.all([load(STEP_LIB[0]).then(r=>r.text()),load(STEP_LIB[1]).then(r=>r.arrayBuffer())])}
  catch(e){throw Error('rete')}
  if(!alive())return null;
  say('Converto il modello…');
  const file=await blob.arrayBuffer(),url=URL.createObjectURL(new Blob([code,'\n',STEP_JOB],{type:'text/javascript'}));
  let worker,timer,lock=null;
  try{
    // Lo schermo che si spegne sospenderebbe la conversione.
    navigator.wakeLock?.request('screen').then(l=>{if(worker)lock=l;else l.release()}).catch(()=>{});
    worker=new Worker(url);
    return await new Promise((ok,no)=>{
      // Si contano gli scatti, non l'orologio: il tempo passato in background non vale.
      let n=0;
      timer=setInterval(()=>{
        n++;
        // Chiudendo il visore la conversione si ferma subito.
        if(!alive())ok(null);else if(n>STEP_WAIT*4)no(Error('tempo'));
        else if(n%4===0&&n>=20){const s=n/4;say('Converto il modello… '+(s<60?s+' s':Math.floor(s/60)+' min '+s%60+' s')+(s>=60?'\nÈ complesso per questo dispositivo: puoi aspettare o chiudere.':''))}
      },250);
      worker.onmessage=e=>e.data.error?no(Error(e.data.error)):ok(e.data.meshes);
      worker.onerror=e=>{e.preventDefault();no(Error('step'))};
      worker.postMessage({file,wasm,how:CAD_READ[ext]},[file,wasm])
    })
  }finally{clearInterval(timer);worker?.terminate();worker=null;lock?.release().catch(()=>{});URL.revokeObjectURL(url)}
}
/* ---------- materiali e immagini in file a parte ---------- */
/* OBJ indica un file MTL, che a sua volta indica le immagini; anche GLTF, FBX e DAE spesso le tengono fuori. L'app le cerca
   per nome accanto al modello: nella stessa cartella, nella stessa nota o nello stesso ZIP. Niente si scarica dalla rete. */
const M3D_IMG='png|jpe?g|webp|bmp|gif|avif|tga';
const M3D_SIDE=300*1048576; // quanto si legge al massimo, oltre al modello
const refPath=u=>{let s=String(u).trim().replace(/^"(.*)"$/,'$1');try{s=decodeURIComponent(s)}catch(e){}return s.replace(/^file:/i,'').replace(/[\\/]+/g,'/').normalize('NFC').toLowerCase()};
const refBase=u=>refPath(u).split('/').pop();
/* Dai file disponibili ({name,size}) a quelli cercati. Con nomi uguali in cartelle diverse vince il percorso più simile, a parità il primo. */
function m3dFinder(list,read,own){
  const parts=new Map(),at=own.includes('/')?own.slice(0,own.lastIndexOf('/')+1):'';let left=M3D_SIDE;
  for(const e of list){const p=refPath(e.name).split('/').reverse();if(!parts.has(p[0]))parts.set(p[0],[]);parts.get(p[0]).push([p,e])}
  return async names=>{
    const out=new Map();
    for(const name of names){
      const want=[];for(const s of refPath(at+name).split('/'))if(s==='..')want.pop();else if(s&&s!=='.')want.push(s);
      want.reverse();let best=null,top=0;
      for(const [p,e] of parts.get(want[0])||[]){let n=0;while(n<p.length&&p[n]===want[n])n++;if(n>top){top=n;best=e}}
      if(!best||best.size>left)continue;
      try{const b=await read(best);if(b){left-=best.size;out.set(name,b)}}catch(e){}
    }
    return out
  }
}
function m3dNear(it){
  const far=o=>Math.abs((o.addedAt||0)-(it.addedAt||0)),same=(a,b)=>(a||'')===(b||'');
  return m3dFinder([...items.values()].filter(o=>o.id!==it.id&&o.kind!=='note'&&!o.trashedAt&&same(o.note,it.note)&&same(o.folderId,it.folderId)).sort((a,b)=>far(a)-far(b)),
    async o=>{const b=await get('blobs',o.id);return fitsBlob(b,o)?b:null},'')
}
/* Tiene gli indirizzi dei file trovati e il nome di quelli che mancano. */
function m3dExtra(find){
  const urls=new Map(),blobs=new Map(),missing=new Set();
  const hit=(map,u)=>map.get(refPath(u))||map.get(refBase(u));
  return {
    missing,
    async load(names){
      names=[...new Set(names)].filter(n=>!/^(data|blob|https?):/i.test(n));if(!find||!names.length)return;
      for(const [name,b] of await find(names)){const u=URL.createObjectURL(b);for(const k of [refPath(name),refBase(name)])if(!urls.has(k)){urls.set(k,u);blobs.set(k,b)}}
    },
    blob:u=>hit(blobs,u),
    url(u){const v=hit(urls,u);if(!v)missing.add(String(u).split(/[\\/]/).pop().slice(0,60));return v||'data:,'},
    get size(){return urls.size},
    free(){for(const u of new Set(urls.values()))URL.revokeObjectURL(u)}
  }
}
/* I nomi delle immagini citate in un FBX, anche binario, letto a pezzi: si riconosce l'estensione e si torna indietro fino all'inizio del nome. */
async function m3dNames(blob){
  const names=new Set(),step=4*1048576,over=512;
  for(let at=0;at<blob.size;at+=step){
    const t=new TextDecoder().decode(await blob.slice(Math.max(0,at-over),at+step).arrayBuffer());
    for(const m of t.matchAll(new RegExp('\\.(?:'+M3D_IMG+')','gi'))){
      const end=m.index+m[0].length,name=/[^\x00-\x1f"<>|*?:\\/]*$/.exec(t.slice(Math.max(0,end-200),end))[0];
      if(name.length>m[0].length)names.add(name)
    }
  }
  return names
}
function mtlRead(text){
  const all=new Map();let m=null;
  for(const line of text.split(/\r\n?|\n/)){
    const [,k,v]=/^\s*([^\s#]\S*)\s+(.*?)\s*$/.exec(line)||[];if(!k)continue;
    if(k.toLowerCase()==='newmtl'){m={};all.set(v,m)}else if(m)m[k.toLowerCase()]=v
  }
  return all
}
/* «-s 2 2 1 -bm 0.3 file con spazi.png»: opzioni e nome del file. */
function mtlMap(v){
  const o={};let m;
  while((m=/^-([a-z]+)\s+/i.exec(v))){
    const k=m[1].toLowerCase(),max=/^[ost]$/.test(k)?3:k==='mm'?2:1,args=o[k]=[];v=v.slice(m[0].length);let a;
    while(args.length<max&&(a=/^(\S+)\s+/.exec(v))&&(max===1||Number.isFinite(+a[1]))){args.push(a[1]);v=v.slice(a[0].length)}
  }
  o.file=v.replace(/^"(.*)"$/,'$1');return o
}
const MTL_MAPS=['map_kd','map_ke','map_d','map_bump','bump','norm','map_pr','map_pm'];
/* Da MTL ai materiali del visore, comprese le voci recenti per metallo e ruvidità (Pr, Pm). */
function mtlMake(L,defs,extra,manager){
  const plain=new L.TextureLoader(manager),made=new Map(),pics=new Map();
  const num=v=>{const n=parseFloat(String(v??'').split(/\s+/).pop());return Number.isFinite(n)?n:null},unit=n=>Math.min(1,Math.max(0,n));
  const rgb=v=>{const c=String(v??'').split(/\s+/).map(parseFloat).map(unit);return c.length&&c.every(Number.isFinite)?c.length<3?[c[0],c[0],c[0]]:c.slice(0,3):null};
  const picture=(v,color)=>{
    if(!v)return null;
    const o=mtlMap(v),key=color+' '+v;if(!o.file)return null;
    if(!extra.blob(o.file)){extra.url(o.file);return null}
    if(!pics.has(key)){
      const t=(manager.getHandler(o.file)||plain).load(o.file),n=(a,i,d)=>Number.isFinite(+a?.[i])?+a[i]:d;
      t.wrapS=t.wrapT=o.clamp?.[0]==='on'?L.ClampToEdgeWrapping:L.RepeatWrapping;
      t.repeat.set(n(o.s,0,1),n(o.s,1,1));t.offset.set(n(o.o,0,0),n(o.o,1,0));if(color)t.colorSpace=L.SRGBColorSpace;
      pics.set(key,t)
    }
    return pics.get(key)
  };
  function make(name,d){
    const m=new L.MeshStandardMaterial({name}),dark=c=>!c||c.every(x=>!x),kd=rgb(d.kd),ke=rgb(d.ke),set=(to,c)=>to.setRGB(c[0],c[1],c[2],L.SRGBColorSpace);
    m.map=picture(d.map_kd,true);
    // Con un'immagine molti programmi scrivono nero come colore di base: moltiplicandoli sparirebbe.
    set(m.color,m.map&&dark(kd)?[1,1,1]:kd||[.8,.8,.8]);
    m.emissiveMap=picture(d.map_ke,true);if(ke||m.emissiveMap)set(m.emissive,m.emissiveMap&&dark(ke)?[1,1,1]:ke||[0,0,0]);
    // Da lucentezza (Ns) a ruvidità. Senza riflessi (Ks a zero) la superficie è opaca, qualunque sia Ns.
    const ns=num(d.ns),ks=rgb(d.ks);
    m.roughnessMap=picture(d.map_pr,false);m.metalnessMap=picture(d.map_pm,false);
    m.roughness=m.roughnessMap?1:unit(num(d.pr)??(ks&&dark(ks)?.9:ns===null?.6:Math.pow(2/(Math.max(0,ns)+2),.25)));
    m.metalness=m.metalnessMap?1:unit(num(d.pm)??0);
    // Diversi programmi mettono una mappa normale al posto di quella a rilievo.
    const bump=d.map_bump||d.bump,normal=d.norm||(bump&&/norm|nrm|_n\.[a-z]+$/i.test(mtlMap(bump).file)?bump:'');
    if(normal)m.normalMap=picture(normal,false);
    else if(bump){m.bumpMap=picture(bump,false);m.bumpScale=num(mtlMap(bump).bm?.[0])??1}
    // «d» è l'opacità e «Tr» il contrario, ma c'è chi li scrive uguali. Un materiale del tutto invisibile è quasi sempre un errore.
    const tr=num(d.tr),opacity=unit(num(d.d)??(tr===null?1:1-tr))||1;
    if(opacity<1){m.opacity=opacity;m.transparent=true}
    if(d.map_d){
      if(!m.map||mtlMap(d.map_d).file!==mtlMap(d.map_kd).file)m.alphaMap=picture(d.map_d,false);
      if(m.map||m.alphaMap){m.transparent=true;m.alphaTest=.1}
    }
    return m
  }
  return {create(name){if(!made.has(name)&&defs.has(name))made.set(name,make(name,defs.get(name)));return made.get(name)}}
}
async function objParse(L,blob,manager,extra){
  const text=await blob.text(),loader=new L.OBJLoader(manager),libs=[...new Set([...text.matchAll(/^[ \t]*mtllib[ \t]+(.+?)[ \t]*$/gm)].map(m=>m[1]))];
  await extra.load(libs);
  const defs=new Map(),read=async n=>{const b=extra.blob(n);if(!b||b.size>20*1048576)return false;for(const [k,v] of mtlRead(await textAll(b)))defs.set(k,v);return true};
  for(const lib of libs){
    if(await read(lib))continue;
    // Una riga può elencare più file separati da spazi.
    const many=lib.match(/\S+\.mtl\b/gi)||[];if(many.length>1){await extra.load(many);for(const n of many)if(!await read(n))extra.url(n)}else extra.url(lib)
  }
  // Rinominati insieme, il modello cerca ancora il vecchio nome.
  if(!defs.size&&/^[ \t]*usemtl[ \t]/m.test(text)&&blob.name){
    const own=blob.name.split(/[\\/]/).pop().replace(/\.obj$/i,'.mtl');await extra.load([own]);if(await read(own))extra.missing.clear()
  }
  if(defs.size){
    await extra.load([...defs.values()].flatMap(d=>MTL_MAPS.map(k=>d[k]&&mtlMap(d[k]).file).filter(Boolean)));
    loader.setMaterials(mtlMake(L,defs,extra,manager))
  }
  return loader.parse(text)
}
/* Un'immagine che manca lascerebbe la superficie nera: si toglie e resta il colore. */
function m3dBare(root){
  root.traverse(o=>{for(const m of [o.material].flat())if(m)for(const k of Object.keys(m)){
    const t=m[k];if(!t?.isTexture||t.isRenderTargetTexture||(t.isDataTexture?t.image?.data:t.image))continue;
    t.dispose();m[k]=null;m.needsUpdate=true;if(k==='metalnessMap')m.metalness=0;if(k==='emissiveMap')m.emissive.set(0)
  }})
}
/* Geometria compressa con Draco: il decodificatore, circa 250 KB, si scarica al primo modello che lo usa. */
const DRACO_LIB={'draco_wasm_wrapper.js':'./vendor/draco-three-0.170.0.js','draco_decoder.wasm':'./vendor/draco-three-0.170.0.wasm'};
function m3dDraco(L){
  const d=new L.DRACOLoader();d.setWorkerLimit(2);
  d._loadLibrary=async(name,type)=>{try{const r=await fetch(DRACO_LIB[name]);if(!r.ok)throw 0;return await (type==='text'?r.text():r.arrayBuffer())}catch(e){throw Error('rete')}};
  // three avvia lo scaricamento prima di aspettarlo: l'errore arriva comunque a chi apre il modello.
  const init=d._initDecoder;d._initDecoder=()=>{const p=init.call(d);p.catch(()=>{});return p};
  return d
}
// I file Collada possono essere in UTF-16.
async function textAll(blob){return (await textPreview(blob,Infinity)).text.replace(/^\uFEFF/,'')}
async function m3dParse(L,blob,ext,onTexture,alive,say,find){
  if(isStep(ext)){
    const list=await stepMeshes(blob,ext,alive,say);if(!list)return null;
    // Finita la memoria il motore può rispondere con un modello vuoto.
    if(!list.length&&blob.size>M3D_EASY.step*1048576)throw Error('memory');
    const root=new L.Group(),material=new L.MeshStandardMaterial({vertexColors:true,side:L.DoubleSide,roughness:.6,metalness:.05});
    for(const m of list){
      const g=new L.BufferGeometry(),set=(name,a)=>g.setAttribute(name,new L.BufferAttribute(a,3));
      set('position',m.p);set('color',m.c);g.setIndex(new L.BufferAttribute(m.x,1));
      if(m.n)set('normal',m.n);else g.computeVertexNormals();
      root.add(new L.Mesh(g,material))
    }
    root.rotation.x=-Math.PI/2;return root
  }
  // Un modello può indicare risorse in rete: qui si leggono solo quelle contenute nel file.
  const manager=new L.LoadingManager(onTexture),extra=m3dExtra(find),start=manager.itemStart,end=manager.itemEnd;
  manager.setURLModifier(u=>/^(blob:|data:)/.test(u)?u:extra.url(u));manager.addHandler(/\.tga$/i,new L.TGALoader(manager));
  let busy=0,idle=null;
  manager.itemStart=u=>{busy++;start(u)};manager.itemEnd=u=>{end(u);if(!--busy)idle?.()};
  try{
    const root=await m3dBuild(L,blob,ext,manager,extra);
    // Le immagini arrivano dopo la geometria: senza aspettarle la miniatura nascerebbe senza.
    if(!busy||await withTimeout(new Promise(ok=>{idle=()=>ok(true)}),20000).catch(()=>false))m3dBare(root);
    root.userData.missing=[...extra.missing];root.userData.extra=extra.size;return root
  }finally{extra.free()}
}
async function m3dBuild(L,blob,ext,manager,extra){
  if(ext==='glb'||ext==='gltf'){
    if(ext==='gltf'){
      // Spesso geometria e immagini stanno in file separati: senza immagini si vede la forma, senza geometria niente.
      const j=JSON.parse(await blob.text()),out=k=>(j[k]||[]).map(b=>b.uri).filter(u=>u&&!/^data:/.test(u));
      await extra.load([...out('buffers'),...out('images')]);if(out('buffers').some(u=>!extra.blob(u)))throw Error('separato')
    }
    const loader=new L.GLTFLoader(manager),draco=m3dDraco(L);loader.setMeshoptDecoder(L.MeshoptDecoder);loader.setDRACOLoader(draco);
    try{const {scene}=await loader.parseAsync(await blob.arrayBuffer(),'');if(!scene)throw Error('vuoto');return scene}finally{draco.dispose()}
  }
  if(ext==='fbx'||ext==='dae'){
    let root;
    if(ext==='fbx'){await extra.load(await m3dNames(blob));root=new L.FBXLoader(manager).parse(await blob.arrayBuffer(),'')}
    else{
      const text=await textAll(blob);
      await extra.load([...text.matchAll(new RegExp('>\\s*([^<>]+\\.(?:'+M3D_IMG+'))\\s*<','gi'))].map(m=>m[1].replace(/&amp;/g,'&')));
      root=new L.ColladaLoader(manager).parse(text,'')?.scene
    }
    if(!root)throw Error('vuoto');
    // Senza normali la luce non saprebbe dove cade e il modello resterebbe nero.
    root.traverse(o=>{for(const m of [o.material].flat())if(m)m.side=L.DoubleSide;if(o.isMesh&&!o.geometry.attributes.normal)o.geometry.computeVertexNormals()});return root
  }
  let root;
  if(ext==='stl'){
    const g=new L.STLLoader(manager).parse(await blob.arrayBuffer());
    g.computeVertexNormals(); // molti programmi lasciano a zero le normali nel file
    const color=!!g.attributes.color;
    root=new L.Mesh(g,new L.MeshStandardMaterial({color:color?0xffffff:0xb9c2cc,vertexColors:color,roughness:.6,metalness:.05}))
  }else if(ext==='ply'){
    const g=new L.PLYLoader(manager).parse(await blob.arrayBuffer()),color=!!g.attributes.color;
    // Senza facce è una nuvola di punti, come quelle degli scanner.
    if(!g.index){g.computeBoundingSphere();root=new L.Points(g,new L.PointsMaterial({size:(g.boundingSphere?.radius||1)*.006,color:color?0xffffff:0xb9c2cc,vertexColors:color}))}
    else{if(!g.attributes.normal)g.computeVertexNormals();root=new L.Mesh(g,new L.MeshStandardMaterial({color:color?0xffffff:0xb9c2cc,vertexColors:color,roughness:.6,metalness:.05}))}
  }else if(ext==='obj')root=await objParse(L,blob,manager,extra);
  else root=new L.ThreeMFLoader(manager).parse(await blob.arrayBuffer());
  root.traverse(o=>{for(const m of [o.material].flat())if(m)m.side=L.DoubleSide});
  // Nella stampa 3D l'altezza è Z.
  if(ext!=='obj'&&ext!=='ply')root.rotation.x=-Math.PI/2;
  return root
}
/* Prepara la scena con il modello centrato e di raggio 1, così luci e distanze valgono per ogni misura. */
async function m3dScene(blob,ext,canvas,alive,say=()=>{},find=null){
  const L=await withTimeout(m3dLib(),20000);if(!alive())return null;
  const view={L,draw(){}},root=await m3dParse(L,blob,ext,()=>view.draw(),alive,say,find);
  if(!root)return null;
  let renderer=null,env=null;
  try{
    if(!alive()){m3dDispose(root);return null}
    const holder=new L.Group();holder.add(root);
    const box=new L.Box3().setFromObject(holder),size=box.getSize(new L.Vector3()),r=size.length()/2;
    if(box.isEmpty()||!(r>0)||!Number.isFinite(r))throw Error('vuoto');
    root.position.sub(box.getCenter(new L.Vector3()));holder.scale.setScalar(1/r);
    let triangles=0;
    root.traverse(o=>{if(o.isMesh&&o.geometry)triangles+=(o.geometry.index||o.geometry.attributes.position)?.count/3||0});
    renderer=new L.WebGLRenderer({canvas,antialias:true,alpha:true});
    const scene=new L.Scene();
    // Sta solo sulla scheda grafica: va rifatta se il sistema toglie e poi restituisce il contesto WebGL.
    const light=()=>{
      const pm=new L.PMREMGenerator(renderer),room=new L.RoomEnvironment();
      env?.dispose();env=pm.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.5;room.dispose();pm.dispose()
    };
    light();
    const sun=new L.DirectionalLight(0xffffff,1.1);sun.position.set(2,4,3);
    scene.add(holder,new L.HemisphereLight(0xffffff,0x555560,.6),sun);
    const camera=new L.PerspectiveCamera(40,1,.01,40);
    const fit=(w,h)=>{
      // Conta il lato più stretto: in verticale è la larghezza.
      const half=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,w/h));
      camera.position.set(.62,.5,.85).normalize().multiplyScalar(1.05/Math.sin(half));camera.lookAt(0,0,0)
    };
    const resize=(w,h,ratio)=>{renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
    return Object.assign(view,{missing:root.userData.missing||[],extra:root.userData.extra||0,renderer,camera,fit,resize,light,triangles:Math.round(triangles),size:[size.x,size.z,size.y],
      render:()=>renderer.render(scene,camera),
      dots:(n,w,h)=>m3dDots(L,root,n).map(p=>{p.project(camera);return [(p.x+1)/2*w,(1-p.y)/2*h]}),
      free(){view.draw=()=>{};m3dDispose(root);env.dispose();renderer.dispose();renderer.forceContextLoss()}})
  }catch(e){m3dDispose(root);env?.dispose();if(renderer){renderer.dispose();renderer.forceContextLoss()}throw e}
}
/* Punti sparsi sulla superficie: i triangoli si scelgono a caso e pesano quanto la loro area. */
function m3dDots(L,root,n){
  const parts=[],clouds=[];let total=0;root.updateWorldMatrix(true,true);
  root.traverse(o=>{
    const p=o.visible&&o.geometry?.attributes.position;if(!p)return;
    if(o.isPoints)clouds.push(o);
    else if(o.isMesh){const k=Math.floor((o.geometry.index||p).count/3);if(k){total+=k;parts.push({o,p,ix:o.geometry.index,end:total,from:total-k})}}
  });
  const at=(o,p,i)=>(o.isMesh&&o.getVertexPosition?o.getVertexPosition(i,new L.Vector3()):new L.Vector3().fromBufferAttribute(p,i)).applyMatrix4(o.matrixWorld);
  const good=v=>Number.isFinite(v.x+v.y+v.z);
  if(!parts.length)return clouds.length?Array.from({length:n},(_,i)=>{const o=clouds[i%clouds.length],p=o.geometry.attributes.position;return at(o,p,Math.floor(Math.random()*p.count))}).filter(good):[];
  const picks=[];let sum=0;
  for(let i=0;i<n*3;i++){
    const t=Math.floor(Math.random()*total),{o,p,ix,from}=parts.find(x=>t<x.end),v=[0,1,2].map(k=>{const j=(t-from)*3+k;return at(o,p,ix?ix.getX(j):j)});
    const area=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length();
    if(area>0&&Number.isFinite(area)){sum+=area;picks.push({v,sum})}
  }
  if(!picks.length)return [];
  return Array.from({length:n},()=>{
    const r=Math.random()*sum;let a=0,b=picks.length-1;while(a<b){const m=a+b>>1;if(picks[m].sum<r)a=m+1;else b=m}
    let x=Math.random(),y=Math.random();if(x+y>1){x=1-x;y=1-y}
    const [p,q,s]=picks[a].v;return p.clone().multiplyScalar(1-x-y).addScaledVector(q,x).addScaledVector(s,y)
  })
}
function m3dShot(view){
  // Il contenuto WebGL va copiato subito dopo il disegno. Il fondo evita il nero del JPEG.
  const src=view.renderer.domElement,c=document.createElement('canvas'),k=360/Math.max(src.width,src.height),x=c.getContext('2d');
  c.width=c.height=360;x.fillStyle='#2c2c30';x.fillRect(0,0,360,360);
  view.render();x.drawImage(src,(360-src.width*k)/2,(360-src.height*k)/2,src.width*k,src.height*k);return c
}
/* Miniatura all'importazione. */
async function m3dThumb(blob,ext,near=[]){
  // Quelli pesanti la ricevono alla prima apertura, senza rallentare l'aggiunta.
  if(blob.size>(isStep(ext)?M3D_HEAVY:M3D_EASY[ext]*1048576)||m3dRisk(ext,blob.size))return null;
  // Aggiungere un file non deve avviare lo scaricamento del convertitore.
  if(isStep(ext)&&!await stepCached())return null;
  let live=true;
  // Se la memoria finisce qui il file non è ancora salvato: al nuovo tentativo si salta la miniatura.
  const run=uid();if(blob.size>M3D_HEAVY)m3dRun(ext,blob.size,blob.name,run);
  const work=m3dScene(blob,ext,document.createElement('canvas'),()=>live,undefined,m3dFinder(near.filter(f=>f!==blob),f=>f,'')).then(view=>{
    if(!view)return null;
    try{view.resize(360,360,1);view.fit(1,1);return m3dShot(view)}finally{view.free()}
  });
  try{return await withTimeout(work,25000)}finally{live=false;m3dRunEnd(run)}
}
/* Miniatura recuperata dopo l'importazione: modelli 3D alla prima apertura, PDF durante l'indicizzazione. */
async function keepThumb(id,canvas,again=false){
  try{
    const thumb=await toJpeg(canvas,360);let saved=false;
    // Rifatta uguale non si riscrive, e l'elenco non si ridisegna.
    if(again&&(await get('thumbs',id))?.size===thumb.size)return;
    await tx(['items','thumbs'],'readwrite',t=>onRead(t.objectStore('items').get(id),it=>{
      if(it&&!it.trashedAt){t.objectStore('thumbs').put(thumb,id);saved=true}
    }),true);
    if(saved&&items.has(id)&&(again||!thumbs.has(id))){if(thumbs.has(id))URL.revokeObjectURL(thumbs.get(id));thumbs.set(id,URL.createObjectURL(thumb));if(!SEL.on)render()}
  }catch(e){}finally{dropVis(canvas)}
}
function m3dFree(){const v=m3dNow;m3dNow=null;v?.stop()}
const m3dOver=ext=>'Il modello supera '+M3D_MAX[ext]+' MB e richiede più memoria di quella che un browser può usare. Tocca Condividi per aprirlo con un\'altra app.';
/* Con «find» il modello sta in uno ZIP: niente miniatura, e i file accanto si cercano lì dentro. */
async function showModel(it,blob,seq,anyway=false,find=null){
  const ext=m3dExt(it),box=document.createElement('div'),note=document.createElement('div');
  vb.classList.add('vid');box.className='v3d';note.className='docph';note.setAttribute('role','status');
  note.innerHTML='<b>'+esc(ext.toUpperCase())+'</b><span></span>';
  const say=(text,busy=true)=>{box.classList.toggle('busy',busy);note.querySelector('span').textContent=text};
  if(blob.size>M3D_MAX[ext]*1048576){say(m3dOver(ext),false);vb.append(note);return}
  const risk=anyway?'':m3dRisk(ext,blob.size);
  if(risk){
    say(risk==='bad'?'Con un modello di questa dimensione l\'app si è già fermata su questo dispositivo. Chiudi le altre app prima di riprovare. I file salvati non corrono rischi.':
      'È un modello pesante ('+fmtSize(blob.size)+'), più di quelli già aperti su questo dispositivo. Può richiedere qualche minuto o far ricaricare l\'app. I file salvati non corrono rischi.',false);
    const go=document.createElement('button');go.type='button';go.className='vunzip';go.textContent=risk==='bad'?'Riprova comunque':'Apri comunque';
    go.addEventListener('click',()=>{if(seq===vSeq&&note.isConnected){note.remove();showModel(it,blob,seq,true,find)}});
    note.append(go);vb.append(note);return
  }
  say('Apro il modello…');
  // Durante l'apertura gira una sfera di pallini (dots.js), che alla fine diventa il modello.
  const ball=dotBall();box.append(ball,note);vb.append(box);
  let view=null;const run=uid();
  try{
    // Lascia comparire il messaggio: la lettura del modello occupa il processore.
    await new Promise(r=>setTimeout(r,60));
    const canvas=document.createElement('canvas'),alive=()=>seq===vSeq&&box.isConnected;
    if(!alive())return;
    if(blob.size>M3D_HEAVY)m3dRun(ext,blob.size,it.name,run);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Modello 3D '+it.name);
    view=await m3dScene(blob,ext,canvas,alive,say,find||m3dNear(it));
    if(!view){m3dRunEnd(run);return}
    if(!alive()){m3dRunEnd(run);view.free();return}
    // Materiali e immagini possono essere arrivati dopo il modello: la miniatura si aggiorna.
    const again=thumbs.has(it.id),shot=!find&&!it.trashedAt&&(!again||view.extra>0);
    if(shot){view.resize(360,360,1);view.fit(1,1);keepThumb(it.id,m3dShot(view),again)}
    const from=flowStill()?[]:ballNow(ball,box);let endDots=()=>{};
    ball.remove();note.remove();box.append(canvas);box.classList.remove('busy');
    const controls=new view.L.OrbitControls(view.camera,canvas);
    controls.enableDamping=!flowStill();controls.dampingFactor=.12;controls.minDistance=.15;controls.maxDistance=14;
    let raf=0;
    // Si ridisegna solo quando qualcosa cambia: un modello fermo non consuma batteria.
    const draw=view.draw=()=>{raf||=requestAnimationFrame(()=>{raf=0;controls.update();view.render()})};
    controls.addEventListener('change',draw);
    const home=()=>{controls.target.set(0,0,0);view.fit(box.clientWidth||1,box.clientHeight||1);draw()};
    const size=()=>{const w=box.clientWidth,h=box.clientHeight;if(w&&h){view.resize(w,h,Math.min(2,window.devicePixelRatio||1));draw()}};
    let first=true;const watch=new ResizeObserver(()=>{size();if(first&&box.clientWidth){
      first=false;home();
      if(from.length){controls.update();view.render();endDots=dotMorph(box,canvas,from,view.dots(1400,box.clientWidth,box.clientHeight))}
    }});watch.observe(box);
    canvas.addEventListener('webglcontextrestored',()=>setTimeout(()=>{if(!canvas.isConnected)return;view.light();draw()}));
    // Come nei PDF: muovendo il modello le barre si nascondono, un tocco le mostra o le nasconde.
    // Doppio tocco: torna alla vista iniziale.
    let down=null,last=0;
    canvas.addEventListener('pointerdown',e=>{down=e.isPrimary?{x:e.clientX,y:e.clientY}:null});
    canvas.addEventListener('pointermove',e=>{
      if(down&&!vw.classList.contains('bare')&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10){vw.classList.add('bare');vMenuClose();endRename(true)}
    });
    canvas.addEventListener('pointerup',e=>{
      const from=down;down=null;
      if(!e.isPrimary||!from||Math.hypot(e.clientX-from.x,e.clientY-from.y)>10){last=0;return}
      const now=performance.now();if(now-last<320){last=0;vw.classList.remove('bare');home();return}
      last=now;if(Date.now()-vMenuCtl.at>400)vw.classList.toggle('bare')
    });
    canvas.addEventListener('pointercancel',()=>{down=null});
    // La memoria può mancare anche appena dopo il primo disegno.
    const steady=setTimeout(()=>m3dLearn(m3dKind(ext),blob.size,true),2500);
    m3dNow={stop(){endDots();clearTimeout(steady);m3dRunEnd(run);cancelAnimationFrame(raf);watch.disconnect();controls.dispose();view.free()}};
    const n=v=>(+v.toPrecision(4)).toLocaleString(LC);
    $('#vInfo').textContent+=(ext==='stl'||ext==='3mf'||isStep(ext)?' · '+view.size.map(n).join(' × ')+(isStep(ext)?' mm':''):'')+(view.triangles?' · '+view.triangles.toLocaleString(LC)+' triangoli':'')+
      (view.missing.length?' · '+(view.missing.length===1?'manca '+view.missing[0]:'mancano '+view.missing.length+' file di materiali'):'');
  }catch(e){
    const why=String(e?.message||''),full=blob.size>M3D_HEAVY&&(e instanceof RangeError&&!/bounds|offset|multiple/i.test(why)||/memory|alloc|abort/i.test(why));
    if(full||why==='tempo')m3dLearn(m3dKind(ext),blob.size,false);else m3dRunEnd(run);
    // Fallito in ritardo: il modello attivo può essere già quello aperto dopo.
    if(seq===vSeq&&m3dNow)m3dFree();else view?.free();
    if(seq!==vSeq||!box.isConnected)return;
    vw.classList.remove('bare');box.replaceChildren(note);
    say(full?'La memoria disponibile non basta per questo modello. Chiudi le altre app e riprova, oppure tocca Condividi per aprirlo con un\'altra app.':
      isStep(ext)&&(why==='rete'||why==='load')?'Per il primo file CAD serve la connessione: riprova quando sei online.':
      isStep(ext)&&why==='vuoto'?'Il file non contiene geometria: potrebbe essere un assieme che rimanda ad altri file.':
      isStep(ext)&&why==='tempo'?'Il modello è troppo complesso da convertire qui. Tocca Condividi per aprirlo con un\'altra app.':
      why==='rete'?'Per il primo modello con compressione Draco serve la connessione: riprova quando sei online.':
      why==='separato'?'Questo GLTF usa altri file che non trovo. Aggiungili nella stessa cartella o tieni tutto in uno ZIP, oppure esportalo come GLB.':
      /KTX2/i.test(why)?'Il modello usa una compressione non supportata. Tocca Condividi per aprirlo con un\'altra app.':
      'Non riesco ad aprire questo modello. Tocca Condividi per aprirlo con un\'altra app.',false)
  }
}
/* ---------- contenuto degli ZIP ---------- */
/* Legge solo l'indice in fondo al file, senza caricarlo né estrarlo. Null se non è uno ZIP leggibile (anche ZIP64). */
const CP850='ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
async function zipIndex(blob){
  const read=async(a,b)=>new DataView(await blob.slice(a,b).arrayBuffer());
  const from=Math.max(0,blob.size-65557),tail=await read(from,blob.size);
  let end=tail.byteLength-22;
  while(end>=0&&!(tail.getUint32(end,true)===0x06054b50&&end+22+tail.getUint16(end+20,true)<=tail.byteLength))end--;
  if(end<0)return null;
  const count=tail.getUint16(end+10,true),size=tail.getUint32(end+12,true),start=tail.getUint32(end+16,true);
  if(count===65535||start===0xffffffff||start+size>blob.size)return null;
  const d=await read(start,start+size),list=[];
  const strict=new TextDecoder('utf-8',{fatal:true}),old={decode:b=>Array.from(b,c=>c<128?String.fromCharCode(c):CP850[c-128]).join('')};
  for(let n=0,p=0;n<count;n++){
    if(p+46>size||d.getUint32(p,true)!==0x02014b50)return null;
    const next=p+46+d.getUint16(p+28,true);if(next>size)return null;
    const raw=new Uint8Array(d.buffer,p+46,next-p-46);let name;
    try{name=strict.decode(raw)}catch(e){name=old.decode(raw)}
    if(!/[\\/]$/.test(name)&&!name.startsWith('__MACOSX/'))list.push({name,size:d.getUint32(p+24,true),locked:!!(d.getUint16(p+8,true)&1),
      method:d.getUint16(p+10,true),crc:d.getUint32(p+16,true),packed:d.getUint32(p+20,true),at:d.getUint32(p+42,true)});
    p=next+d.getUint16(p+30,true)+d.getUint16(p+32,true)
  }
  return list.sort((a,b)=>byTitle.compare(a.name,b.name))
}
const ZIP_ROWS=1000;
// I file estratti stanno in memoria finché non vengono salvati.
const UNZIP_MAX=300*1048576,UNZIP_FILES=500;
// Senza tipo il browser non riproduce audio e video né mostra gli SVG.
const UNZIP_TYPE={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',avif:'image/avif',heic:'image/heic',heif:'image/heif',svg:'image/svg+xml',
  mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg',flac:'audio/flac',
  pdf:'application/pdf',zip:'application/zip',txt:'text/plain',csv:'text/csv'};
async function zipFile(blob,e){
  const h=new DataView(await blob.slice(e.at,e.at+30).arrayBuffer());
  if(h.byteLength<30||h.getUint32(0,true)!==0x04034b50)throw Error('zip');
  const from=e.at+30+h.getUint16(26,true)+h.getUint16(28,true),data=blob.slice(from,from+e.packed);
  if(e.method!==0&&e.method!==8)throw Error('zip');
  const reader=(e.method?data.stream().pipeThrough(new DecompressionStream('deflate-raw')):data.stream()).getReader(),parts=[];
  let crc=0xffffffff,size=0;
  for(;;){
    const {done,value}=await reader.read();if(done)break;
    size+=value.length;
    // Un file alterato può dichiarare poco e contenere moltissimo.
    if(size>e.size){reader.cancel().catch(()=>{});throw Error('zip')}
    crc=bkCRCStep(crc,value);parts.push(value)
  }
  if(size!==e.size||((crc^0xffffffff)>>>0)!==e.crc)throw Error('zip');
  const name=e.name.split(/[\\/]/).pop();
  return new File(parts,name,{type:UNZIP_TYPE[name.split('.').pop().toLowerCase()]||''})
}
// Gli allegati restano con la loro nota e il cestino non si modifica.
const canUnzip=it=>!!it&&it.kind!=='note'&&(extOf(it.name)==='ZIP'||richOf(it.name)==='arc')&&!it.note&&!it.trashedAt;
/* I file da estrarre e, se non si può, il motivo. */
function unzipPlan(list){
  const wanted=list.filter(e=>!/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\._[^/]*)$|(^|\/)__MACOSX\//i.test(e.name)),total=list.reduce((a,e)=>a+e.size,0);
  return {wanted,total,why:list.some(e=>e.locked)?'Gli archivi protetti da password non si possono estrarre qui.':
    wanted.length>UNZIP_FILES||total>UNZIP_MAX?'Si possono estrarre al massimo '+UNZIP_FILES+' file e '+UNZIP_MAX/1048576+' MB per archivio.':
    typeof DecompressionStream!=='function'?'Per estrarre serve una versione più recente del browser (iOS 16.4 o successiva).':''}
}
/* Null se «step», chiamata a ogni file, restituisce false. */
async function unzipRead(blob,list,step){
  const files=[];let bad=0;
  for(const e of list){
    if(step(files.length+bad+1)===false)return null;
    try{files.push(await zipFile(blob,e))}catch(err){bad++}
  }
  return {files,bad}
}
function unzipFolder(it){
  const used=new Set(fList().map(f=>f.name)),base=it.name.replace(/(\.tar)?\.[a-z0-9]{1,5}$/i,'').trim().slice(0,36)||'Archivio';
  let name=base;for(let n=2;used.has(name);n++)name=base+' '+n;
  const f={id:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name,c:FNEXT[fList().length%FNEXT.length],at:Date.now()};
  return fPut(f)?f:null
}
const PARTIAL='Archivio incompleto o danneggiato: possono mancare dei file. Conserva l\'originale.';
const badFiles=n=>n===1?'1 file dell\'archivio era danneggiato o non leggibile':n+' file dell\'archivio erano danneggiati o non leggibili';
/* Estrae tutto in una nuova cartella con il nome dello ZIP. Lo ZIP resta dov'è. */
async function unzipAll(it,blob,list,seq,button){
  button.disabled=true;
  const gone=()=>seq!==vSeq||vw.hidden||vw._ct;   // chiudere il visore annulla, senza aver salvato nulla
  let out;
  try{out=await arcRead(it,blob,list,n=>{if(gone())return false;button.textContent='Estraggo '+n+' di '+list.length+'…'})}
  catch(e){if(gone())return;button.disabled=false;button.textContent='Estrai in una cartella';toast(WHY[e?.message]||'Estrazione non riuscita: memoria insufficiente o archivio danneggiato.',null,6000);return}
  if(!out||gone())return;
  button.disabled=false;button.textContent='Estrai in una cartella';
  if(!out.files.length){toast('Nessun file leggibile in questo archivio');return}
  const f=unzipFolder(it);if(!f)return;
  viewerReturn=null;teardownViewer();if(!$('#search').hidden)closeSearch(true);
  ARCH=TRASH=false;goView('f:'+f.id);fAuto();
  const r=await addFiles(out.files);
  const warn=[out.bad&&badFiles(out.bad),out.partial&&PARTIAL].filter(Boolean).join('. ');
  // Un salvataggio interrotto conta di più: l'avviso sui file danneggiati si aggiunge, non lo copre.
  if(warn)toast((r?.err?r.err.replace(/\.?$/,'. '):'')+warn,null,8000)
}
/* Dalla selezione: uno ZIP alla volta, ognuno nella sua cartella, così in memoria c'è un solo ZIP.
   Uno ZIP che non si può estrarre non ferma gli altri; lo spazio esaurito sì. */
let UNZIPPING=false;
async function unzipMany(ids){
  if(UNZIPPING)return;
  UNZIPPING=true;
  const made=[],failed=[],cut=[];let added=0,skipped=0,bad=0,stop='';
  const tell=text=>{$('#toast').classList.add('prog');toast(text,null,0)};
  try{
    for(const [n,id] of ids.entries()){
      const it=items.get(id),label=ids.length>1?'Archivio '+(n+1)+' di '+ids.length+' · ':'';
      const no=why=>failed.push({name:it?.name||'Archivio',why});
      if(!canUnzip(it)){no('Il file non è più disponibile.');continue}
      tell(label+'Apro…');tprog(0);
      let out;
      try{
        const blob=await get('blobs',id);if(!fitsBlob(blob,it))throw Error('zip');
        const list=await arcList(it,blob);if(!list)throw Error('zip');
        const {wanted,why}=unzipPlan(list);
        if(why||!wanted.length){no(why||'L\'archivio è vuoto.');continue}
        out=await arcRead(it,blob,wanted,k=>{tell(label+'Estraggo '+k+' di '+wanted.length+'…');tprog((k-1)/wanted.length)})
      }catch(e){no(WHY[e?.message]||'Contenuto non leggibile.');continue}
      if(!out.files.length){no('Nessun file leggibile.');continue}
      const f=unzipFolder(it);if(!f){stop='Cartella non salvata. Controlla lo spazio disponibile.';break}
      made.push(f.id);bad+=out.bad;if(out.partial)cut.push(it.name);
      const r=await addFiles(out.files,null,{id:f.id,label});
      added+=r.ok;skipped+=r.skipped;if(r.err){stop=r.err;break}
    }
  }catch(e){stop='Estrazione interrotta. Riprova.'}
  finally{UNZIPPING=false;$('#toast').classList.remove('prog')}
  render();if(made.length)fAuto();
  const show=made.length&&!panelOpen()?()=>{
    if(SEL.on)endSel();
    const to=made.length===1&&FOLDERS.get(made[0])&&!FOLDERS.get(made[0]).del?'f:'+made[0]:'folders';
    ARCH=TRASH=false;if(filter===to)render();else goView(to)
  }:null;
  const text=[];
  if(made.length)text.push((added===1?'1 file estratto':added+' file estratti')+' in '+(made.length===1?'una cartella':made.length+' cartelle')+(skipped?' · Duplicati saltati '+skipped:'')+'.');
  if(bad)text.push(bad===1?'1 file danneggiato saltato.':bad+' file danneggiati saltati.');
  if(cut.length)text.push((cut.length===1?'«'+cut[0]+'» è incompleto o danneggiato':cut.length+' archivi sono incompleti o danneggiati')+': possono mancare dei file. Conserva l\'originale.');
  if(failed.length===1)text.push('«'+failed[0].name+'» non estratto: '+failed[0].why);
  else if(failed.length)text.push(failed.length+' archivi non estratti: '+failed.slice(0,3).map(x=>x.name).join(', ')+(failed.length>3?andMore(failed.length-3):'')+'.');
  if(stop)text.push(stop);
  (failed.length||bad||cut.length||stop?toast:toastDone)(text.join(' '),show,failed.length||bad||cut.length||stop?8000:5000,'Mostra',true)
}
/* Apre un modello dallo ZIP senza estrarlo in archivio; materiali e immagini si leggono dallo stesso ZIP. */
async function zipModel(it,blob,list,e,seq,button){
  const ext=extLow(e.name),label=button.textContent;
  if(e.size>M3D_MAX[ext]*1048576){toast(m3dOver(ext),null,7000);return}
  button.disabled=true;button.textContent='Apro…';
  const file=await zipFile(blob,e).catch(()=>null);
  if(seq!==vSeq||!button.isConnected)return;
  if(!file){button.disabled=false;button.textContent=label;toast('Contenuto non leggibile.');return}
  const info=$('#vInfo').textContent,back=document.createElement('button');
  const clear=()=>{vbClear();vb.className='vbody';vb.scrollTop=0;vw.classList.remove('bare')};
  clear();$('#vInfo').textContent=file.name+' · '+fmtSize(file.size);
  back.type='button';back.className='vunzip vback';back.textContent='Contenuto dello ZIP';
  back.addEventListener('click',()=>{if(seq!==vSeq)return;clear();$('#vInfo').textContent=info;showZip(it,blob,seq)});
  showModel({id:it.id,name:file.name,kind:'doc'},file,seq,false,m3dFinder(list.filter(o=>o!==e&&!o.locked),o=>zipFile(blob,o),e.name.replace(/\\/g,'/')));
  vb.append(back)
}
async function showZip(it,blob,seq){
  const box=document.createElement('div');box.className='vdoc';vb.classList.add('doc');vb.append(box);
  if(!isZip(it))box.innerHTML='<div class="docph"><b>'+esc(extOf(it.name))+'</b>Apro…</div>';
  let why0='';const list=await arcList(it,blob,()=>seq===vSeq&&box.isConnected).catch(e=>{why0=WHY[e?.message]||'';return null});
  if(seq!==vSeq||!box.isConnected)return;
  if(!list){box.innerHTML='<div class="docph"><b>'+esc(extOf(it.name))+'</b>'+(why0||'Contenuto non leggibile.')+'<br>Tocca Condividi per aprirlo con un\'altra app.</div>';return}
  const {wanted,total,why}=unzipPlan(list);
  box.innerHTML='<div class="vzip"><p>'+list.length.toLocaleString(LC)+' file · '+storageSize(total)+' una volta estratti'+(list.some(e=>e.locked)?' · Protetto da password':'')+'</p>'+(list.partial?'<p role="status">'+PARTIAL+'</p>':'')+
    list.slice(0,ZIP_ROWS).map(e=>'<div><span>'+esc(e.name)+'</span><small>'+storageSize(e.size)+'</small></div>').join('')+
    (list.length>ZIP_ROWS?'<p>'+(EN?'and '+(list.length-ZIP_ROWS).toLocaleString(LC)+' more files':'e altri '+(list.length-ZIP_ROWS).toLocaleString(LC)+' file')+'</p>':'')+'</div>';
  const open=isZip(it)&&typeof DecompressionStream==='function'?list.filter(e=>!e.locked&&m3dExt({name:e.name,kind:'doc'})).slice(0,20):[],top=box.querySelector('.vzip p'),base=e=>e.name.split(/[\\/]/).pop();
  for(const e of open.slice().reverse()){
    const b=document.createElement('button');b.type='button';b.className='vunzip';b.textContent=open.length===1?'Apri il modello 3D':(EN?'Open ':'Apri ')+(open.some(o=>o!==e&&base(o)===base(e))?e.name:base(e));
    b.addEventListener('click',()=>zipModel(it,blob,list,e,seq,b));top.after(b)
  }
  if(!wanted.length||!canUnzip(it))return;
  const el=document.createElement(why?'p':'button');
  if(why)el.textContent=why;else{el.type='button';el.className='vunzip';el.textContent='Estrai in una cartella';el.addEventListener('click',()=>unzipAll(it,blob,wanted,seq,el))}
  (open.length?box.querySelectorAll('.vzip .vunzip')[open.length-1]:top).after(el)
}
