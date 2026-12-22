/* ---------- modelli 3D ---------- */
// I modelli restano di tipo 'doc': le versioni precedenti dell'app possono così ripristinarne le copie.
// Limiti in MB: il modello aperto occupa in memoria diverse volte il file, soprattutto OBJ (testo) e 3MF (compresso).
const M3D_MAX={stl:100,glb:100,obj:40,'3mf':30,step:20,stp:20};
const isStep=ext=>ext==='step'||ext==='stp';
const m3dExt=it=>{const e=String(it.name).split('.').pop().toLowerCase();return it.kind==='doc'&&Object.hasOwn(M3D_MAX,e)?e:''};
let m3dP=null,m3dNow=null;
function m3dLib(){
  return m3dP??=loadScript('./vendor/three-0.170.0-archivio.min.js').then(()=>{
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
    const occt=await occtimportjs({wasmBinary:e.data.wasm,print(){},printErr(){}}),r=occt.ReadStepFile(new Uint8Array(e.data.file),null);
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
async function stepMeshes(blob,alive,say){
  if(!await stepCached())say('Scarico il convertitore STEP, circa 8 MB. Serve solo la prima volta…');
  const load=async u=>{const r=await fetch(u);if(!r.ok)throw Error('rete');return r};
  let code,wasm;
  try{[code,wasm]=await Promise.all([load(STEP_LIB[0]).then(r=>r.text()),load(STEP_LIB[1]).then(r=>r.arrayBuffer())])}
  catch(e){throw Error('rete')}
  if(!alive())return null;
  say('Converto il modello…');
  const file=await blob.arrayBuffer(),url=URL.createObjectURL(new Blob([code,'\n',STEP_JOB],{type:'text/javascript'}));
  let worker,timer;
  try{
    worker=new Worker(url);
    return await new Promise((ok,no)=>{
      const end=Date.now()+120000;
      // Chiudendo il visore la conversione si ferma subito.
      timer=setInterval(()=>{if(!alive())ok(null);else if(Date.now()>end)no(Error('tempo'))},250);
      worker.onmessage=e=>e.data.error?no(Error(e.data.error)):ok(e.data.meshes);
      worker.onerror=e=>{e.preventDefault();no(Error('step'))};
      worker.postMessage({file,wasm},[file,wasm])
    })
  }finally{clearInterval(timer);worker?.terminate();URL.revokeObjectURL(url)}
}
async function m3dParse(L,blob,ext,onTexture,alive,say){
  if(isStep(ext)){
    const list=await stepMeshes(blob,alive,say);if(!list)return null;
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
  const manager=new L.LoadingManager(onTexture);
  manager.setURLModifier(u=>/^(blob:|data:)/.test(u)?u:'data:,');
  if(ext==='glb'){
    const loader=new L.GLTFLoader(manager);loader.setMeshoptDecoder(L.MeshoptDecoder);
    return (await loader.parseAsync(await blob.arrayBuffer(),'')).scene
  }
  let root;
  if(ext==='stl'){
    const g=new L.STLLoader(manager).parse(await blob.arrayBuffer());
    g.computeVertexNormals(); // molti programmi lasciano a zero le normali nel file
    const color=!!g.attributes.color;
    root=new L.Mesh(g,new L.MeshStandardMaterial({color:color?0xffffff:0xb9c2cc,vertexColors:color,roughness:.6,metalness:.05}))
  }else if(ext==='obj')root=new L.OBJLoader(manager).parse(await blob.text());
  else root=new L.ThreeMFLoader(manager).parse(await blob.arrayBuffer());
  root.traverse(o=>{for(const m of [o.material].flat())if(m)m.side=L.DoubleSide});
  // Nella stampa 3D l'altezza è Z.
  if(ext!=='obj')root.rotation.x=-Math.PI/2;
  return root
}
/* Prepara la scena con il modello centrato e di raggio 1, così luci e distanze valgono per ogni misura. */
async function m3dScene(blob,ext,canvas,alive,say=()=>{}){
  const L=await withTimeout(m3dLib(),20000);if(!alive())return null;
  const view={L,draw(){}},root=await m3dParse(L,blob,ext,()=>view.draw(),alive,say);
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
    const scene=new L.Scene(),pm=new L.PMREMGenerator(renderer),room=new L.RoomEnvironment();
    env=pm.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.5;room.dispose();pm.dispose();
    const sun=new L.DirectionalLight(0xffffff,1.1);sun.position.set(2,4,3);
    scene.add(holder,new L.HemisphereLight(0xffffff,0x555560,.6),sun);
    const camera=new L.PerspectiveCamera(40,1,.01,40);
    const fit=(w,h)=>{
      // Conta il lato più stretto: in verticale è la larghezza.
      const half=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,w/h));
      camera.position.set(.62,.5,.85).normalize().multiplyScalar(1.05/Math.sin(half));camera.lookAt(0,0,0)
    };
    const resize=(w,h,ratio)=>{renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
    return Object.assign(view,{renderer,camera,fit,resize,triangles:Math.round(triangles),size:[size.x,size.z,size.y],
      render:()=>renderer.render(scene,camera),
      free(){view.draw=()=>{};m3dDispose(root);env.dispose();renderer.dispose();renderer.forceContextLoss()}})
  }catch(e){m3dDispose(root);env?.dispose();if(renderer){renderer.dispose();renderer.forceContextLoss()}throw e}
}
function m3dShot(view){
  // Il contenuto WebGL va copiato subito dopo il disegno. Il fondo evita il nero del JPEG.
  const src=view.renderer.domElement,c=document.createElement('canvas'),k=360/Math.max(src.width,src.height),x=c.getContext('2d');
  c.width=c.height=360;x.fillStyle='#2c2c30';x.fillRect(0,0,360,360);
  view.render();x.drawImage(src,(360-src.width*k)/2,(360-src.height*k)/2,src.width*k,src.height*k);return c
}
/* Miniatura all'importazione. */
async function m3dThumb(blob,ext){
  if(blob.size>M3D_MAX[ext]*1048576)return null;
  // Aggiungere un file non deve avviare lo scaricamento del convertitore.
  if(isStep(ext)&&!await stepCached())return null;
  let live=true;
  const work=m3dScene(blob,ext,document.createElement('canvas'),()=>live).then(view=>{
    if(!view)return null;
    try{view.resize(360,360,1);view.fit(1,1);return m3dShot(view)}finally{view.free()}
  });
  try{return await withTimeout(work,25000)}finally{live=false}
}
/* I modelli salvati prima della v156 ricevono la miniatura alla prima apertura. */
async function m3dKeepThumb(id,canvas){
  try{
    const thumb=await toJpeg(canvas,360);let saved=false;
    await tx(['items','thumbs'],'readwrite',t=>onRead(t.objectStore('items').get(id),it=>{
      if(it&&!it.trashedAt){t.objectStore('thumbs').put(thumb,id);saved=true}
    }));
    if(saved&&items.has(id)&&!thumbs.has(id)){thumbs.set(id,URL.createObjectURL(thumb));render()}
  }catch(e){}finally{dropVis(canvas)}
}
function m3dFree(){const v=m3dNow;m3dNow=null;v?.stop()}
async function showModel(it,blob,seq){
  const ext=m3dExt(it),box=document.createElement('div'),note=document.createElement('div');
  vb.classList.add('vid');box.className='v3d';note.className='docph';note.setAttribute('role','status');
  const say=text=>{note.innerHTML='<b>'+esc(ext.toUpperCase())+'</b>'+esc(text)};
  if(blob.size>M3D_MAX[ext]*1048576){say('Il modello supera '+M3D_MAX[ext]+' MB e potrebbe bloccare l\'app. Tocca Condividi per aprirlo con un\'altra app.');vb.append(note);return}
  say('Apro il modello…');box.append(note);vb.append(box);
  let view=null;
  try{
    // Lascia comparire il messaggio: la lettura del modello occupa il processore.
    await new Promise(r=>setTimeout(r,60));
    const canvas=document.createElement('canvas'),alive=()=>seq===vSeq&&box.isConnected;
    if(!alive())return;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Modello 3D '+it.name);
    view=await m3dScene(blob,ext,canvas,alive,say);
    if(!view)return;
    if(!alive()){view.free();return}
    const shot=!thumbs.has(it.id)&&!it.trashedAt;
    if(shot){view.resize(360,360,1);view.fit(1,1);m3dKeepThumb(it.id,m3dShot(view))}
    note.remove();box.append(canvas);
    const controls=new view.L.OrbitControls(view.camera,canvas);
    controls.enableDamping=!flowStill();controls.dampingFactor=.12;controls.minDistance=.15;controls.maxDistance=14;
    let raf=0;
    // Si ridisegna solo quando qualcosa cambia: un modello fermo non consuma batteria.
    const draw=view.draw=()=>{raf||=requestAnimationFrame(()=>{raf=0;controls.update();view.render()})};
    controls.addEventListener('change',draw);
    const home=()=>{controls.target.set(0,0,0);view.fit(box.clientWidth||1,box.clientHeight||1);draw()};
    const size=()=>{const w=box.clientWidth,h=box.clientHeight;if(w&&h){view.resize(w,h,Math.min(2,window.devicePixelRatio||1));draw()}};
    let first=true;const watch=new ResizeObserver(()=>{size();if(first&&box.clientWidth){first=false;home()}});watch.observe(box);
    canvas.addEventListener('webglcontextrestored',()=>setTimeout(draw));
    // Doppio tocco: torna alla vista iniziale.
    let down=null,last=0;
    canvas.addEventListener('pointerdown',e=>{down=e.isPrimary?{x:e.clientX,y:e.clientY}:null});
    canvas.addEventListener('pointerup',e=>{
      if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>10){last=0;return}
      const now=performance.now();if(now-last<320){last=0;home()}else last=now
    });
    m3dNow={stop(){cancelAnimationFrame(raf);watch.disconnect();controls.dispose();view.free()}};
    const n=v=>(+v.toPrecision(4)).toLocaleString('it');
    $('#vInfo').textContent+=(ext==='stl'||ext==='3mf'||isStep(ext)?' · '+view.size.map(n).join(' × ')+(isStep(ext)?' mm':''):'')+(view.triangles?' · '+view.triangles.toLocaleString('it')+' triangoli':'');
  }catch(e){
    if(m3dNow)m3dFree();else view?.free();
    if(seq!==vSeq||!box.isConnected)return;
    box.replaceChildren(note);
    const why=e?.message;
    say(isStep(ext)&&(why==='rete'||why==='load')?'Per il primo file STEP serve la connessione: riprova quando sei online.':
      isStep(ext)&&why==='vuoto'?'Il file non contiene geometria: potrebbe essere un assieme che rimanda ad altri file.':
      isStep(ext)&&why==='tempo'?'Il modello è troppo complesso da convertire qui. Tocca Condividi per aprirlo con un\'altra app.':
      /DRACO|KTX2/i.test(why)?'Il modello usa una compressione non supportata. Tocca Condividi per aprirlo con un\'altra app.':
      'Non riesco ad aprire questo modello. Tocca Condividi per aprirlo con un\'altra app.')
  }
}
/* ---------- contenuto degli ZIP ---------- */
/* Legge solo l'indice in fondo al file, senza caricarlo né estrarlo. Null se non è uno ZIP leggibile (anche ZIP64). */
async function zipIndex(blob){
  const read=async(a,b)=>new DataView(await blob.slice(a,b).arrayBuffer());
  const from=Math.max(0,blob.size-65557),tail=await read(from,blob.size);
  let end=tail.byteLength-22;
  while(end>=0&&!(tail.getUint32(end,true)===0x06054b50&&end+22+tail.getUint16(end+20,true)<=tail.byteLength))end--;
  if(end<0)return null;
  const count=tail.getUint16(end+10,true),size=tail.getUint32(end+12,true),start=tail.getUint32(end+16,true);
  if(count===65535||start===0xffffffff||start+size>blob.size)return null;
  const d=await read(start,start+size),list=[];
  const strict=new TextDecoder('utf-8',{fatal:true}),old=new TextDecoder('windows-1252');
  for(let n=0,p=0;n<count;n++){
    if(p+46>size||d.getUint32(p,true)!==0x02014b50)return null;
    const next=p+46+d.getUint16(p+28,true);if(next>size)return null;
    const raw=new Uint8Array(d.buffer,p+46,next-p-46);let name;
    try{name=strict.decode(raw)}catch(e){name=old.decode(raw)}
    if(!name.endsWith('/')&&!name.startsWith('__MACOSX/'))list.push({name,size:d.getUint32(p+24,true),locked:!!(d.getUint16(p+8,true)&1)});
    p=next+d.getUint16(p+30,true)+d.getUint16(p+32,true)
  }
  return list.sort((a,b)=>a.name.localeCompare(b.name,'it',{numeric:true}))
}
const ZIP_ROWS=1000;
async function showZip(blob,seq){
  const box=document.createElement('div');box.className='vdoc';vb.classList.add('doc');vb.append(box);
  const list=await zipIndex(blob).catch(()=>null);
  if(seq!==vSeq||!box.isConnected)return;
  if(!list){box.innerHTML='<div class="docph"><b>ZIP</b>Contenuto non leggibile.<br>Tocca Condividi per aprirlo con un\'altra app.</div>';return}
  const total=list.reduce((a,e)=>a+e.size,0);
  box.innerHTML='<div class="vzip"><p>'+list.length.toLocaleString('it')+' file · '+storageSize(total)+' una volta estratti'+(list.some(e=>e.locked)?' · Protetto da password':'')+'</p>'+
    list.slice(0,ZIP_ROWS).map(e=>'<div><span>'+esc(e.name)+'</span><small>'+storageSize(e.size)+'</small></div>').join('')+
    (list.length>ZIP_ROWS?'<p>e altri '+(list.length-ZIP_ROWS).toLocaleString('it')+' file</p>':'')+'</div>'
}
