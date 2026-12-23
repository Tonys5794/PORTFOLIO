// FORM 47 • Share downloads between predictive warmup and the interactive viewer.
// CDN first; fall back to the original source without duplicating an active transfer.
const modelUrls=['https://cdn.jsdelivr.net/gh/supercar3d/supercar_3D_asssets@main/basic/bmw/m5/m5.glb','https://raw.githubusercontent.com/supercar3d/supercar_3D_asssets/main/basic/bmw/m5/m5.glb'];
let engineTask,bufferTask,downloadProgress=0,progressListener;
function deadline(p,ms,label){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label)),ms)})]).finally(()=>clearTimeout(timer));}
function engine(){
 if(!engineTask)engineTask=(async()=>{
 const providers=[
 {name:'jsDelivr',modules:()=>Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('three/addons/loaders/DRACOLoader.js'),import('three/addons/environments/RoomEnvironment.js')]),decoder:'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'},
 {name:'esm.sh',modules:()=>Promise.all([import('https://esm.sh/three@0.170.0'),import('https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),import('https://esm.sh/three@0.170.0/examples/jsm/loaders/DRACOLoader.js'),import('https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js')]),decoder:'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'}
 ];
  let err;
  for(const provider of providers){try{return {modules:await deadline(provider.modules(),9000,'Превышено время подключения '+provider.name),provider};}catch(e){err=e;console.warn(provider.name,e);}}
  throw Error('Не удалось подключить 3D-движок: '+(err?.message||err));
 })().catch(e=>{engineTask=null;throw e;});
 return engineTask;
}
function progress(value){downloadProgress=value;progressListener?.(value);}
async function fetchGlb(url){
 const controller=new AbortController();let idle;
 const arm=ms=>{clearTimeout(idle);idle=setTimeout(()=>controller.abort(),ms);};
 const totalTimeout=setTimeout(()=>controller.abort(),90000);
 arm(7000);
 try{
  const response=await fetch(url,{signal:controller.signal,cache:'force-cache'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const len=Number(response.headers.get('content-length'))||8170204;
  arm(15000);
  if(!response.body){const buffer=await response.arrayBuffer();progress(89);return buffer;}
  const reader=response.body.getReader(),chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;arm(15000);chunks.push(value);total+=value.byteLength;progress(Math.min(89,total/len*89));}
  const all=new Uint8Array(total);let at=0;for(const c of chunks){all.set(c,at);at+=c.length;}
  return all.buffer;
 } finally {clearTimeout(idle);clearTimeout(totalTimeout);}
}
function checkGlb(buffer){if(buffer.byteLength<20||new DataView(buffer).getUint32(0,true)!==0x46546c67)throw Error('Получен не GLB-файл');return buffer;}
function modelBuffer(listener){
 if(listener){progressListener=listener;listener(downloadProgress);}
 if(!bufferTask)bufferTask=(async()=>{
  let failure;
  for(const url of modelUrls){try{return checkGlb(await fetchGlb(url));}catch(e){failure=e;progress(0);console.warn('FORM47 model source:',e);}}
  throw failure||Error('Не удалось получить модель');
 })().catch(e=>{bufferTask=null;throw e;});
 return bufferTask;
}
// Download only; no WebGL context, rendering or scene creation until the viewer is requested.
export function warmup(){return Promise.allSettled([engine(),modelBuffer()]);}

// FORM 47 • The same WebGL scene drives the configurator and the full-screen viewer.
export function init({flip,onReady}){
let mode='ppf',selected=['front'],top=false,tilt=.215,hover='',lastPick=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const zoneKeys=['front','sides','roof','rear'];
let highlightMaterials=[],roofMesh=null;
let ppfFront=1,ppfWidth=2,ppfHeight=1.45,paintMeshes=[];
const ui={stage:document.getElementById('stagecar'),poster:document.getElementById('car-view'),mount:document.getElementById('webgl-mount'),status:document.getElementById('model-status'),msg:document.getElementById('model-message'),progress:document.getElementById('model-progress'),retry:document.getElementById('model-retry'),paintName:document.getElementById('paint-name')};
const colors={blue:['#2d4560','Синий металлик'],silver:['#737b82','Графит'],black:['#16181d','Чёрный графит'],red:['#98283a','Красный кармин'],green:['#176344','Зелёный металлик'],white:['#e4e6df','Белый перламутр']};
const finishes={gloss:{roughness:.29,metalness:.63,clearcoat:.62,clearcoatRoughness:.21,env:.82},matte:{roughness:.78,metalness:.20,clearcoat:.02,clearcoatRoughness:.70,env:.36},ceramic:{roughness:.17,metalness:.58,clearcoat:.94,clearcoatRoughness:.12,env:.98}};

let T,renderer,scene,camera,loader,draco,turntable,vehicle,paintMaterials=[],activePaint='silver',activeFinish='gloss',ready=false,loading=false,angle=-Math.PI*.28,desiredAngle=angle,drag=null,visible=true,last=0,raf=0,initialized=false,resizeObserver,intersectionObserver;
const swatches=[...document.querySelectorAll('[data-paint]')],finishBtns=[...document.querySelectorAll('[data-finish]')],viewBtns=[...document.querySelectorAll('[data-view]')];

function status(label,kind='loading',percent=0){
 ui.status.hidden=false;ui.status.dataset.mode=kind;ui.msg.textContent=label;
 ui.progress.style.width=Math.max(0,Math.min(100,percent))+'%';ui.retry.hidden=kind!=='error';
}
function setControls(){for(const b of [...swatches,...finishBtns])b.disabled=!ready||paintMaterials.length===0;for(const b of viewBtns)b.disabled=!ready;}

function paintUpdate(){
 const p=finishes[mode==='ceramic'?'ceramic':mode==='ppf'?'gloss':activeFinish];
 for(const m of paintMaterials){
   m.color.set(colors[activePaint][0]);m.roughness=p.roughness;m.metalness=p.metalness;
   m.clearcoat=p.clearcoat;m.clearcoatRoughness=p.clearcoatRoughness;m.envMapIntensity=p.env;
 }
 ui.paintName.textContent=colors[activePaint][1];
 swatches.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.paint===activePaint)));
 finishBtns.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.finish===activeFinish)));
 kick();
}
function disposeModel(obj){if(!obj)return;const geometries=new Set(),materials=new Set(),textures=new Set();obj.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m)continue;materials.add(m);for(const v of Object.values(m)){if(v&&v.isTexture)textures.add(v)}}}});geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());textures.forEach(x=>x.dispose());}

let aspect=1;
function layout(){
 if(!renderer)return;
 const {width:w,height:h}=ui.stage.getBoundingClientRect();
 if(!w||!h)return;
 aspect=w/h;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,w<650?1.7:1.75));
 renderer.setSize(w,h,false);kick();
}
function kick(){if(!raf&&visible&&ready&&!document.hidden)raf=requestAnimationFrame(draw)}
function draw(t){
 raf=0;if(!visible||!ready||document.hidden)return;
 const dt=last?Math.min((t-last)/1000,.06):.022;last=t;
 const ease=reduce.matches?1:1-Math.exp(-dt*13);
 angle+=(desiredAngle-angle)*ease;
 const end=top?Math.PI/2-.0001:.215;
 tilt+=(end-tilt)*ease;
 const moving=Math.abs(angle-desiredAngle)+Math.abs(end-tilt)>.0005;
 if(!moving){tilt=end;angle=desiredAngle}
 turntable.rotation.y=angle;
 const k=Math.sin(tilt),side=Math.abs(Math.sin(angle)),height=2.34+Math.max(0,k-.21)*Math.max(.4,4.4-4.1*side);
 const width=Math.max(4.96,5.48*side,height*aspect);
 scene.getObjectByName("FORM47 podium").visible=tilt<.35;
 camera.left=-width/2;camera.right=width/2;camera.top=width/2/aspect;camera.bottom=-camera.top;
 camera.position.set(0,.71+10.8*k,10.8*Math.cos(tilt));
 camera.lookAt(0,.71,0);camera.updateProjectionMatrix();
 const flags=zoneKeys.map(id=>+(mode==='ppf'&&selected.includes(id)));
 const highlight=zoneKeys.map(id=>+(mode==='ppf'&&hover===id));
 for(const m of highlightMaterials){
   const u=m.userData.coat;if(!u)continue;
   u.selection.value.fromArray(flags);u.hot.value.fromArray(highlight);u.spin.value.set(Math.cos(angle),Math.sin(angle));
 }
 renderer.render(scene,camera);
 if(moving)kick();else last=0;
}
function makeShadow(){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');const g=ctx.createRadialGradient(128,128,10,128,128,124);g.addColorStop(0,'rgba(0,0,0,.70)');g.addColorStop(.5,'rgba(0,0,0,.38)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,256,256);const tex=new T.CanvasTexture(c);const plane=new T.Mesh(new T.PlaneGeometry(6.1,3.1),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.85}));plane.rotation.x=-Math.PI/2;plane.position.y=.095;return plane;}
function createStudio(RoomEnvironment){
 renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});renderer.setClearColor(0x000000,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.domElement.setAttribute('aria-hidden','true');ui.mount.replaceChildren(renderer.domElement);
 scene=new T.Scene();scene.background=null;camera=new T.OrthographicCamera(-4,4,2,-2,.1,80);camera.position.set(0,2.65,10.8);camera.lookAt(0,.73,0);
 const pmrem=new T.PMREMGenerator(renderer);const room=new RoomEnvironment();
 // Softboxes in the environment are reflected in the real paint, not painted over the image.
 for(const [x,y,z,w,h,power] of [[-4.5,4,1,4.2,6,.83],[4,3,-1,3.0,5,.40],[-1.2,6,0,5,2.5,.95],[1.5,2,5,5,2,.28]]){const softbox=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(power,power,power),side:T.DoubleSide}));softbox.position.set(x,y,z);softbox.lookAt(0,.7,0);room.add(softbox);}
 const env=pmrem.fromScene(room,.035);scene.environment=env.texture;scene.environmentIntensity=.71;room.dispose();pmrem.dispose();
 scene.add(new T.HemisphereLight(0xe7e6e2,0x202124,.56));const key=new T.DirectionalLight(0xf2eee6,.76);key.position.set(-3.8,7.2,5.5);key.castShadow=true;key.shadow.mapSize.set(innerWidth<650?1024:2048,innerWidth<650?1024:2048);Object.assign(key.shadow.camera,{left:-4.3,right:4.3,top:4.3,bottom:-4.3,near:.5,far:22});key.shadow.normalBias=.018;key.shadow.bias=-.00015;key.shadow.radius=3;scene.add(key);
 const rim=new T.DirectionalLight(0xc8d1d9,1.08);rim.position.set(3.9,3,-5);scene.add(rim);const fill=new T.DirectionalLight(0xf0eee8,.18);fill.position.set(5,2,4);scene.add(fill);
 const podium=new T.Group();podium.name='FORM47 podium';scene.add(podium);const bottom=new T.Mesh(new T.CylinderGeometry(2.72,2.76,.16,128),new T.MeshStandardMaterial({color:0x1b1d1f,metalness:.18,roughness:.75}));bottom.position.y=-.065;bottom.receiveShadow=true;podium.add(bottom);
 const top=new T.Mesh(new T.CylinderGeometry(2.66,2.70,.085,128),new T.MeshStandardMaterial({color:0x202327,metalness:.12,roughness:.80}));top.position.y=.04;top.receiveShadow=true;podium.add(top);
 const ring=new T.Mesh(new T.TorusGeometry(2.71,.012,8,160),new T.MeshStandardMaterial({color:0x373a3d,emissive:0x000000,emissiveIntensity:0,metalness:.28,roughness:.65}));ring.rotation.x=Math.PI/2;ring.position.y=.012;podium.add(ring);

 turntable=new T.Group();scene.add(turntable);const groundShadow=makeShadow();groundShadow.name='FORM47 contact shadow';turntable.add(groundShadow);turntable.rotation.y=angle;

 resizeObserver=new ResizeObserver(layout);resizeObserver.observe(ui.stage);layout();
 intersectionObserver=new IntersectionObserver(entries=>{visible=!!entries[0]?.isIntersecting;last=0;kick()});intersectionObserver.observe(ui.stage);
 document.addEventListener('visibilitychange',kick);window.addEventListener('pageshow',kick);
}
function ppfZone(v){
 const z=v.z*ppfFront;
 if(z>.85)return 'front';
 if(z<-.98)return 'rear';
 if(v.y>.084+ppfHeight*.77&&Math.abs(v.x)<ppfWidth*.37)return 'roof';
 return 'sides';
}

// Transform fragments back into the car's frame, so all zones follow the body as it rotates.
function bindCoat(){
 const targets=new Set(paintMaterials);paintMeshes=[];highlightMaterials=[...targets];
 // On this M5 the carbon roof shares no paint shader. Find its actual surface before applying the film mask.
 turntable.updateMatrixWorld(true);
 const probe=new T.Raycaster(new T.Vector3(.08,4,0),new T.Vector3(0,-1,0));
 const hit=probe.intersectObject(vehicle,true)[0];
 if(hit&&hit.point.y>.084+ppfHeight*.77){
  const mesh=hit.object, index=hit.face.materialIndex;
  const original=Array.isArray(mesh.material)?mesh.material[index]:mesh.material;
  if(!targets.has(original)){
   const roof=original.clone();roofMesh=mesh;
   if(Array.isArray(mesh.material))mesh.material=mesh.material.map((m,i)=>i===index?roof:m);
   else mesh.material=roof;
   highlightMaterials.push(roof);paintMeshes.push(mesh)
  }
 }
 vehicle.traverse(o=>{if(o.isMesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>targets.has(m)))paintMeshes.push(o)});
 for(const m of highlightMaterials){
  const u={roofOnly:{value:targets.has(m)?0:1},selection:{value:new T.Vector4()},hot:{value:new T.Vector4()},spin:{value:new T.Vector2()},dimensions:{value:new T.Vector3(ppfFront,ppfWidth,ppfHeight)}};
  m.userData.coat=u;
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u);
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 carPos; uniform vec2 spin;').replace('#include <project_vertex>',`#include <project_vertex>
   vec3 worldP=(modelMatrix*vec4(transformed,1.)).xyz;
   carPos=vec3(spin.x*worldP.x-spin.y*worldP.z,worldP.y,spin.y*worldP.x+spin.x*worldP.z);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 carPos;
   uniform vec4 selection,hot; uniform float roofOnly;
   uniform vec3 dimensions;
   vec4 region(vec3 p){
    float z=p.z*dimensions.x;
    if(z>.85)return vec4(1.,0.,0.,0.);
    if(z<-.98)return vec4(0.,0.,0.,1.);
    if(p.y>.084+dimensions.z*.77&&abs(p.x)<dimensions.y*.37)return vec4(0.,0.,1.,0.);
    return vec4(0.,1.,0.,0.);
   }`).replace('#include <opaque_fragment>',`
   vec4 mask47=region(carPos);
   if(roofOnly>.5)mask47=(carPos.y>.084+dimensions.z*.77&&abs(carPos.x)<dimensions.y*.39)?vec4(0.,0.,1.,0.):vec4(0.);
   float amount=dot(selection,mask47);
   float hint47=dot(hot,mask47);
   vec3 amber=vec3(1.,.112,.021);
   outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.7,.35,.095)+amber*.21,amount*.88);
   outgoingLight+=amber*hint47*.2;
   #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=> 'form47-panel-10';m.needsUpdate=true;
 }
}
const labelOf={front:'Передняя часть',sides:'Боковые части',rear:'Задняя часть',roof:'Крыша'};
function hint(){
 if(mode!=='ppf')return;
 document.getElementById('turnnote').textContent=hover?labelOf[hover]+' · '+(selected.includes(hover)?'убрать из расчёта':'добавить к расчёту'):'Поверните автомобиль и выберите детали кузова';
}
function pick(e){
 if(!ready||mode!=='ppf')return '';
 const b=ui.stage.getBoundingClientRect(),ray=new T.Raycaster();
 ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1),camera);
 const hit=ray.intersectObjects(paintMeshes,false)[0];
 if(!hit)return '';
 const pos=turntable.worldToLocal(hit.point);
 if(hit.object===roofMesh)return pos.y>.084+ppfHeight*.77&&Math.abs(pos.x)<ppfWidth*.39?'roof':'';
 return ppfZone(pos);
}
function attach(gltf){
 if(vehicle){turntable.remove(vehicle);disposeModel(vehicle);}
 paintMaterials=[];const fit=new T.Group(),orientation=new T.Group();fit.add(orientation);orientation.add(gltf.scene);orientation.updateMatrixWorld(true);let bb=new T.Box3().setFromObject(orientation);let sz=bb.getSize(new T.Vector3());if(!Number.isFinite(sz.length())||Math.max(sz.x,sz.y,sz.z)<.00001)throw Error('Пустая геометрия GLB');if(sz.y>Math.max(sz.x,sz.z)){orientation.rotation.x=-Math.PI/2;orientation.updateMatrixWorld(true);bb.setFromObject(orientation);sz=bb.getSize(new T.Vector3());}if(sz.x>sz.z*1.15){orientation.rotation.y=Math.PI/2;orientation.updateMatrixWorld(true);bb.setFromObject(orientation);sz=bb.getSize(new T.Vector3());}
 // Identify the front when the source has named headlamp meshes; preserve the default otherwise.
 const frontSamples=[];orientation.traverse(o=>{if(!o.isMesh)return;const ms=Array.isArray(o.material)?o.material:[o.material];const names=[o.name,...ms.map(m=>m?.name||'')].join(' ');if(/LightEmissiveA_Material|head[ _.-]?(light|lamp)|front[ _.-]?(light|lamp)/i.test(names)){const box=new T.Box3().setFromObject(o);if(!box.isEmpty())frontSamples.push(box.getCenter(new T.Vector3()).z);}});ppfFront=frontSamples.length&&frontSamples.reduce((a,b)=>a+b,0)/frontSamples.length<bb.getCenter(new T.Vector3()).z?-1:1;if(ppfFront<0){angle+=Math.PI;desiredAngle=angle;}
 const factor=4.98/Math.max(sz.x,sz.z);ppfWidth=sz.x*factor;ppfHeight=sz.y*factor;const center=bb.getCenter(new T.Vector3());fit.scale.setScalar(factor);fit.position.set(-center.x*factor,.084-bb.min.y*factor,-center.z*factor);
 const mapped=new Map();let count=0;gltf.scene.traverse(o=>{if(!o.isMesh)return;count++;o.castShadow=true;o.receiveShadow=true;const mats=Array.isArray(o.material)?o.material:[o.material];const fresh=mats.map(m=>{if(!m)return m;if(m.map)m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());const name=(m.name||'').trim();if(/^(?:BMW_M5CompetitionReward_2019LightEmissiveA_Material|material_95|(?:front[ _.-]?)?(?:headlamp|headlight|drl)[ _.-]?(?:led|emissive))$/i.test(name)&&m.emissive){m.emissive.set(0x000000);m.emissiveIntensity=0;m.needsUpdate=true;}const isBody=/^(carpaint|car.?paint|body.?paint|paint|exterior.?paint)$/i.test(name)||(/carpaint/i.test(o.name)&&!/(trim|carbon|badge)/i.test(o.name+' '+name));if(!isBody){if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial){if(typeof m.envMapIntensity==='number')m.envMapIntensity=Math.min(m.envMapIntensity,.42);if(!/(glass|window|head.?light|tail.?light|lamp|lens|chrome|mirror)/i.test(name+' '+o.name)&&typeof m.roughness==='number')m.roughness=Math.max(m.roughness,.40);if(m.emissiveIntensity>1)m.emissiveIntensity=1;}return m;}if(!mapped.has(m)){let n;if(m.isMeshPhysicalMaterial)n=m.clone();else n=new T.MeshPhysicalMaterial({color:m.color,normalMap:m.normalMap,normalScale:m.normalScale,aoMap:m.aoMap,aoMapIntensity:m.aoMapIntensity});n.name='FORM47 body paint';n.map=null;n.metalnessMap=null;n.roughnessMap=null;n.transparent=false;n.opacity=1;mapped.set(m,n);paintMaterials.push(n);}return mapped.get(m)});o.material=Array.isArray(o.material)?fresh:fresh[0];if(fresh.every(m=>m?.transparent)){o.castShadow=false;}});
 if(count===0)throw Error('В файле нет мешей');vehicle=fit;turntable.add(fit);
 bindCoat();ready=true;loading=false;ui.stage.classList.add('model-ready');ui.status.hidden=true;setControls();layout();paintUpdate();onReady()
}
async function setup(){
 if(initialized)return;
 const {modules,provider}=await engine();
 T=modules[0];
 try{createStudio(modules[3].RoomEnvironment);}catch(e){throw Error('Ошибка WebGL: '+e.message);}
 draco=new modules[2].DRACOLoader();draco.setDecoderPath(provider.decoder);draco.setWorkerLimit(2);loader=new modules[1].GLTFLoader();loader.setDRACOLoader(draco);initialized=true;
}

async function load(){
 if(loading)return;loading=true;ready=false;ui.stage.classList.remove('model-ready');setControls();
 try{
  status('Загружаем BMW…','loading',5);
  const [buffer]=await Promise.all([modelBuffer(value=>{if(loading)status('Загружаем BMW…','loading',Math.max(5,value));}),setup()]);
  progressListener=null;
  status('Готовим 3D-модель…','loading',95);
  attach(await deadline(loader.parseAsync(buffer,''),32000,'Ошибка чтения 3D-модели'));
  bufferTask=null;downloadProgress=0;
 }catch(e){
  progressListener=null;console.warn('FORM47 3D:',e);ready=false;loading=false;setControls();
  status('Модель недоступна. Можно рассчитать стоимость без 3D.','error');
 }
}
ui.retry.onclick=load;
swatches.forEach(b=>b.onclick=()=>{if(!ready)return;activePaint=b.dataset.paint;paintUpdate()});finishBtns.forEach(b=>b.onclick=()=>{if(!ready)return;activeFinish=b.dataset.finish;paintUpdate()});
function clearView(){viewBtns.forEach(b=>b.setAttribute('aria-pressed','false'))}

viewBtns.forEach(b=>b.onclick=()=>{
 if(!ready)return;
 top=b.dataset.view==='top';
 const target=(top?-.5:Number(b.dataset.view))*Math.PI+(ppfFront<0?Math.PI:0);
 desiredAngle=angle+Math.atan2(Math.sin(target-angle),Math.cos(target-angle));
 viewBtns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));hover='';kick();
});
ui.stage.addEventListener('pointerdown',e=>{
 if(!ready||e.button!==0||!e.isPrimary||e.target.closest('button'))return;
 drag={x:e.clientX,y:e.clientY,angle:desiredAngle,move:false};
 ui.stage.setPointerCapture(e.pointerId);
});
ui.stage.addEventListener('pointermove',e=>{
 if(drag){
  if(Math.abs(e.clientX-drag.x)>5||drag.move){
   drag.move=true;clearView();hover='';ui.stage.classList.add('dragging');
   desiredAngle=drag.angle+(e.clientX-drag.x)*.009;kick();
  }
 }else if(e.pointerType!=='touch'&&performance.now()-lastPick>65){
  lastPick=performance.now();const k=pick(e);
  if(k!==hover){hover=k;hint();ui.stage.style.cursor=k?'pointer':'';kick()}
 }
});
ui.stage.addEventListener('pointerleave',()=>{hover='';ui.stage.style.cursor='';kick()});
for(const evt of ['pointerup','pointercancel','lostpointercapture'])ui.stage.addEventListener(evt,e=>{
 if(!drag)return;
 if(evt==='pointerup'&&!drag.move&&Math.abs(e.clientY-drag.y)<6){const k=pick(e);if(k)flip(k)}
 drag=null;ui.stage.classList.remove('dragging');hover='';hint();ui.stage.style.cursor='';kick();
});
ui.stage.addEventListener('keydown',e=>{
 if(!ready||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();clearView();desiredAngle+=(e.key==='ArrowRight'?.2:-.2);kick()
});
setControls();load();
return {mode(next,zones){mode=next;selected=zones;hover='';if(ready){paintUpdate();layout()}}};
}
