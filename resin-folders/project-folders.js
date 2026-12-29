import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const stage=document.querySelector('#project-folders');
// Solid plastic folders: a back panel with a tab, a sheet of paper, and a shorter front panel.
const defaults={
 backColor:'#5ea9da',frontColor:'#76bae6',paperColor:'#f3f4f5',
 // Thin plastic sheets with slightly round edges, not chunky blocks.
 depth:.04,bevel:.025,
 // The inside of the folder is in shade: the back panel darkens toward the front panel's top edge.
 backShade:.3,
 frontDrop:.42,frontOpen:.04,paperPeek:-.15,hoverLift:.5,
 roughness:.55,envIntensity:.6,exposure:1,keyLight:1.6,
 // Folders cast real shadows on each other; shadowStrength is how dark they fall.
 shadowStrength:.7,
 // The camera looks down on the crate from above (cameraY), and the key light comes in lower than the camera from the front.
 // Only then does each folder's shadow land on the strip of the one behind that the camera can actually see.
 lightHeight:1,lightFront:9,
 // Leaning forward, tops toward the viewer, so each folder shades the one in front of it.
 tiltX:.28,tiltY:0,cameraY:6,
 // Filed front to back like records in a crate: each one further back sits a little higher.
 folders:[
  {id:'project-snappick',x:0,y:-.7,z:.6,rz:0},
  {id:'project-photocard',x:0,y:0,z:0,rz:0},
  {id:'project-moviefund',x:0,y:.7,z:-.6,rz:0},
 ]};
const saved=window.RESIN_FOLDER_CONFIG||{};
const {folders:savedFolders,...savedValues}=saved;
// Keys the code no longer uses are dropped, so old config files and admin drafts do not carry them along.
const config={...defaults,...Object.fromEntries(Object.entries(savedValues).filter(([key])=>key in defaults))};
delete config.folders;
const homes=(savedFolders||defaults.folders).map(home=>({...home}));
if(stage){
 let initialized=false;
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.isIntersecting)&&!initialized){
   initialized=true;observer.disconnect();
   try{ start(); }catch(error){ stage.classList.add('is-failed'); console.warn('Folder preview unavailable:',error); }
  }
 },{rootMargin:'250px'});
 observer.observe(stage);
}

function start(){
const scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
renderer.outputColorSpace=THREE.SRGBColorSpace;
// Neutral tone mapping keeps the chosen colors close to what the color pickers show.
renderer.toneMapping=THREE.NeutralToneMapping;
renderer.toneMappingExposure=config.exposure;
renderer.shadowMap.enabled=true;
// PCF honors shadow.radius, which softens the shadow edges.
renderer.shadowMap.type=THREE.PCFShadowMap;
const camera=new THREE.PerspectiveCamera(34,1,.1,100);
camera.position.set(0,config.cameraY,10.5);
const canvas=renderer.domElement;
stage.append(canvas);canvas.setAttribute('aria-hidden','true');

// Soft studio light: a bright sky, a lighter floor, and two softboxes that gloss and reflection settings pick up.
function studioEnvironment(){
 const cv=document.createElement('canvas');cv.width=512;cv.height=256;
 const ctx=cv.getContext('2d');
 const grad=ctx.createLinearGradient(0,0,0,256);
 // Pure grays: any tint here shows up on white folders, and the page's blur band (saturate 180%) magnifies it.
 grad.addColorStop(0,'#f6f6f6');grad.addColorStop(.5,'#bdbdbd');grad.addColorStop(1,'#a4a4a4');
 ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
 ctx.filter='blur(6px)';ctx.fillStyle='#ffffff';
 ctx.fillRect(150,40,90,60);ctx.fillRect(300,70,40,90);
 const t=new THREE.CanvasTexture(cv);
 t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;
 const pmrem=new THREE.PMREMGenerator(renderer);
 scene.environment=pmrem.fromEquirectangular(t).texture;
 t.dispose();pmrem.dispose();
}
studioEnvironment();
// Key light from above and a little in front: with the folders leaning forward, each one shades the folder in front of it.
const keyLight=new THREE.DirectionalLight(0xffffff,config.keyLight);keyLight.position.set(-2,config.lightHeight,config.lightFront);
keyLight.castShadow=true;
keyLight.shadow.mapSize.set(2048,2048);
Object.assign(keyLight.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:30});
keyLight.shadow.bias=-.0004;keyLight.shadow.normalBias=.03;keyLight.shadow.radius=6;
keyLight.shadow.intensity=config.shadowStrength;
scene.add(keyLight,keyLight.target);

// Back panel outline, after the reference folder icon: slightly round corners,
// a tab over the left third that slopes down in a soft S-curve into the body's top edge.
const TOP=1.81,BOTTOM=-2.27,HALF=2.79,TAB_TOP=2.2;
const CORNER=.33,BOTTOM_CORNER=.38;
function outline(){
 const r=CORNER,rb=BOTTOM_CORNER,tabEnd=-1.17,slopeEnd=-.52;
 const s=new THREE.Shape();
 s.moveTo(-HALF+rb,BOTTOM); s.lineTo(HALF-rb,BOTTOM);
 s.quadraticCurveTo(HALF,BOTTOM,HALF,BOTTOM+rb);
 s.lineTo(HALF,TOP-r); s.quadraticCurveTo(HALF,TOP,HALF-r,TOP);
 s.lineTo(slopeEnd,TOP);
 s.bezierCurveTo(slopeEnd-.3,TOP,tabEnd+.3,TAB_TOP,tabEnd,TAB_TOP);
 s.lineTo(-HALF+r,TAB_TOP); s.quadraticCurveTo(-HALF,TAB_TOP,-HALF,TAB_TOP-r);
 s.lineTo(-HALF,BOTTOM+rb); s.quadraticCurveTo(-HALF,BOTTOM,-HALF+rb,BOTTOM);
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
function slab(shape,depth,bevel){
 const g0=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,
  bevelThickness:bevel,bevelSize:bevel,bevelSegments:5,curveSegments:24,steps:1});
 const positions=g0.attributes.position.array;
 const getGroup=(section)=>{
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions.slice(section.start*3,(section.start+section.count)*3),3));
  const welded=mergeVertices(geo,0.00001);geo.dispose();
  welded.computeVertexNormals();const nonIndexed=welded.toNonIndexed();welded.dispose();
  return nonIndexed;
 };
 // Flat faces keep their own normals, so the large faces shade evenly.
 const cap=g0.groups[0],half=cap.count/2;
 const back=getGroup({start:cap.start,count:half}),front=getGroup({start:cap.start+half,count:half}),side=getGroup(g0.groups[1]);
 const g=mergeGeometries([front,side,back],false);
 front.dispose();side.dispose();back.dispose();g0.dispose();
 g.translate(0,0,-depth/2);
 return g;
}
// Shapes depend on the settings, so they are rebuilt together.
const shapes={};
function buildShapes(){
 Object.values(shapes).forEach(g=>g.dispose());
 const b=config.bevel;
 shapes.back=slab(outline(),config.depth,b);
 // Front panel: as wide as the back, shorter, hinged at the bottom so it can lean forward.
 const frontTop=TOP-config.frontDrop;
 shapes.front=slab(roundedRect(-HALF,BOTTOM,HALF,frontTop,BOTTOM_CORNER),config.depth,b);
 shapes.front.translate(0,-BOTTOM,0);
 // Paper: thin, a little narrower than the panels, its top sits paperPeek above the front panel.
 shapes.paper=slab(roundedRect(-HALF+.22,BOTTOM+.2,HALF-.22,frontTop+config.paperPeek,.05),.012,0);
}
buildShapes();
function partSpacing(){return config.depth+config.bevel*2;}

// Admin only: tints the part a group of settings changes.
const PINK=new THREE.Color(1,0,.55);
let highlighted=null;
// Shared by every back panel: no shade at the tab, darkest at the front panel's top edge where the inside begins.
const glow={shadeStrength:{value:0},shadeTop:{value:TAB_TOP},shadeBottom:{value:0}};
function updateGlow(){
 glow.shadeStrength.value=config.backShade;
 glow.shadeBottom.value=TOP-config.frontDrop;
}
updateGlow();
let materialCount=0;
function makeMaterial(part){
 const m=new THREE.MeshStandardMaterial({roughness:config.roughness,metalness:0,envMapIntensity:config.envIntensity});
 m.userData.part=part;
 if(part==='back'){
  // Each back material compiles its own program so the shared glow uniforms are always bound to it.
  const key='folder-back-'+(materialCount++);
  m.customProgramCacheKey=()=>key;
  m.onBeforeCompile=(shader)=>{
   Object.assign(shader.uniforms,glow);
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying float vFolderY;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvFolderY=position.y;');
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying float vFolderY;\nuniform float shadeStrength,shadeTop,shadeBottom;')
    .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.0-shadeStrength*smoothstep(shadeTop,shadeBottom,vFolderY);');
  };
 }
 return m;
}
function applyMaterial(item){
 for(const m of item.materials){
  const part=m.userData.part;
  m.color.set(config[part+'Color']);
  // Paper stays matte whatever the plastic does.
  m.roughness=part==='paper'?.9:config.roughness;
  m.envMapIntensity=config.envIntensity;
  m.emissive.copy(highlighted===part?PINK:new THREE.Color(0));
  m.emissiveIntensity=highlighted===part?.8:0;
  // Opaque except while fading in, so overlaps stay solid.
  m.transparent=item.fade<1;m.opacity=item.fade;m.depthWrite=true;
 }
}
function layoutParts(item){
 const gap=partSpacing();
 item.paperGroup.position.z=gap*.55;
 item.hinge.position.set(0,BOTTOM,gap*1.1);
 item.hinge.rotation.x=config.frontOpen;
}

// Intro: each folder slides down into its slot like a record dropped into a crate, slowing to a stop with no bounce.
const INTRO_STAGGER=230,INTRO_SLIDE=520,INTRO_DROP=.45;
const INTRO_FADE=250;
// Height above the resting place, ms after this folder starts: ease-out cubic.
function introHeight(ms){
 if(ms>=INTRO_SLIDE)return 0;
 const u=1-ms/INTRO_SLIDE;return INTRO_DROP*u*u*u;
}
const INTRO_LENGTH=INTRO_SLIDE;
// Set on the first frame the stage is actually on screen; -1 means no intro (reduced motion).
let introStart=null;

const items=homes.map((home,index)=>{
 const mesh=new THREE.Group();
 const backMat=makeMaterial('back'),paperMat=makeMaterial('paper'),frontMat=makeMaterial('front');
 const back=new THREE.Mesh(shapes.back,backMat);
 const paperGroup=new THREE.Group();
 const paper=new THREE.Mesh(shapes.paper,paperMat);paperGroup.add(paper);
 const hinge=new THREE.Group();
 const front=new THREE.Mesh(shapes.front,frontMat);hinge.add(front);
 mesh.add(back,paperGroup,hinge);
 // Every part both casts and receives, so folders shade each other and the paper.
 for(const part of [back,paper,front]){part.castShadow=true;part.receiveShadow=true;}
 mesh.position.set(home.x,home.y,home.z);
 mesh.rotation.set(config.tiltX,config.tiltY,home.rz);
 scene.add(mesh);
 // Intro: the back folder lands first, then the ones in front of it.
 const item={mesh,back,paper,front,paperGroup,hinge,materials:[backMat,paperMat,frontMat],home,
  fade:0,drop:0,lift:0,parts:{rise:0,front:0,paper:0},partsAnim:null,rise:0,introDelay:(homes.length-1-index)*INTRO_STAGGER,
  target:{...home,rx:config.tiltX,ry:config.tiltY,lift:0}};
 layoutParts(item);applyMaterial(item);
 return item;
});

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
let hovered=null;let dirty=true;let frameId=0;let visible=true;
const raycaster=new THREE.Raycaster(),coords=new THREE.Vector2();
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
// Hovering a folder slides its paper up.
function setHovered(item){
 if(hovered===item)return;
 if(hovered)hovered.target.lift=0;
 hovered=item;
 if(hovered)hovered.target.lift=config.hoverLift;
 invalidate();
}
// Clicking a folder asks the page to show that project's content.
// Opening: the whole folder floats up a little while the front panel opens slightly, and the paper
// follows, starting before the panel has finished. Closing mirrors it: the paper sinks first,
// then the panel shuts, while the folder settles back down.
// Each part (rise, front, paper) runs 0 (shut) to 1 (open) over its own overlapping slice of the
// timeline, and every slice, opening or closing, gathers speed for most of its run and then brakes
// hard over the last stretch: an asymmetric ease-in-out, cubic in on the first 70%, cubic out on the
// last 30%, joined where the speed peaks so there is no jolt.
// Parts start from wherever they are, so reversing midway picks up smoothly.
const OPEN_ANGLE=.1,OPEN_LIFT=.9,OPEN_RISE=.2,OPEN_MS=560,CLOSE_MS=520;
// A short hold after the click before anything moves, so the motion reads as gathering speed.
const OPEN_DELAY=200;
// The pause between the paper landing and the modal appearing; closing mirrors it
// (modal gone first, then this pause, then the paper sinks and the panel shuts).
const MODAL_GAP=150;
const BRAKE_AT=.7;
const accelBrake=u=>u<BRAKE_AT?BRAKE_AT*(u/BRAKE_AT)**3:1-(1-BRAKE_AT)*((1-u)/(1-BRAKE_AT))**3;
const OPEN_SLICES={rise:[0,1],front:[0,.6],paper:[.35,1]};
const CLOSE_SLICES={rise:[0,1],paper:[0,.65],front:[.4,1]};
let opened=null;
function animateParts(item,to,ms,slices,done,delay=0){
 item.partsAnim={from:{...item.parts},to,start:performance.now()+delay,ms,slices,done};invalidate();
}
function openFolder(item){
 const show=()=>setTimeout(()=>{if(opened===item)window.dispatchEvent(new CustomEvent('resinfolders:open',{detail:{id:item.home.id}}));},MODAL_GAP);
 if(opened&&opened!==item)closeFolder();
 // Bring the folders to the middle of the screen while the folder opens. The page does this
 // itself when it can (it knows its header and side menu); otherwise the browser centers it.
 const centering=new CustomEvent('resinfolders:center',{cancelable:true,detail:{element:stage}});
 if(window.dispatchEvent(centering))stage.scrollIntoView({behavior:reduce.matches?'auto':'smooth',block:'center',inline:'center'});
 if(reduce.matches){opened=item;window.dispatchEvent(new CustomEvent('resinfolders:open',{detail:{id:item.home.id}}));return;}
 if(opened===item&&item.partsAnim)return;
 opened=item;
 animateParts(item,1,OPEN_MS,OPEN_SLICES,show,OPEN_DELAY);
}
function closeFolder(){
 if(!opened)return;
 const item=opened;opened=null;
 if(reduce.matches){item.parts={rise:0,front:0,paper:0};item.partsAnim=null;invalidate();return;}
 animateParts(item,0,CLOSE_MS,CLOSE_SLICES,null,MODAL_GAP);
}
const clamp=THREE.MathUtils.clamp;
// Where the mouse is on the stage, so the hovered folder's name pill can follow it.
let cursor=null;
stage.addEventListener('pointermove',e=>{
 const item=e.pointerType==='touch'?null:projectAt(e);
 const rect=stage.getBoundingClientRect();
 cursor=item?{x:e.clientX-rect.left,y:e.clientY-rect.top}:null;
 stage.style.cursor=item?'pointer':'default';setHovered(item);placeLabels();
});
stage.addEventListener('pointerleave',()=>{cursor=null;setHovered(null);placeLabels();});
stage.addEventListener('click',e=>{const item=projectAt(e);if(item)openFolder(item);});

// Description pills for each folder; pressing one opens that project.
const labelLayer=document.createElement('div');labelLayer.className='folder-labels';stage.append(labelLayer);
for(const item of items){
 // The pill shows the project's name, then its one-line description; screen readers hear the name.
 const article=document.getElementById(item.home.id);
 const name=article?.querySelector('h3')?.textContent.trim()||item.home.id;
 const label=document.createElement('button');label.type='button';label.className='folder-label';
 const title=document.createElement('span');title.className='folder-label-name';title.textContent=name;
 const about=document.createElement('span');about.className='folder-label-about';
 about.textContent=article?.querySelector('.description')?.textContent.trim()||'';
 label.append(title,about);
 label.setAttribute('aria-label',`${name} 프로젝트 보기`);
 // The stage would also catch this click and open the folder under the pill a second time.
 label.addEventListener('click',e=>{e.stopPropagation();openFolder(item);});
 label.addEventListener('focus',()=>{setHovered(item);placeLabels();});
 label.addEventListener('blur',()=>{setHovered(null);placeLabels();});
 item.label=label;labelLayer.append(label);
}
// Only one pill shows at a time: beside the mouse while it is over that folder,
// or, when reached with the keyboard, on the folder's top strip (the part visible when they overlap).
const labelPoint=new THREE.Vector3();
const CURSOR_OFFSET={x:14,y:18};
function placeLabels(){
 const w=stage.clientWidth,h=stage.clientHeight;
 for(const item of items){
  const focused=document.activeElement===item.label;
  const followed=!focused&&cursor&&item===hovered;
  item.label.classList.toggle('is-visible',focused||!!followed);
  if(followed){
   // Flips to the cursor's left (or above) when it would run off the stage.
   const lw=item.label.offsetWidth,lh=item.label.offsetHeight;
   const x=cursor.x+CURSOR_OFFSET.x+lw>w?cursor.x-CURSOR_OFFSET.x-lw:cursor.x+CURSOR_OFFSET.x;
   const y=cursor.y+CURSOR_OFFSET.y+lh>h?cursor.y-CURSOR_OFFSET.y-lh:cursor.y+CURSOR_OFFSET.y;
   item.label.style.transform=`translate(${x}px,${y}px)`;continue;
  }
  if(!focused)continue;
  labelPoint.set(0,TOP-.3,config.depth/2+config.bevel).applyMatrix4(item.mesh.matrixWorld).project(camera);
  item.label.style.transform=`translate(${(labelPoint.x+1)/2*w}px,${(1-labelPoint.y)/2*h}px) translate(-50%,-50%)`;
 }
}

// Two ways to see the folders: 'dig' stacks them like records in a crate, 'grid' lays them out side by side.
let view='dig',gridCols=3;
const GRID_GAP=.8;
function restOf(item,index){
 if(view==='dig')return {x:item.home.x,y:item.home.y,z:item.home.z,rx:config.tiltX,rz:item.home.rz};
 const row=Math.floor(index/gridCols),col=index%gridCols;
 // A shorter last row stays centered.
 const cols=Math.min(gridCols,items.length-row*gridCols);
 return {x:(col-(cols-1)/2)*(2*HALF+GRID_GAP),y:-row*(TAB_TOP-BOTTOM+GRID_GAP),z:0,rx:0,rz:0};
}
function applyView(){
 items.forEach((item,index)=>{const rest=restOf(item,index);Object.assign(item.target,rest,{ry:config.tiltY});});
}
// The camera eases to its new fit when the view changes, instead of jumping.
let cameraGoal=null;
function resize(){
 const w=stage.clientWidth,h=stage.clientHeight;
 if(!w||!h)return;
 camera.aspect=w/h;
 // A narrow stage lays the grid out two across.
 const cols=w/h<.9?2:3;
 if(cols!==gridCols){gridCols=cols;if(view==='grid')applyView();}
 // Fit every folder on the stage: the spread of the folder positions plus one folder and a margin.
 const rests=items.map(restOf);
 const xs=rests.map(rest=>rest.x),ys=rests.map(rest=>rest.y);
 const fitWidth=Math.max(...xs)-Math.min(...xs)+2*(HALF+config.bevel)+1.2;
 const fitHeight=Math.max(...ys)-Math.min(...ys)+(TAB_TOP-BOTTOM)+2*config.bevel+config.hoverLift+1;
 const z=Math.max(fitHeight,fitWidth/camera.aspect)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
 // Look at the middle of the folders, so they sit centered.
 const midY=(Math.max(...ys)+Math.min(...ys))/2+(TAB_TOP+BOTTOM)/2;
 const first=!cameraGoal;
 // at is where the camera looks right now; it eases toward look in render().
 cameraGoal={z,y:config.cameraY+midY,look:midY,at:first?midY:cameraGoal.at};
 if(first||reduce.matches){camera.position.z=z;camera.position.y=cameraGoal.y;cameraGoal.at=midY;camera.lookAt(0,midY,0);}
 camera.updateProjectionMatrix();
 renderer.setSize(w,h);
 invalidate();
}
function invalidate(){dirty=true;if(visible&&!frameId)frameId=requestAnimationFrame(render);}
function render(){
 frameId=0;if(!visible)return;
 let moving=false;
 if(cameraGoal){
  const lerp=THREE.MathUtils.lerp,e=reduce.matches?1:.12;
  for(const [now,goal,set] of [[camera.position.z,cameraGoal.z,v=>camera.position.z=v],[camera.position.y,cameraGoal.y,v=>camera.position.y=v],[cameraGoal.at,cameraGoal.look,v=>cameraGoal.at=v]]){
   if(Math.abs(now-goal)>.0005){moving=true;set(lerp(now,goal,e));}else set(goal);
  }
  camera.lookAt(0,cameraGoal.at,0);
 }
 if(introStart===null)introStart=reduce.matches?-1:performance.now();
 for(const item of items){
  const {mesh,target}=item;
  mesh.position.y-=item.drop+item.rise;const ease=reduce.matches?1:.14;
  for(const key of ['x','y','z']){
   if(Math.abs(mesh.position[key]-target[key])>.0005){moving=true;mesh.position[key]=THREE.MathUtils.lerp(mesh.position[key],target[key],ease);}
   else mesh.position[key]=target[key];
  }
  for(const [axis,key] of [['x','rx'],['y','ry'],['z','rz']]){
   if(Math.abs(mesh.rotation[axis]-target[key])>.0005){moving=true;mesh.rotation[axis]=THREE.MathUtils.lerp(mesh.rotation[axis],target[key],ease);}
   else mesh.rotation[axis]=target[key];
  }
  // Paper slides toward its target height.
  if(Math.abs(item.lift-target.lift)>.001){moving=true;item.lift=THREE.MathUtils.lerp(item.lift,target.lift,reduce.matches?1:.18);}
  else item.lift=target.lift;
  if(item.partsAnim){
   const a=item.partsAnim,u=clamp((performance.now()-a.start)/a.ms,0,1);
   for(const [part,[from,to]] of Object.entries(a.slices)){
    item.parts[part]=a.from[part]+(a.to-a.from[part])*accelBrake(clamp((u-from)/(to-from),0,1));
   }
   if(u<1)moving=true;else{item.partsAnim=null;a.done?.();}
  }
  item.hinge.rotation.x=config.frontOpen+item.parts.front*OPEN_ANGLE;
  // While a folder is open its paper keeps the hover height even after the mouse has gone
 // (the modal covering the stage ends the hover), and only sinks with the closing motion.
 const held=item.lift+(config.hoverLift-item.lift)*item.parts.paper;
 item.paperGroup.position.y=held+item.parts.paper*OPEN_LIFT;
  const wasFading=item.fade<1;
  if(introStart<0){item.fade=1;item.drop=0;}
  else{
   const ms=performance.now()-introStart-item.introDelay;
   item.fade=clamp(ms/INTRO_FADE,0,1);
   item.drop=ms<=0?INTRO_DROP:introHeight(ms);
   if(ms<INTRO_LENGTH)moving=true;
  }
  if(wasFading||item.fade<1)applyMaterial(item);
  item.rise=item.parts.rise*OPEN_RISE;
  mesh.position.y+=item.drop+item.rise;
 }
 if(dirty||moving){renderer.render(scene,camera);placeLabels();dirty=false;}
 if(moving)frameId=requestAnimationFrame(render);
}
new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)invalidate();else if(frameId){cancelAnimationFrame(frameId);frameId=0;}},{rootMargin:'150px'}).observe(stage);
new ResizeObserver(resize).observe(stage);
syncTheme();resize();renderer.render(scene,camera);placeLabels();stage.classList.add('is-ready');
canvas.addEventListener('webglcontextlost',()=>{stage.classList.remove('is-ready');stage.classList.add('is-failed');canvas.style.display='none';});

// Live tuning hook used by admin.html.
window.resinFolders={
 open(id){const item=items.find(entry=>entry.home.id===id);if(item)openFolder(item);},
 close:closeFolder,
 // Admin only: tint one part pink. 'back', 'paper', 'front', or null.
 highlight(part){
  highlighted=part;
  items.forEach(applyMaterial);
  invalidate();
 },
 // Admin only: show the paper lifted on every folder, to tune the hover height without hovering.
 preview(lifted){items.forEach(item=>{item.target.lift=lifted?config.hoverLift:(item===hovered?config.hoverLift:0);});invalidate();},
 replayIntro(){introStart=null;items.forEach(item=>{item.fade=0;});invalidate();},
 // 'dig' or 'grid'.
 get view(){return view;},
 setView(next){
  if(next!=='dig'&&next!=='grid'||next===view)return;
  view=next;applyView();resize();
 },
 get config(){return {...config,folders:items.map(item=>({...item.home}))};},
 set(partial){
  const {folders,...values}=partial;
  const reshape=['depth','bevel','frontDrop','paperPeek'].some(key=>key in values&&values[key]!==config[key]);
  Object.assign(config,values);
  if(reshape){
   buildShapes();
   items.forEach(item=>{item.back.geometry=shapes.back;item.front.geometry=shapes.front;item.paper.geometry=shapes.paper;});
  }
  (folders||[]).forEach((folder,index)=>{
   const item=items[index];if(!item)return;
   Object.assign(item.home,folder);
  });
  applyView();
  items.forEach(item=>{
   layoutParts(item);applyMaterial(item);
   if(item===hovered)item.target.lift=config.hoverLift;
  });
  // Positions and bevel change how wide the row is, so the camera refits.
  resize();
  renderer.toneMappingExposure=config.exposure;
  keyLight.intensity=config.keyLight;
  updateGlow();
  keyLight.position.set(-2,config.lightHeight,config.lightFront);
  keyLight.shadow.intensity=config.shadowStrength;
  invalidate();
 },
};
window.dispatchEvent(new Event('resinfolders:ready'));
}
