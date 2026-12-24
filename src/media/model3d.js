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
  return m3dP??=loadScript('./vendor/three-0.170.0-archivio-2.min.js').then(()=>{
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
// I file Collada possono essere in UTF-16.
async function textAll(blob){return (await textPreview(blob,Infinity)).text.replace(/^\uFEFF/,'')}
async function m3dParse(L,blob,ext,onTexture,alive,say){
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
  const manager=new L.LoadingManager(onTexture);
  manager.setURLModifier(u=>/^(blob:|data:)/.test(u)?u:'data:,');
  if(ext==='glb'||ext==='gltf'){
    if(ext==='gltf'){
      // Spesso geometria e immagini stanno in file separati, che qui non ci sono.
      const j=JSON.parse(await blob.text());if((j.buffers||[]).some(b=>b.uri&&!/^data:/.test(b.uri)))throw Error('separato')
    }
    const loader=new L.GLTFLoader(manager);loader.setMeshoptDecoder(L.MeshoptDecoder);
    const {scene}=await loader.parseAsync(await blob.arrayBuffer(),'');if(!scene)throw Error('vuoto');return scene
  }
  if(ext==='fbx'||ext==='dae'){
    const root=ext==='fbx'?new L.FBXLoader(manager).parse(await blob.arrayBuffer(),''):new L.ColladaLoader(manager).parse(await textAll(blob),'')?.scene;
    if(!root)throw Error('vuoto');
    root.traverse(o=>{for(const m of [o.material].flat())if(m)m.side=L.DoubleSide});return root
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
  }else if(ext==='obj')root=new L.OBJLoader(manager).parse(await blob.text());
  else root=new L.ThreeMFLoader(manager).parse(await blob.arrayBuffer());
  root.traverse(o=>{for(const m of [o.material].flat())if(m)m.side=L.DoubleSide});
  // Nella stampa 3D l'altezza è Z.
  if(ext!=='obj'&&ext!=='ply')root.rotation.x=-Math.PI/2;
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
    return Object.assign(view,{renderer,camera,fit,resize,light,triangles:Math.round(triangles),size:[size.x,size.z,size.y],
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
  // Quelli pesanti la ricevono alla prima apertura, senza rallentare l'aggiunta.
  if(blob.size>(isStep(ext)?M3D_HEAVY:M3D_EASY[ext]*1048576)||m3dRisk(ext,blob.size))return null;
  // Aggiungere un file non deve avviare lo scaricamento del convertitore.
  if(isStep(ext)&&!await stepCached())return null;
  let live=true;
  // Se la memoria finisce qui il file non è ancora salvato: al nuovo tentativo si salta la miniatura.
  const run=uid();if(blob.size>M3D_HEAVY)m3dRun(ext,blob.size,blob.name,run);
  const work=m3dScene(blob,ext,document.createElement('canvas'),()=>live).then(view=>{
    if(!view)return null;
    try{view.resize(360,360,1);view.fit(1,1);return m3dShot(view)}finally{view.free()}
  });
  try{return await withTimeout(work,25000)}finally{live=false;m3dRunEnd(run)}
}
/* Miniatura recuperata dopo l'importazione: modelli 3D alla prima apertura, PDF durante l'indicizzazione. */
async function keepThumb(id,canvas){
  try{
    const thumb=await toJpeg(canvas,360);let saved=false;
    await tx(['items','thumbs'],'readwrite',t=>onRead(t.objectStore('items').get(id),it=>{
      if(it&&!it.trashedAt){t.objectStore('thumbs').put(thumb,id);saved=true}
    }));
    if(saved&&items.has(id)&&!thumbs.has(id)){thumbs.set(id,URL.createObjectURL(thumb));if(!SEL.on)render()}
  }catch(e){}finally{dropVis(canvas)}
}
/* Il bagliore cambia a ogni apertura: colori, lato da cui arriva, direzione, velocità e grandezza.
   I centri stanno lungo il bordo dello schermo o poco fuori, su qualsiasi lato: anche muovendosi restano lontani dalla scritta al centro. */
let m3dGlowAt=null;
function m3dGlow(el){
  const rnd=(a,b)=>a+Math.random()*(b-a),old=m3dGlowAt,set=(k,v)=>el.style.setProperty(k,v);
  // Rispetto all'apertura precedente colore e lato cambiano sempre in modo evidente; il secondo bagliore è lontano dal primo.
  const hue=old?old.hue+rnd(60,300):rnd(0,360),turn=old?old.turn+rnd(50,310):rnd(0,360);
  m3dGlowAt={hue,turn};
  [[hue,turn],[hue+rnd(50,310),turn+rnd(80,280)]].forEach(([h,t],i)=>{
    const n=i+1,a=t*Math.PI/180,time=rnd(5,10);
    set('--h'+n,(h%360).toFixed());set('--x'+n,(50+Math.cos(a)*rnd(68,82)).toFixed(1)+'%');set('--y'+n,(50+Math.sin(a)*rnd(45,60)).toFixed(1)+'%');
    set('--r'+n,rnd(0,360).toFixed()+'deg');set('--z'+n,rnd(.75,1.1).toFixed(2));set('--t'+n,time.toFixed(1)+'s');set('--d'+n,(-rnd(0,time*2)).toFixed(1)+'s')
  })
}
function m3dFree(){const v=m3dNow;m3dNow=null;v?.stop()}
async function showModel(it,blob,seq,anyway=false){
  const ext=m3dExt(it),box=document.createElement('div'),note=document.createElement('div');
  vb.classList.add('vid');box.className='v3d';note.className='docph';note.setAttribute('role','status');
  // Durante l'apertura tutto lo schermo ha il bagliore della ricerca (progress.css).
  const glow=document.createElement('i');glow.className='air';glow.setAttribute('aria-hidden','true');m3dGlow(glow);box.append(glow);
  note.innerHTML='<b>'+esc(ext.toUpperCase())+'</b><span></span>';
  const say=(text,busy=true)=>{box.classList.toggle('ai-on',busy);note.querySelector('span').textContent=text};
  if(blob.size>M3D_MAX[ext]*1048576){say('Il modello supera '+M3D_MAX[ext]+' MB e richiede più memoria di quella che un browser può usare. Tocca Condividi per aprirlo con un\'altra app.',false);vb.append(note);return}
  const risk=anyway?'':m3dRisk(ext,blob.size);
  if(risk){
    say(risk==='bad'?'Con un modello di questa dimensione l\'app si è già fermata su questo dispositivo. Chiudi le altre app prima di riprovare. I file salvati non corrono rischi.':
      'È un modello pesante ('+fmtSize(blob.size)+'), più di quelli già aperti su questo dispositivo. Può richiedere qualche minuto o far ricaricare l\'app. I file salvati non corrono rischi.',false);
    const go=document.createElement('button');go.type='button';go.className='vunzip';go.textContent=risk==='bad'?'Riprova comunque':'Apri comunque';
    go.addEventListener('click',()=>{if(seq===vSeq&&note.isConnected){note.remove();showModel(it,blob,seq,true)}});
    note.append(go);vb.append(note);return
  }
  say('Apro il modello…');box.append(note);vb.append(box);
  let view=null;const run=uid();
  try{
    // Lascia comparire il messaggio: la lettura del modello occupa il processore.
    await new Promise(r=>setTimeout(r,60));
    const canvas=document.createElement('canvas'),alive=()=>seq===vSeq&&box.isConnected;
    if(!alive())return;
    if(blob.size>M3D_HEAVY)m3dRun(ext,blob.size,it.name,run);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Modello 3D '+it.name);
    view=await m3dScene(blob,ext,canvas,alive,say);
    if(!view){m3dRunEnd(run);return}
    if(!alive()){m3dRunEnd(run);view.free();return}
    const shot=!thumbs.has(it.id)&&!it.trashedAt;
    if(shot){view.resize(360,360,1);view.fit(1,1);keepThumb(it.id,m3dShot(view))}
    note.remove();box.append(canvas);box.classList.remove('ai-on');setTimeout(()=>glow.remove(),500);
    const controls=new view.L.OrbitControls(view.camera,canvas);
    controls.enableDamping=!flowStill();controls.dampingFactor=.12;controls.minDistance=.15;controls.maxDistance=14;
    let raf=0;
    // Si ridisegna solo quando qualcosa cambia: un modello fermo non consuma batteria.
    const draw=view.draw=()=>{raf||=requestAnimationFrame(()=>{raf=0;controls.update();view.render()})};
    controls.addEventListener('change',draw);
    const home=()=>{controls.target.set(0,0,0);view.fit(box.clientWidth||1,box.clientHeight||1);draw()};
    const size=()=>{const w=box.clientWidth,h=box.clientHeight;if(w&&h){view.resize(w,h,Math.min(2,window.devicePixelRatio||1));draw()}};
    let first=true;const watch=new ResizeObserver(()=>{size();if(first&&box.clientWidth){first=false;home()}});watch.observe(box);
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
    m3dNow={stop(){clearTimeout(steady);m3dRunEnd(run);cancelAnimationFrame(raf);watch.disconnect();controls.dispose();view.free()}};
    const n=v=>(+v.toPrecision(4)).toLocaleString('it');
    $('#vInfo').textContent+=(ext==='stl'||ext==='3mf'||isStep(ext)?' · '+view.size.map(n).join(' × ')+(isStep(ext)?' mm':''):'')+(view.triangles?' · '+view.triangles.toLocaleString('it')+' triangoli':'');
  }catch(e){
    const why=String(e?.message||''),full=blob.size>M3D_HEAVY&&(e instanceof RangeError&&!/bounds|offset|multiple/i.test(why)||/memory|alloc|abort/i.test(why));
    if(full||why==='tempo')m3dLearn(m3dKind(ext),blob.size,false);else m3dRunEnd(run);
    if(m3dNow)m3dFree();else view?.free();
    if(seq!==vSeq||!box.isConnected)return;
    vw.classList.remove('bare');box.replaceChildren(note);
    say(full?'La memoria disponibile non basta per questo modello. Chiudi le altre app e riprova, oppure tocca Condividi per aprirlo con un\'altra app.':
      isStep(ext)&&(why==='rete'||why==='load')?'Per il primo file CAD serve la connessione: riprova quando sei online.':
      isStep(ext)&&why==='vuoto'?'Il file non contiene geometria: potrebbe essere un assieme che rimanda ad altri file.':
      isStep(ext)&&why==='tempo'?'Il modello è troppo complesso da convertire qui. Tocca Condividi per aprirlo con un\'altra app.':
      why==='separato'?'Questo GLTF usa altri file che non contiene. Esportalo come GLB, che riunisce tutto.':
      /DRACO|KTX2/i.test(why)?'Il modello usa una compressione non supportata. Tocca Condividi per aprirlo con un\'altra app.':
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
  const wanted=list.filter(e=>!/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\._[^\/]*)$|(^|\/)__MACOSX\//i.test(e.name)),total=list.reduce((a,e)=>a+e.size,0);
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
  await addFiles(out.files);
  const warn=[out.bad&&badFiles(out.bad),out.partial&&PARTIAL].filter(Boolean).join('. ');if(warn)toast(warn,null,8000)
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
  else if(failed.length)text.push(failed.length+' archivi non estratti: '+failed.slice(0,3).map(x=>x.name).join(', ')+(failed.length>3?' e altri '+(failed.length-3):'')+'.');
  if(stop)text.push(stop);
  toast(text.join(' '),show,failed.length||bad||cut.length||stop?8000:5000,'Mostra',true)
}
async function showZip(it,blob,seq){
  const box=document.createElement('div');box.className='vdoc';vb.classList.add('doc');vb.append(box);
  if(!isZip(it))box.innerHTML='<div class="docph"><b>'+esc(extOf(it.name))+'</b>Apro…</div>';
  let why0='';const list=await arcList(it,blob,()=>seq===vSeq&&box.isConnected).catch(e=>{why0=WHY[e?.message]||'';return null});
  if(seq!==vSeq||!box.isConnected)return;
  if(!list){box.innerHTML='<div class="docph"><b>'+esc(extOf(it.name))+'</b>'+(why0||'Contenuto non leggibile.')+'<br>Tocca Condividi per aprirlo con un\'altra app.</div>';return}
  const {wanted,total,why}=unzipPlan(list);
  box.innerHTML='<div class="vzip"><p>'+list.length.toLocaleString('it')+' file · '+storageSize(total)+' una volta estratti'+(list.some(e=>e.locked)?' · Protetto da password':'')+'</p>'+(list.partial?'<p role="status">'+PARTIAL+'</p>':'')+
    list.slice(0,ZIP_ROWS).map(e=>'<div><span>'+esc(e.name)+'</span><small>'+storageSize(e.size)+'</small></div>').join('')+
    (list.length>ZIP_ROWS?'<p>e altri '+(list.length-ZIP_ROWS).toLocaleString('it')+' file</p>':'')+'</div>';
  if(!wanted.length||!canUnzip(it))return;
  const el=document.createElement(why?'p':'button');
  if(why)el.textContent=why;else{el.type='button';el.className='vunzip';el.textContent='Estrai in una cartella';el.addEventListener('click',()=>unzipAll(it,blob,wanted,seq,el))}
  box.querySelector('.vzip p').after(el)
}
