import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const stage=document.querySelector('#project-folders');
const defaults={depth:.06,bevel:.20,transmission:.17,roughness:.62,dispersion:0,frost:.20,
 color:'#ffffff',tint:'#f0f6f8',opacity:1,
 exposure:1.12,envIntensity:1.3,keyLight:1.7,shadowOpacity:.68,
 openAngle:1.1,
 folders:[
  {id:'project-snappick',x:-.46,y:-.65,z:.68,rz:-.035},
  {id:'project-photocard',x:.77,y:.27,z:0,rz:-.09},
  {id:'project-moviefund',x:-.67,y:.78,z:-.68,rz:.105},
 ]};
const saved=window.RESIN_FOLDER_CONFIG||{};
const {folders:savedFolders,...savedValues}=saved;
const config={...defaults,...savedValues};
delete config.folders;
const homes=(savedFolders||defaults.folders).map(home=>({...home}));
if(stage){
 let initialized=false;
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.isIntersecting)&&!initialized){
   initialized=true;observer.disconnect();
   try{ start(); }catch(error){ console.warn('Folder preview unavailable:',error); }
  }
 },{rootMargin:'250px'});
 observer.observe(stage);
}

function start(){
const scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=config.exposure;
const camera=new THREE.PerspectiveCamera(34,1,.1,100);
camera.position.set(0,-.35,10.5);
const canvas=renderer.domElement;
stage.append(canvas);
// Neutral studio panorama: broad softbox reflections, with restrained contrast.
function studioEnvironment() {
  const cv = document.createElement('canvas'); cv.width=2048; cv.height=1024;
  const ctx=cv.getContext('2d');
  const grad=ctx.createLinearGradient(0,0,0,1024);
  grad.addColorStop(0,'#737b83'); grad.addColorStop(.48,'#343e47'); grad.addColorStop(.67,'#777a7e'); grad.addColorStop(1,'#8a8985');
  ctx.fillStyle=grad; ctx.fillRect(0,0,2048,1024);
  const panel=(x,y,w,h,blur,fill)=>{
    ctx.save(); ctx.shadowColor=fill; ctx.shadowBlur=blur; ctx.fillStyle=fill;
    ctx.fillRect(x,y,w,h); ctx.restore();
  };
  panel(225,105,555,210,32,'#ffffff');
  panel(235,100,18,220,2,'#f9fbff');
  panel(1010,170,65,475,15,'#ffffff');
  panel(1490,360,420,80,26,'#e4e6e8');
  panel(1250,75,390,75,20,'#dbe2e5');
  panel(820,310,95,360,35,'#141d26');
  panel(35,360,48,260,2,'#ffffff');
  panel(450,710,900,55,12,'#ffffff');
  const rgba=ctx.getImageData(0,0,cv.width,cv.height).data;
  const pixels=new Float32Array(rgba.length);
  for(let i=0;i<rgba.length;i+=4){
    const white=Math.min(rgba[i],rgba[i+1],rgba[i+2])/255;
    const energy=white>.86?1+Math.pow((white-.86)/.14,2)*12:1;
    for(let k=0;k<3;k++)pixels[i+k]=Math.pow(rgba[i+k]/255,2.2)*energy;
    pixels[i+3]=1;
  }
  const t=new THREE.DataTexture(pixels,cv.width,cv.height,THREE.RGBAFormat,THREE.FloatType);
  t.mapping=THREE.EquirectangularReflectionMapping;
  t.colorSpace=THREE.LinearSRGBColorSpace; t.needsUpdate=true;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const env=pmrem.fromEquirectangular(t);
  scene.environment=env.texture;
  t.dispose(); pmrem.dispose();
}
studioEnvironment();
const keyLight=new THREE.DirectionalLight(0xffffff,config.keyLight); keyLight.position.set(-4,5,7); scene.add(keyLight);

// Continuous rounded folder outline, no separate edge stroke.
function outline() {
 const s=new THREE.Shape();
 s.moveTo(-2.63,-1.55); s.lineTo(2.63,-1.55);
 s.quadraticCurveTo(2.79,-1.55,2.79,-1.36);
 s.lineTo(2.79,1.02); s.quadraticCurveTo(2.79,1.2,2.59,1.2);
 s.lineTo(-.60,1.2); s.quadraticCurveTo(-.77,1.2,-.92,1.36);
 s.lineTo(-1.21,1.65); s.quadraticCurveTo(-1.35,1.80,-1.57,1.80);
 s.lineTo(-2.58,1.80); s.quadraticCurveTo(-2.79,1.80,-2.79,1.57);
 s.lineTo(-2.79,-1.36); s.quadraticCurveTo(-2.79,-1.55,-2.63,-1.55);
 s.closePath();
 return s;
}
function roundedRect(left,bottom,right,top,radius){
 const s=new THREE.Shape();
 s.moveTo(left+radius,bottom); s.lineTo(right-radius,bottom);
 s.quadraticCurveTo(right,bottom,right,bottom+radius);
 s.lineTo(right,top-radius); s.quadraticCurveTo(right,top,right-radius,top);
 s.lineTo(left+radius,top); s.quadraticCurveTo(left,top,left,top-radius);
 s.lineTo(left,bottom+radius); s.quadraticCurveTo(left,bottom,left+radius,bottom);
 s.closePath();
 return s;
}
// The front cover is shorter and has no tab, so the tab of the back panel shows.
const hingeY=-1.55;
function frontOutline(){return roundedRect(-2.79,hingeY,2.79,.95,.18);}
const glass=new THREE.MeshPhysicalMaterial({
 color:new THREE.Color(config.color), metalness:0, roughness:config.roughness,
 transmission:config.transmission, thickness:.30, ior:1.48,
 attenuationColor:new THREE.Color(config.tint), attenuationDistance:12,
 dispersion:config.dispersion, clearcoat:.88, clearcoatRoughness:.055,
 envMapIntensity:config.envIntensity, side:THREE.FrontSide
});
// Independently adjustable optical art direction, using the same continuous
// surface. The accent is a localized simulated spectral reflection, not a rim mesh.
const opticalUniforms = {
 uResinSpectrum: {value:config.dispersion},
 uResinFrost: {value:config.frost},
 uResinColor: {value:new THREE.Color(config.color)},
};
glass.onBeforeCompile = (shader) => {
 Object.assign(shader.uniforms,opticalUniforms);
 shader.vertexShader = shader.vertexShader.replace('#include <common>',`
  #include <common>
  varying vec3 vResinLocalNormal;
  varying vec3 vResinLocalPosition;
 `).replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vResinLocalNormal=normal;
  vResinLocalPosition=position;
 `);
 shader.fragmentShader = shader.fragmentShader.replace('#include <common>',`
  #include <common>
  uniform float uResinSpectrum;
  uniform float uResinFrost;
  uniform vec3 uResinColor;
  varying vec3 vResinLocalNormal;
  varying vec3 vResinLocalPosition;
 `).replace('#include <opaque_fragment>',`
  vec3 resinN=normalize(vResinLocalNormal);
  float face=abs(resinN.z);
  // Back-scatter approximation: a soft, pale veil through the flat center.
  // It is controllable even when the main surface is rough or nearly opaque.
  float frostMask=smoothstep(0.38,0.98,face);
  float rearScatter=clamp(uResinFrost/0.75,0.0,1.0);
  vec3 milk=vec3(1.20,1.25,1.31)*uResinColor;
  milk*=0.94+0.06*smoothstep(-1.8,1.8,vResinLocalPosition.y);
  outgoingLight=mix(outgoingLight,milk,0.82*rearScatter*frostMask);
  // A narrow zone on the actual curved surface, not an outline.
  // Opposed softbox lobes keep the spectrum localized instead of coloring a whole rim.
  float curvature=smoothstep(0.04,0.30,face)*(1.0-smoothstep(0.82,0.98,face));
  vec2 radial=normalize(resinN.xy+vec2(0.00001));
  float upper=pow(max(dot(radial,normalize(vec2(-0.70,0.85))),0.0),5.5);
  float lower=pow(max(dot(radial,normalize(vec2(0.65,-0.94))),0.0),7.0);
  float corner=0.14+0.86*smoothstep(1.5,2.75,abs(vResinLocalPosition.x));
  float glint=curvature*corner*max(upper,lower*0.78);
  float phase=face*2.0+vResinLocalPosition.x*0.19+vResinLocalPosition.y*0.17;
  vec3 spectral=0.5+0.5*cos(6.2831853*(phase+vec3(0.0,0.667,0.333)));
  vec3 highlight=mix(vec3(0.76),spectral,0.82);
  float strength=pow(clamp(uResinSpectrum,0.0,1.0),0.8)*glint;
  outgoingLight=mix(outgoingLight,highlight,0.94*strength);
  #include <opaque_fragment>
 `);
};
glass.customProgramCacheKey = () => 'resin-optics-v3';
function applyMaterial() {
 glass.transparent = config.opacity < 1;
 glass.opacity = config.opacity;
 glass.color.set(config.color);
 glass.attenuationColor.set(config.tint);
 opticalUniforms.uResinColor.value.set(config.color);
 opticalUniforms.uResinSpectrum.value = config.dispersion;
 opticalUniforms.uResinFrost.value = config.frost;
 glass.transmission = config.transmission;
 glass.roughness = config.roughness;
 // Physical dispersion remains active; the shader accent makes it legible
 // under intentionally neutral studio lighting.
 glass.dispersion = config.dispersion * .25;
 glass.clearcoat = 1 - .65 * config.roughness;
 glass.clearcoatRoughness = Math.min(.65, config.roughness * .65 + .025);
 glass.thickness = config.depth + config.bevel * 1.66;
 glass.envMapIntensity = config.envIntensity;
 glass.needsUpdate = true;
}
function buildGeometry(shape=outline()){
 const g0=new THREE.ExtrudeGeometry(shape,{depth:config.depth,bevelEnabled:true,
 bevelThickness:config.bevel*.83,bevelSize:config.bevel,bevelSegments:9,curveSegments:24,steps:1});
 const positions=g0.attributes.position.array;
 const getGroup=(section)=>{
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions.slice(section.start*3,(section.start+section.count)*3),3));
  const welded=mergeVertices(geo,0.00001);geo.dispose();
  welded.computeVertexNormals(); const nonIndexed=welded.toNonIndexed();welded.dispose();
  return nonIndexed;
 };
 // Flat front/back faces must not inherit the bevel normals.
 // Otherwise the large cap triangles produce visible diagonal shading.
 const capSection=g0.groups[0],half=capSection.count/2;
 const back=getGroup({start:capSection.start,count:half});
 const front=getGroup({start:capSection.start+half,count:half});
 const side=getGroup(g0.groups[1]);
 const g=mergeGeometries([front,side,back],false);
 front.dispose();side.dispose();back.dispose();g0.dispose();
 g.translate(0,0,-config.depth/2);
 return g;
}
function buildFront(){
 const g=buildGeometry(frontOutline());
 g.translate(0,-hingeY,0);
 return g;
}
let geometry=buildGeometry();
let frontGeometry=buildFront();
applyMaterial();
function panelThickness(){return config.depth+config.bevel*1.66;}
function layoutParts(item){
 const thick=panelThickness();
 item.hinge.position.set(0,hingeY,thick+.03);
}
const items=homes.map((home,index)=>{
 const mesh=new THREE.Group();
 const back=new THREE.Mesh(geometry,glass);
 const hinge=new THREE.Group();
 const front=new THREE.Mesh(frontGeometry,glass);
 hinge.add(front);mesh.add(back,hinge);
 const order=(3-index)*2;
 back.renderOrder=order;front.renderOrder=order+1;
 mesh.position.set(home.x,home.y,home.z);
 mesh.rotation.set(.03,-.035,home.rz);
 scene.add(mesh);
 const item={mesh,back,front,hinge,home,open:0,target:{...home,rx:.03,ry:-.035,open:0},shadow:null};
 layoutParts(item);
 return item;
});

// Small soft contact shadows on the underlying surface, without colored outlines.
const scv=document.createElement('canvas');scv.width=1024;scv.height=768;
const ctx=scv.getContext('2d');
const path=()=>{
 const points=outline().getPoints(40);
 ctx.beginPath();points.forEach((p,i)=>{const x=512+p.x*121,y=385-p.y*121;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();
};
ctx.save();ctx.translate(12,13);ctx.filter='blur(20px)';ctx.fillStyle='rgba(55,55,57,.22)';path();ctx.fill();ctx.restore();
ctx.save();ctx.translate(5,7);ctx.filter='blur(7px)';ctx.fillStyle='rgba(58,58,58,.10)';path();ctx.fill();ctx.restore();
const shadowTex=new THREE.CanvasTexture(scv);shadowTex.colorSpace=THREE.SRGBColorSpace;
for(const item of items){
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1024/121,768/121),
  new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,toneMapped:false,opacity:config.shadowOpacity}));
 shadow.position.set(item.home.x+.10,item.home.y-.10,item.home.z-.33);
 shadow.rotation.z=item.home.rz;
 scene.add(shadow);item.shadow=shadow;
}
// Theme background uses exactly the page paper color.
const base=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshBasicMaterial({toneMapped:false}));
base.position.z=-1.60;scene.add(base);
function syncTheme(){
 const c=getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()||'#ffffff';
 scene.background=new THREE.Color(c);base.material.color.set(c);invalidate();
}
const themeObserver=new MutationObserver(syncTheme);
themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
const media=matchMedia('(prefers-color-scheme: dark)');media.addEventListener('change',syncTheme);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let pointer=null;let selected=null;let dirty=true;let frameId=0;let visible=true;
let opened=null;let openTimer=0;
const raycaster=new THREE.Raycaster(), coords=new THREE.Vector2();
function projectAt(e){
 const rect=canvas.getBoundingClientRect();
 coords.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
 raycaster.setFromCamera(coords,camera);
 const hit=raycaster.intersectObjects(items.map(i=>i.mesh),true)[0];
 if(!hit)return null;
 return items.find(item=>{
  for(let node=hit.object;node;node=node.parent)if(node===item.mesh)return true;
  return false;
 })||null;
}
function syncOpen(){
 for(const item of items){
  item.target.open=item===opened?1:0;
 }
 invalidate();
}
function openFolder(item){
 clearTimeout(openTimer);
 opened=item;syncOpen();
 const detail={id:item.home.id};
 const handled=!window.dispatchEvent(new CustomEvent('resinfolders:open',{detail,cancelable:true}));
 if(!handled)openTimer=setTimeout(closeFolder,1400);
}
function closeFolder(){
 clearTimeout(openTimer);
 opened=null;syncOpen();
}
const clamp=THREE.MathUtils.clamp;
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||pointer)return;
 selected=projectAt(e);if(!selected)return;
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,drag:false};
 stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
 if(!pointer){stage.style.cursor=projectAt(e)?'pointer':'default';return;}
 if(e.pointerId!==pointer.id)return;
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
 if(Math.hypot(dx,dy)>5)pointer.drag=true;
 if(!pointer.drag)return;
 stage.classList.add('is-dragging');
 const scale=7.8/Math.max(stage.clientWidth,1);
 selected.target.x=selected.home.x+clamp(dx*scale*.58,-.72,.72);
 selected.target.y=selected.home.y+clamp(-dy*scale*.58,-.65,.65);
 selected.target.z=Math.min(selected.home.z+.17,1);
 selected.target.rx=.03+clamp(dy*.0005,-.055,.055);
 selected.target.ry=-.035+clamp(dx*.0005,-.055,.055);
 selected.target.rz=selected.home.rz+clamp(dx*.0001,-.035,.035);
 invalidate();
});
function end(e){
 if(!pointer||e.pointerId!==pointer.id)return;
 const open=e.type==='pointerup'&&!pointer.drag;
 Object.assign(selected.target,selected.home,{rx:.03,ry:-.035});
 const item=selected;
 pointer=null;selected=null;stage.classList.remove('is-dragging');invalidate();
 if(open)openFolder(item);
}
stage.addEventListener('pointerup',end);
stage.addEventListener('pointercancel',end);
stage.addEventListener('lostpointercapture',end);
function resize(){
 const w=stage.clientWidth,h=stage.clientHeight;
 if(!w||!h)return;
 camera.aspect=w/h;
 const fitWidth=9.8,fitHeight=6.6;
 camera.position.z=Math.max(fitHeight,fitWidth/camera.aspect)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
 camera.lookAt(0,0,0);camera.updateProjectionMatrix();
 renderer.setSize(w,h);invalidate();
}
function invalidate(){dirty=true;if(visible&&!frameId)frameId=requestAnimationFrame(render);}
function render(){
 frameId=0;if(!visible)return;
 let moving=false;
 for(const item of items){
  const {mesh,target,shadow}=item;const ease=reduce.matches?1:(pointer?.drag ? .20 : .14);
  for(const key of ['x','y','z']){
   if(Math.abs(mesh.position[key]-target[key])>.0005){moving=true;mesh.position[key]=THREE.MathUtils.lerp(mesh.position[key],target[key],ease);}
   else mesh.position[key]=target[key];
  }
  for(const [axis,key] of [['x','rx'],['y','ry'],['z','rz']]){
   if(Math.abs(mesh.rotation[axis]-target[key])>.0005){moving=true;mesh.rotation[axis]=THREE.MathUtils.lerp(mesh.rotation[axis],target[key],ease);}
   else mesh.rotation[axis]=target[key];
  }
  if(Math.abs(item.open-target.open)>.001){moving=true;item.open=THREE.MathUtils.lerp(item.open,target.open,reduce.matches?1:.16);}
  else item.open=target.open;
  item.hinge.rotation.x=item.open*config.openAngle;
  shadow.position.set(mesh.position.x+.10,mesh.position.y-.10,mesh.position.z-.33);
  shadow.rotation.z=mesh.rotation.z;
 }
 if(dirty||moving){renderer.render(scene,camera);dirty=false;}
 if(moving)frameId=requestAnimationFrame(render);
}
new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)invalidate();else if(frameId){cancelAnimationFrame(frameId);frameId=0;}},{rootMargin:'150px'}).observe(stage);
new ResizeObserver(resize).observe(stage);
syncTheme();resize();renderer.render(scene,camera);stage.classList.add('is-ready');
canvas.addEventListener('webglcontextlost',()=>{stage.classList.remove('is-ready');canvas.style.display='none';});

// Live tuning hook used by admin.html.
window.resinFolders={
 open(id){const item=items.find(entry=>entry.home.id===id);if(item)openFolder(item);},
 close:closeFolder,
 get config(){return {...config,folders:items.map(item=>({...item.home}))};},
 set(partial){
  const {folders,...values}=partial;
  const reshape=('depth' in values&&values.depth!==config.depth)||('bevel' in values&&values.bevel!==config.bevel);
  Object.assign(config,values);
  if(reshape){
   const next=buildGeometry();
   const nextFront=buildFront();
   items.forEach(item=>{item.back.geometry=next;item.front.geometry=nextFront;});
   geometry.dispose();geometry=next;
   frontGeometry.dispose();frontGeometry=nextFront;
  }
  (folders||[]).forEach((folder,index)=>{
   const item=items[index];if(!item)return;
   Object.assign(item.home,folder);
   Object.assign(item.target,item.home,{rx:.03,ry:-.035});
  });
  items.forEach(layoutParts);
  renderer.toneMappingExposure=config.exposure;
  keyLight.intensity=config.keyLight;
  items.forEach(item=>{item.shadow.material.opacity=config.shadowOpacity;});
  applyMaterial();invalidate();
 },
};
window.dispatchEvent(new Event('resinfolders:ready'));
}
