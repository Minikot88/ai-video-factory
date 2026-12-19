import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mouthAt} from './lip-sync.mjs';

const output=document.createElement('canvas');
const paint=output.getContext('2d');
let renderer, world, camera, shot, rig, mixer, modelRoot, ash, modelSummary, stage, modelFace;
const palettes=[
  [0xbce0e6,0xc9a075,0x699389],[0x93bbc8,0x8daf9c,0x548c9e],
  [0x766a8a,0x594c52,0xb46e53],[0xb0968f,0x92725a,0x8e6554],
  [0x9ab7b5,0xc69a74,0x627d79],[0xd7ba91,0x8da188,0x688f87]
];
const motifs=['gate','bay','eruption','ash','measure','memory'];
const material=(color,flat=false)=>flat?new T.MeshBasicMaterial({color}):
  new T.MeshStandardMaterial({color,roughness:.85,flatShading:true});

function mesh(parent,geometry,color,x,y,z,flat=false) {
  const object=new T.Mesh(geometry,material(color,flat));
  object.position.set(x,y,z);
  object.castShadow=!flat;
  object.receiveShadow=!flat;
  parent.add(object); return object;
}
const cube=(p,w,h,d,c,x,y,z)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z);
const ball=(p,r,c,x,y,z,flat=false)=>mesh(p,new T.SphereGeometry(r,14,9),c,x,y,z,flat);

function landscape(motif,colors,flat) {
  const [sky,land,water]=colors;
  world.background=new T.Color(sky);
  world.fog=new T.Fog(sky,14,37);
  const ground=mesh(world,new T.PlaneGeometry(52,52),land,0,-.045,0);
  ground.rotation.x=-Math.PI/2;
  if(flat) {
    for(let layer=0;layer<4;layer++) {
      const shape=new T.Shape();
      shape.moveTo(-16,0); shape.lineTo(-16,1);
      for(let i=0;i<=12;i++) shape.lineTo(i*2.7-16,1+Math.sin(i*.73+layer)*.9+(3-layer)*.62);
      shape.lineTo(16.4,0); shape.closePath();
      mesh(world,new T.ShapeGeometry(shape),new T.Color(land).lerp(new T.Color(water),.25*layer),0,0,-9+layer*2.4,true);
    }
  }
  const mountain=mesh(world,new T.CylinderGeometry(.64,4.9,4.1,12),motif===2?0x494352:0x536d78,.6,1.72,-7);
  mountain.scale.set(1.2,1,.76);
  if(motif===2) mesh(world,new T.CylinderGeometry(.55,.55,.011,12),0xe7864c,.6,3.78,-7,true);
  if(motif===1) {
    const sea=mesh(world,new T.CircleGeometry(13,44),water,-5,.005,-5);
    sea.rotation.x=-Math.PI/2;
    for(let i=0;i<17;i++) cube(world,.35+(i%5)*.16,.014,.035,0xa2c8c8,Math.sin(i*2)*5,.021,-1-i*.42);
  }
  if([0,3,4,5].includes(motif)) {
    const gate=new T.Group(); world.add(gate);
    gate.position.set(.30,motif===4?-.10:-1.65,-.2);
    gate.scale.x=.89;
    for(const x of [-.94,.94]) mesh(gate,new T.CylinderGeometry(.11,.14,2.62,12),0x994334,x,1.31,0);
    cube(gate,2.9,.20,.35,0x964332,0,2.62,0);
    cube(gate,2.6,.10,.42,0x593c38,0,2.76,0);
    cube(gate,2.37,.13,.24,0xb56a4f,0,2.10,0);
    if(motif===4) {
      cube(gate,.055,2.37,.05,0xf5ca82,1.6,1.27,.16);
      for(const height of [.12,1.19,2.43]) cube(gate,.28,.044,.044,0xf5ca82,1.59,height,.17);
      const layer=cube(gate,3.05,.78,.21,0xb59273,0,.57,.28);
      layer.material.transparent=true;layer.material.opacity=.67;
    }
  }
  for(let i=0;i<23;i++) {
    const x=Math.sin(i*2.39)*8, z=-1.5-(i%7)*1.1, y=.15+(i%5)*.11;
    if(Math.abs(x)<2.15) continue;
    const tree=mesh(world,new T.ConeGeometry(.29+y,1.2+y,7),i%2?0x4c7768:0x53654a,x,.62+y,z);
    tree.rotation.z=Math.sin(i)*.07;
    cube(world,.09,.44,.08,0x654b3b,x,.22,z);
  }
  if(motif===3||motif===5) {
    for(let i=0;i<12;i++) {
      const rock=mesh(world,new T.DodecahedronGeometry(.09+(i%4)*.045,0),0xb99979,Math.sin(i*2.1)*4,.075,2-i*.4);
      rock.scale.y=.40;
    }
  }
  ash=[];
  if(motif===2||motif===3) {
    for(let i=0;i<40;i++) {
      const cloud=ball(world,motif===2?.27:.05,i%7?0x998682:0xffb87a,0,0,0);
      cloud.castShadow=false;
      cloud.material.transparent=true;
      cloud.material.depthWrite=false;
      ash.push(cloud);
    }
  }
}

function guide(id='guide',flat=false) {
  let hue=0;
  for(const char of id) hue=(hue*31+char.codePointAt(0))%360;
  const coat=new T.Color().setHSL(hue/360,.34,.36);
  const skin=0xe6ad82, hair=0x30343c;
  const body=new T.Group(); body.position.set(-1.26,0,.95); world.add(body);
  const base=new T.Bone(), torso=new T.Bone(), neck=new T.Bone(), arm=new T.Bone(), forearm=new T.Bone();
  body.add(base); base.add(torso);
  torso.position.y=.95; torso.add(neck,arm);
  neck.position.y=.67; arm.position.set(.30,.29,.02); arm.add(forearm); forearm.position.y=-.29;
  for(const side of [-1,1]) {
    cube(base,.18,.75,.24,0x33464c,side*.13,.47,0);
    cube(base,.22,.15,.37,0x333439,side*.13,.10,.04);
  }
  const jacket=ball(torso,.38,coat,0,.28,0,flat); jacket.scale.set(1,1.24,.69);
  const sleeve=ball(arm,.125,coat,0,-.145,0,flat); sleeve.scale.y=1.72;
  const glove=ball(forearm,.101,skin,0,-.16,.02,flat); glove.scale.y=1.33;
  const left=ball(torso,.13,coat,-.34,.20,0,flat); left.scale.y=2.15;
  const head=ball(neck,.31,skin,0,.27,0,flat); head.scale.set(1,1.09,.88);
  const hat=ball(neck,.316,hair,0,.413,-.055,flat); hat.scale.set(1,.60,1);
  const eyes=[-.104,.104].map(x=>ball(neck,.037,0x26313b,x,.30,.239,flat));
  const mouth=ball(neck,.082,0x763c3d,0,.18,.244,flat);
  mouth.scale.set(.8,.22,.30);
  return {body,torso,neck,arm,forearm,mouth,eyes};
}

async function setup(payload) {
  shot=payload;
  if(!renderer) renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  if(world) world.traverse(object=>{
    object.geometry?.dispose();
    for(const mat of (Array.isArray(object.material)?object.material:[object.material])) {
      for(const value of Object.values(mat||{})) if(value?.isTexture) value.dispose();
      mat?.dispose();
    }
  });
  renderer.setSize(shot.width,shot.height,false);
  output.width=shot.width; output.height=shot.height;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.28;
  world=new T.Scene();
  stage=shot.scene.motif?Math.max(0,motifs.indexOf(shot.scene.motif)):shot.scene.visual==='volcano'?2:0;
  const flat=shot.style==='2.5d-documentary';
  landscape(stage,palettes[stage],flat);
  const key=new T.DirectionalLight(stage===2?0xffb18a:0xffe2ad,3.2);
  key.position.set(-3,7,4);
  key.castShadow=true;
  key.shadow.mapSize.set(512,512);
  key.shadow.camera.left=-6;key.shadow.camera.right=6;
  key.shadow.camera.top=7;key.shadow.camera.bottom=-5;
  key.shadow.bias=-.001;
  world.add(key,new T.HemisphereLight(0xcbe1f7,0x614d39,2.35));
  const rim=new T.DirectionalLight(0x90bfd7,1.35);rim.position.set(4,3,-5);world.add(rim);
  rig=shot.scene.presenter===false?null:guide(shot.scene.characterId,flat);
  mixer=null;modelRoot=null;modelSummary=null;modelFace=[];
  if(shot.model) {
    const bytes=Uint8Array.from(atob(shot.model.base64),c=>c.charCodeAt(0));
    const input=shot.model.ext==='.glb'?bytes.buffer:new TextDecoder().decode(bytes);
    const loader=new GLTFLoader(new T.LoadingManager().setURLModifier(url=>{
      if(!url.startsWith('data:')&&!url.startsWith('blob:')) throw Error('External model resource forbidden');
      return url;
    }));
    const gltf=await loader.parseAsync(input,'');
    modelRoot=new T.Group(); modelRoot.add(gltf.scene); world.add(modelRoot);
    const box=new T.Box3().setFromObject(gltf.scene);
    const size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3());
    const scale=1.8/Math.max(size.y,size.x,size.z,1e-3);
    gltf.scene.position.set(-center.x,-box.min.y,-center.z);
    modelRoot.scale.setScalar(scale);modelRoot.position.set(-1.28,0,1.03);
    let skinnedMeshes=0;
    gltf.scene.traverse(obj=>{
      if(obj.isSkinnedMesh) skinnedMeshes++;
      if(obj.isMesh) obj.castShadow=true;
      if(obj.morphTargetDictionary&&shot.model.face) modelFace.push(obj);
    });
    const clip=shot.model.animation?T.AnimationClip.findByName(gltf.animations,shot.model.animation):gltf.animations[0];
    if(shot.model.animation&&!clip) throw Error('Requested GLTF animation was not found');
    if(clip) {mixer=new T.AnimationMixer(gltf.scene);mixer.clipAction(clip).play();}
    if(rig) rig.body.visible=false;
    modelSummary={skinnedMeshes,clip:clip?.name??null,faceMeshes:modelFace.length};
  }
  camera=new T.PerspectiveCamera(42,shot.width/shot.height,.1,65);
  const gl=renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {device:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),model:modelSummary};
}

function capture(time) {
  const {seconds,cues,timeline}=shot;
  const progress=time/seconds, phase=(1-Math.cos(progress*Math.PI))*.5;
  const angles=[.20,-.32,.09,-.15,.03,.27];
  const plan=shot.scene.camera;
  const amount=plan?.amount??.35;
  const angle=angles[stage]+(phase-.5)*(plan?
    (plan.move==='orbit'?amount*1.4:0):(shot.style==='cinematic-documentary'?.4:.21));
  const distance=[8.1,8.7,9.4,8.15,8.35,8.8][stage]-(plan?(plan.move==='push'?amount*2*phase:0):.36*phase);
  camera.position.set(Math.sin(angle)*distance,2.65+.5*Math.sin(stage),Math.cos(angle)*distance);
  const pan=plan?.move==='pan'?(phase-.5)*amount*3:0;
  const tilt=plan?.move==='tilt'?(phase-.5)*amount*2:0;
  camera.lookAt((stage===1?-.30:.04)+pan,1.53+(stage===2?.56:0)+tilt,-.25);
  camera.updateMatrixWorld();
  for(const character of [rig?.body,modelRoot]) {
    if(!character) continue;
    character.position.x=-1.26;
    character.position.z=character===modelRoot?1.03:.95;
    const head=new T.Vector3(character.position.x,1.9,character.position.z);
    const projected=head.clone().project(camera);
    if(projected.x<-.68) {
      projected.x=-.68;
      const moved=projected.unproject(camera);
      character.position.x+=moved.x-head.x;
      character.position.z+=moved.z-head.z;
    }
  }
  const mouth=mouthAt(timeline,time), blink=Math.abs((time+.6)%3.7-1.8)<.11;
  if(rig) {
    rig.body.rotation.y=angle+.1;
    rig.torso.rotation.z=Math.sin(time*1.2)*.035;
    rig.neck.rotation.y=Math.sin(time*1.13)*.105;
    rig.arm.rotation.z=.13+Math.sin(time*1.1)*.13+mouth.open*.11;
    rig.forearm.rotation.x=-.21-mouth.open*.29;
    rig.mouth.scale.x=mouth.shape==='wide'?1.11:mouth.shape==='round'?.57:.81;
    rig.mouth.scale.y=.15+mouth.open*.99;
    for(const eye of rig.eyes) eye.scale.y=blink?.18:1;
    if(shot.scene.expression==='warm') rig.neck.rotation.z=.065;
  }
  mixer?.setTime(time);
  for(const mesh of modelFace) {
    const mapping=shot.model.face;
    const values={open:mouth.open,round:mouth.shape==='round'?mouth.open:0,
      wide:mouth.shape==='wide'?mouth.open:0,blink:blink?1:0,warm:shot.scene.expression==='warm'?.55:0};
    for(const [role,value] of Object.entries(values)) {
      if(!Object.hasOwn(mapping,role)) continue;
      const target=mesh.morphTargetDictionary[mapping[role]];
      if(Number.isInteger(target)) mesh.morphTargetInfluences[target]=value;
    }
  }
  for(let i=0;i<ash.length;i++) {
    const p=(time*.25+i*.073)%1, part=ash[i];
    part.position.set(.60+(i%2?1:-1)*(i%10)*p*.13,stage===2?3.5+p*3:2.8-p*2.6,stage===2?-7+p:.45-p);
    part.scale.setScalar(.28+p*1.45);
    part.material.opacity=.5*(1-p);
  }
  renderer.render(world,camera);
  paint.drawImage(renderer.domElement,0,0);
  paint.save();
  paint.scale(shot.width/720,shot.height/1280);
  const fade=(1-Math.min(1,Math.max(0,Math.min(time,seconds-time)*3)))*.24;
  paint.fillStyle='rgba(19,39,46,'+fade+')'; paint.fillRect(0,0,720,1280);
  paint.fillStyle='#142934e8';paint.fillRect(52,72,610,76);
  paint.fillStyle='#ffdda0';paint.font='bold 29px Tahoma, Noto Sans Thai, sans-serif';
  paint.fillText(shot.scene.label||'',72,119,564);
  paint.fillStyle='#142934ed';paint.fillRect(53,921,599,123);
  paint.fillStyle='#fff6e3';paint.font='29px Tahoma, Noto Sans Thai, sans-serif';
  paint.textAlign='center';
  const captions=cues.find(cue=>time>=cue.start&&time<cue.end)?.lines||[];
  for(let i=0;i<captions.length;i++) paint.fillText(captions[i],351,973+i*38,545);
  paint.fillStyle='#ffd890';paint.fillRect(58,1090,583*Math.min(1,progress),3);
  paint.restore();
  return output.toDataURL('image/jpeg',.88).split(',')[1];
}

window.videoFactory={setup,capture};
