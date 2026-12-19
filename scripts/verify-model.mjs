// Generate original, genuinely skinned flag geometry in both glTF containers.
// Exercise the same browser loader, AnimationMixer, and frame capture as render.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {openThree,prepareModel} from '../core/three-renderer.mjs';

const dir=path.resolve(process.argv[2]??'projects/model-verification');
await fs.mkdir(path.join(dir,'assets'),{recursive:true});
const chunks=[],views=[],accessors=[];
function add(type, componentType, values, min, max) {
  const input=componentType===5126?Float32Array.from(values):Uint16Array.from(values);
  const stride={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type];
  const data=Buffer.alloc(Math.ceil(input.byteLength/4)*4);
  Buffer.from(input.buffer).copy(data);
  const offset=chunks.reduce((sum,part)=>sum+part.length,0);
  views.push({buffer:0,byteOffset:offset,byteLength:input.byteLength});
  accessors.push({bufferView:views.length-1,componentType,count:values.length/stride,type,min,max});
  chunks.push(data);
  return accessors.length-1;
}
const positions=add('VEC3',5126,[0,0,0,.6,0,0,0,.9,0,.6,.9,0],[0,0,0],[.6,.9,0]);
const joints=add('VEC4',5123,[0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0]);
const weights=add('VEC4',5126,[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0]);
const indices=add('SCALAR',5123,[0,1,2,2,1,3]);
const times=add('SCALAR',5126,[0,.5,1],[0],[1]);
const rotation=add('VEC4',5126,[0,0,0,1,0,0,.3826834,.9238795,0,0,0,1]);
const binary=Buffer.concat(chunks);
const json={
  asset:{version:'2.0',generator:'AI Video Factory original rig test'},
  scene:0,scenes:[{nodes:[0,2]}],
  nodes:[{name:'FlagBase',children:[1]},{name:'FlagTip'},{name:'Fabric',mesh:0,skin:0}],
  meshes:[{primitives:[{attributes:{POSITION:positions,JOINTS_0:joints,WEIGHTS_0:weights},indices,material:0}]}],
  materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.88,.16,.08,1],metallicFactor:0}}],
  skins:[{joints:[0,1],skeleton:0}],
  animations:[{name:'FlagBend',samplers:[{input:times,output:rotation}],
    channels:[{sampler:0,target:{node:1,path:'rotation'}}]}],
  buffers:[{byteLength:binary.length}],bufferViews:views,accessors
};
const gltf={...json,buffers:[{byteLength:binary.length,uri:'data:application/octet-stream;base64,'+binary.toString('base64')}]};
await fs.writeFile(path.join(dir,'assets','flag.gltf'),JSON.stringify(gltf));
const jsonBytes=Buffer.from(JSON.stringify(json));
const padded=Buffer.alloc(Math.ceil(jsonBytes.length/4)*4,0x20);jsonBytes.copy(padded);
const header=Buffer.alloc(20);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+padded.length+binary.length,8);
header.writeUInt32LE(padded.length,12);header.write('JSON',16);
const binaryHeader=Buffer.alloc(8);
binaryHeader.writeUInt32LE(binary.length,0);binaryHeader.writeUInt32LE(0x004e4942,4);
await fs.writeFile(path.join(dir,'assets','flag.glb'),Buffer.concat([header,padded,binaryHeader,binary]));

const three=await openThree({software:process.argv.includes('--software')});
const evidence=[];
try {
  for(const ext of ['gltf','glb']) {
    const model=await prepareModel(dir,{file:'assets/flag.'+ext,credit:'AI Video Factory',license:'MIT',animation:'FlagBend'});
    const setup=await three.setup({scene:{motif:'gate',label:'Skeletal flag'},style:'3d-cartoon',
      cues:[],timeline:{frames:[]},model,width:360,height:640,seconds:2});
    assert.equal(setup.model.skinnedMeshes,1);
    assert.equal(setup.model.clip,'FlagBend');
    const pictures=await three.capture([0,.5]);
    assert.notEqual(pictures[0],pictures[1]);
    await fs.writeFile(path.join(dir,ext+'-flag-bend.jpg'),Buffer.from(pictures[1],'base64'));
    evidence.push({ext,...setup});
  }
} finally {await three.close();}
await fs.writeFile(path.join(dir,'model-verification.json'),JSON.stringify(evidence,null,2));
console.log(JSON.stringify(evidence));
