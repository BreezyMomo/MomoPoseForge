import {
  Box3,BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,MathUtils,
  MeshStandardMaterial,SkinnedMesh,Uint16BufferAttribute,Vector3,type Material,type Mesh,type Skeleton,
} from 'three';
import type {RigDefinition} from './rigs';
import {type Cut,type Wardrobe} from './wardrobe';

type Shape=Wardrobe['shape'];
type Coordinates=Map<string,Vector3>;
const {clamp,smoothstep}=MathUtils;
const point=(p:Coordinates,name:string)=>p.get(name)!;
function bindPoints(skeleton:Skeleton){
  return new Map(skeleton.bones.map((bone,i)=>[bone.name,new Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert())]));
}

// A bind-space change of surface volume only. The same four skin weights keep
// each point on the original joint chain, including during imported animation.
type Surface={
  positions:Float32Array;normals:Float32Array;
  head:Float32Array;body:Float32Array;limbs:Float32Array;shape:string;
};
const surfaces=new WeakMap<SkinnedMesh,Surface>();
function measure(mesh:SkinnedMesh,rig:RigDefinition,points:Coordinates):Surface{
  const old=mesh.geometry;
  // Clones of the same actor can initially share glTF buffers.
  mesh.geometry=old.clone();old.dispose();
  const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal');
  const w=g.getAttribute('skinWeight'),j=g.getAttribute('skinIndex');
  const length=p.count*3,positions=new Float32Array(length),normals=new Float32Array(length);
  const head=new Float32Array(length),body=new Float32Array(length),limbs=new Float32Array(length);
  const fox=rig.id==='khronos-fox',sk=mesh.skeleton;
  const links=new Map<string,Vector3>();
  for(const chain of Object.values(rig.chains)){
    for(let i=1;i<chain.length;i++)links.set(chain[i-1],point(points,chain[i]));
  }
  const sections=sk.bones.map(b=>{
    const start=point(points,b.name);
    const end=links.get(b.name);
    const axis=end?.clone().sub(start).normalize();
    const headName=fox?'b_Head_05':rig.drawingGuides!.head;
    let part=b;
    while(part.parent&&part.parent.type==='Bone'&&part.name!==headName)part=part.parent as typeof b;
    const isHead=part.name===headName;
    const core=fox?/^b_(Hip|Spine|Neck)/.test(b.name):
      !axis&&!isHead&&/^(Hips|Spine|Spine1|Chest|UpperChest|pelvis|waist|spine|chest|upper_chest|.*[Ss]houlder)$/.test(b.name);
    const tail=fox&&b.name.startsWith('b_Tail');
    return {start,axis,isHead,core,tail};
  });
  const v=new Vector3(),delta=new Vector3(),center=point(points,fox?'b_Head_05':rig.drawingGuides!.head);
  const sum=(out:Float32Array,i:number,d:Vector3,f:number)=>{
    out[i]+=d.x*f;out[i+1]+=d.y*f;out[i+2]+=d.z*f;
  };
  for(let i=0;i<p.count;i++){
    const k=i*3;
    v.fromBufferAttribute(n,i).toArray(normals,k);
    v.fromBufferAttribute(p,i).toArray(positions,k);
    for(let s=0;s<4;s++){
      const influence=w.getComponent(i,s);if(!influence)continue;
      const {start,axis,isHead,core,tail}=sections[j.getComponent(i,s)];
      if(isHead)sum(head,k,delta.subVectors(v,center),influence);
      else if(core){
        if(fox)delta.set(v.x,v.y-.53,0);
        else {
          // Taper at the shoulder and hip joints. Broadening these rigid
          // socket rims as much as the waist disconnects them from the limbs.
          const taper=smoothstep(v.y,.89,1.12)*(1-.75*smoothstep(v.y,1.28,1.44));
          delta.set(v.x*(.22+.78*taper),0,(v.z-start.z)*(.5+.5*taper));
        }
        sum(body,k,delta,influence);
      }else if(tail){
        delta.set(v.x,(v.y-start.y)*.52,(v.z-start.z)*.52);
        sum(limbs,k,delta,influence);
      }else if(axis&&!fox){
        delta.subVectors(v,start);delta.addScaledVector(axis,-delta.dot(axis));
        sum(limbs,k,delta,influence*smoothstep(v.y,.14,.25));
      }
    }
  }
  const base={positions,normals,head,body,limbs,shape:''};
  surfaces.set(mesh,base);return base;
}
function shapeSurface(mesh:SkinnedMesh,rig:RigDefinition,points:Coordinates,shape:Shape){
  const base=surfaces.get(mesh)??(shape?measure(mesh,rig,points):undefined);
  if(!base)return;
  const key=JSON.stringify(shape??{});
  if(key===base.shape)return;
  const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal');
  const head=(shape?.head??0)/100,body=(shape?.body??0)/100,limbs=(shape?.limbs??shape?.plume??0)/100;
  const value=(k:number)=>base.positions[k]+head*base.head[k]+body*base.body[k]+limbs*base.limbs[k];
  for(let i=0;i<p.count;i++){
    const k=i*3;p.setXYZ(i,value(k),value(k+1),value(k+2));
    if(!shape)n.setXYZ(i,base.normals[k],base.normals[k+1],base.normals[k+2]);
  }
  p.needsUpdate=true;n.needsUpdate=true;
  if(shape){
    g.computeVertexNormals();
    const direction=new Vector3();
    for(let i=0;i<n.count;i++){
      if(direction.fromBufferAttribute(n,i).lengthSq()<1e-8){
        direction.fromArray(base.normals,i*3).normalize();n.setXYZ(i,direction.x,direction.y,direction.z);
      }
    }
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  if(mesh.boundingBox)mesh.computeBoundingBox();
  if(mesh.boundingSphere)mesh.computeBoundingSphere();
  base.shape=key;
}

// Positive distances are inside the garment. Cuts are calibrated in metres on
// the four human rest meshes (two different T poses and two different A poses).
function humanPattern(cut:Cut,rig:RigDefinition,points:Coordinates){
  const guides=rig.drawingGuides!,shoulder=point(points,guides.leftShoulder);
  const elbow=point(points,rig.chains[rig.contacts[0]][1]),wrist=point(points,rig.contacts[0]);
  const knee=point(points,rig.chains[rig.supportContacts![0]][1]),ankle=point(points,rig.supportContacts![0]);
  const waist=rig.figureHeight?point(points,'waist').y+.038:point(points,rig.root).y+.043;
  const neck=point(points,rig.figureHeight?'neck':'Neck');
  const arm=elbow.clone().sub(shoulder).normalize(),forearm=wrist.clone().sub(elbow).normalize();
  const sleeve=shoulder.clone().lerp(elbow,.55);
  const side=shoulder.x+.086;
  return (v:Vector3)=>{
    const x=Math.abs(v.x),y=v.y,z=v.z;
    const reach=(x-wrist.x)*forearm.x+(y-wrist.y)*forearm.y+(z-wrist.z)*forearm.z;
    if(cut==='gloves'||cut==='cuffs')return Math.min(x-side,reach+.069,cut==='cuffs'?-.009-reach:1);
    if(cut==='shorts'||cut==='trousers')return Math.min(waist+.005-y,side-x,y-(cut==='shorts'?knee.y+.135:ankle.y+.055));
    const hem=cut==='vest'?shoulder.x+.012-x:cut==='tee'?
      (sleeve.x-x)*arm.x+(sleeve.y-y)*arm.y+(sleeve.z-z)*arm.z:-.033-reach;
    const neckline=neck.y-.008+.38*x-.45*Math.max(0,z-neck.z);
    return Math.min(y-waist+.016,hem,neckline-y);
  };
}
function foxPattern(cut:Cut){
  return ({x,y,z}:Vector3)=>{
    const along=(z-.251)*.827+(y-.532)*.562;
    if(cut==='band'||cut==='kerchief'){
      const flap=cut==='kerchief'?Math.max(0,1-Math.abs(x)/.112)*smoothstep(.53-y,0,.14):0;
      return Math.min(along+.012+.115*flap,.061-along,y-.33,z-.11);
    }
    if(cut==='tip'||cut==='ring')return Math.min(-.656-z,cut==='ring'?z+.755:1);
    if(cut==='harness')return Math.max(Math.min(.2-z,z+.255,y-.422,.034-Math.abs(x)),
      Math.min(y-.337,Math.max(.038-Math.abs(z-.112),.038-Math.abs(z+.167))));
    return Math.min(z+.245,.139-z,y-.369);
  };
}

type Piece={pos:number[];normal:number[];weights:number[];ids:number[];index:number[]};
// Split vertices along UV seams and the fox's flat-shaded edges must move
// together when the cloth is lifted away from the body. Keep shading faceted.
const paddingNormals=new WeakMap<SkinnedMesh,Float32Array>();
function clothDirections(source:SkinnedMesh){
  const cached=paddingNormals.get(source);if(cached)return cached;
  const {position,normal}=source.geometry.attributes,rest=surfaces.get(source);
  const sum=new Map<string,Vector3>(),v=new Vector3(),at:Vector3[]=[];
  for(let i=0;i<position.count;i++){
    if(rest)v.fromArray(rest.positions,i*3);else v.fromBufferAttribute(position,i);
    const key=Math.round(v.x*100000)+'/'+Math.round(v.y*100000)+'/'+Math.round(v.z*100000);
    const value=sum.get(key)??new Vector3();
    value.add(rest?v.fromArray(rest.normals,i*3):v.fromBufferAttribute(normal,i));
    sum.set(key,value);at.push(value);
  }
  const result=new Float32Array(position.count*3);
  for(let i=0;i<at.length;i++)at[i].normalize().toArray(result,i*3);
  paddingNormals.set(source,result);
  return result;
}
/** Clip boundary triangles to the pattern and interpolate the binding on cut
 * edges. Adjacent triangles share the same cut point and pose with the body. */
function cutSurface(piece:Piece,source:SkinnedMesh,pattern:(p:Vector3)=>number,remap:number[],gap:number){
  const g=source.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal');
  const w=g.getAttribute('skinWeight'),j=g.getAttribute('skinIndex'),rest=surfaces.get(source)?.positions;
  const vertex=new Vector3(),normal=new Vector3(),tmp=new Vector3(),dist=new Float32Array(p.count);
  let any=false;
  for(let i=0;i<p.count;i++){
    dist[i]=pattern(rest?vertex.fromArray(rest,i*3):vertex.fromBufferAttribute(p,i));
    if(dist[i]>=0)any=true;
  }
  if(!any)return;
  const outward=clothDirections(source),offset=new Vector3();
  const cache=new Map<number,number>();
  function append(a:number,b=a){
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    const cached=cache.get(key);
    if(cached!==undefined)return cached;
    const t=a===b?0:clamp(dist[a]/(dist[a]-dist[b]),0,1),index=piece.pos.length/3;
    cache.set(key,index);
    normal.fromBufferAttribute(n,a).lerp(tmp.fromBufferAttribute(n,b),t).normalize();
    offset.fromArray(outward,a*3).lerp(tmp.fromArray(outward,b*3),t);
    vertex.fromBufferAttribute(p,a).lerp(tmp.fromBufferAttribute(p,b),t).addScaledVector(offset,gap);
    piece.pos.push(vertex.x,vertex.y,vertex.z);piece.normal.push(normal.x,normal.y,normal.z);
    if(a===b){
      for(let k=0;k<4;k++){piece.ids.push(remap[j.getComponent(a,k)]);piece.weights.push(w.getComponent(a,k));}
    }else{
      const mix=new Map<number,number>();
      for(const i of [a,b])for(let k=0;k<4;k++){
        const id=remap[j.getComponent(i,k)];
        mix.set(id,(mix.get(id)??0)+w.getComponent(i,k)*(i===a?1-t:t));
      }
      const top=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,v)=>s+v[1],0);
      for(let k=0;k<4;k++){piece.ids.push(top[k]?.[0]??0);piece.weights.push((top[k]?.[1]??0)/sum);}
    }
    return index;
  }
  const count=g.index?.count??p.count;
  for(let k=0;k<count;k+=3){
    const a=g.index?.getX(k)??k,b=g.index?.getX(k+1)??k+1,c=g.index?.getX(k+2)??k+2;
    if(dist[a]<0&&dist[b]<0&&dist[c]<0)continue;
    if(dist[a]>=0&&dist[b]>=0&&dist[c]>=0){piece.index.push(append(a),append(b),append(c));continue;}
    const polygon:number[]=[];
    const edge=(i:number,l:number)=>{
      if(dist[i]>=0)polygon.push(append(i));
      if((dist[i]>0&&dist[l]<0)||(dist[i]<0&&dist[l]>0))polygon.push(append(i,l));
    };
    edge(a,b);edge(b,c);edge(c,a);
    for(let i=2;i<polygon.length;i++)piece.index.push(polygon[0],polygon[i-1],polygon[i]);
  }
}

/** A fitted dome with a raised cuff or a curved visor, rigidly skinned to
 * the head. Recalculate its radii from the reshaped head, never the live pose. */
function headwear(piece:Piece,cut:Cut,meshes:SkinnedMesh[],name:string,bone:number){
  const box=new Box3(),v=new Vector3();
  for(const mesh of meshes){
    const g=mesh.geometry,p=g.getAttribute('position'),w=g.getAttribute('skinWeight'),j=g.getAttribute('skinIndex');
    const head=mesh.skeleton.bones.findIndex(b=>b.name===name);
    for(let i=0;i<p.count;i++){
      for(let k=0;k<4;k++)if(j.getComponent(i,k)===head&&w.getComponent(i,k)>.5){
        box.expandByPoint(v.fromBufferAttribute(p,i));break;
      }
    }
  }
  if(box.isEmpty())return;
  const center=box.getCenter(v),size=box.getSize(new Vector3());
  const cap=cut==='cap',rx=size.x*.55,rz=size.z*.545,ry=size.y*(cap?.46:.585),base=box.max.y-size.y*.39;
  const steps=32;
  function ring(r:number,h:number,bill=0){
    const start=piece.pos.length/3;
    for(let i=0;i<steps;i++){
      const a=i*2*Math.PI/steps,s=Math.sin(a),c=Math.cos(a),front=bill*Math.max(c,0)**2;
      piece.pos.push(center.x+rx*r*s*(1+.32*front),base+h*ry-front*(.01+.026*s*s),center.z+rz*r*c+front*.082);
      piece.ids.push(bone,0,0,0);piece.weights.push(1,0,0,0);
      if(start>0){
        const prev=start-steps+i,next=start-steps+(i+1)%steps;
        piece.index.push(prev,next,prev+steps,prev+steps,next,next+steps);
      }
    }
  }
  if(cap){ring(.956,-.05);ring(1.012,-.05,1);ring(1.012,.005,1);ring(1,.005);ring(1,.06);}
  else {ring(1.03,-.09);ring(1.075,-.055);ring(1.075,.18);ring(.997,.21);}
  for(let i=0;i<12;i++)ring(Math.cos(i*Math.PI/24),.22+.78*Math.sin(i*Math.PI/24));
  const peak=piece.pos.length/3;
  piece.pos.push(center.x,base+ry,center.z);piece.ids.push(bone,0,0,0);piece.weights.push(1,0,0,0);
  for(let i=0;i<steps;i++)piece.index.push(peak-steps+i,peak-steps+(i+1)%steps,peak);
}

function garment(cut:Cut,color:string,rig:RigDefinition,meshes:SkinnedMesh[],points:Coordinates){
  const first=meshes[0],bones=first.skeleton.bones;
  const piece:Piece={pos:[],normal:[],ids:[],weights:[],index:[]};
  if(cut==='beanie'||cut==='cap'){
    const head=rig.drawingGuides!.head;
    headwear(piece,cut,meshes,head,bones.findIndex(b=>b.name===head));
  }else{
    const pattern=rig.id==='khronos-fox'?foxPattern(cut):humanPattern(cut,rig,points);
    const gap=cut==='cuffs'||cut==='band'||cut==='kerchief'?.008:cut==='shorts'||cut==='trousers'?.003:.005;
    for(const mesh of meshes){
      const remap=mesh.skeleton.bones.map(b=>bones.indexOf(b));
      cutSurface(piece,mesh,pattern,remap,gap);
    }
  }
  if(!piece.index.length)return;
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(piece.pos,3));
  geometry.setAttribute('skinIndex',new Uint16BufferAttribute(piece.ids,4));
  geometry.setAttribute('skinWeight',new Float32BufferAttribute(piece.weights,4));
  geometry.setIndex(piece.index);
  if(piece.normal.length)geometry.setAttribute('normal',new Float32BufferAttribute(piece.normal,3));
  else geometry.computeVertexNormals();
  const fabric=new MeshStandardMaterial({color,side:DoubleSide,roughness:.84,metalness:0});
  fabric.name='Fabric_'+cut;
  const layer=new SkinnedMesh(geometry,fabric);
  layer.name='Wardrobe_'+cut;layer.castShadow=true;layer.frustumCulled=false;
  layer.bind(first.skeleton,first.bindMatrix);
  return layer;
}

type Layer=SkinnedMesh<BufferGeometry,MeshStandardMaterial>;
const layers=new WeakMap<Group,Map<Cut,Layer>>();
const materials=new WeakMap<Mesh,{color:Color;material:Material&{color:Color}}[]>();
function tintSurface(mesh:Mesh,tint?:string){
  let saved=materials.get(mesh);
  if(!saved&&!tint)return;
  if(!saved){
    saved=[];
    const clone=(old:Material)=>{
      if(!('color' in old)||!(old.color instanceof Color))return old;
      const copy=old.clone() as Material&{color:Color};
      saved!.push({color:copy.color.clone(),material:copy});old.dispose();return copy;
    };
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);
    materials.set(mesh,saved);
  }
  for(const {material,color} of saved){
    if(!tint)material.color.copy(color);
    else{
      material.color.set(tint);
      if(mesh.name.endsWith('_Joints'))material.color.multiplyScalar(.43);
    }
  }
}

// A pending scene may temporarily borrow an existing actor's model. Track what
// is actually rendered so a failed transaction can restore that same model.
const rendered=new WeakMap<Group,{style:Wardrobe;sources:Mesh[]}>();
export function dressCharacter(model:Group,sources:Mesh[],rig:RigDefinition,style?:Wardrobe){
  const last=rendered.get(model),previous=last?.style;
  if(!style&&!last)return false;
  if(last&&sources[0]!==last.sources[0]){
    dressCharacter(model,last.sources,rig);
    if(style)dressCharacter(model,sources,rig,style);
    return true;
  }
  if(JSON.stringify(style)===JSON.stringify(previous))return false;
  const originals=sources.filter((o):o is SkinnedMesh=>o instanceof SkinnedMesh);
  const active=layers.get(model)??new Map<Cut,Layer>();
  const shapeChanged=JSON.stringify(style?.shape)!==JSON.stringify(previous?.shape);
  const pieces=Object.values(style?.outfit??{});
  for(const [cut,layer] of active){
    if(!shapeChanged&&pieces.some(p=>p.cut===cut))continue;
    // Joints, skeleton texture and bind matrices belong to the original mesh.
    layer.removeFromParent();layer.geometry.dispose();layer.material.dispose();active.delete(cut);
  }
  layers.set(model,active);
  for(const source of sources)tintSurface(source,style?.tint);
  if(!originals.length)return false;
  const points=bindPoints(originals[0].skeleton);
  if(shapeChanged)for(const mesh of originals)shapeSurface(mesh,rig,points,style?.shape);
  for(const {cut,color} of pieces){
    const existing=active.get(cut);
    if(existing){existing.material.color.set(color);continue;}
    const mesh=garment(cut,color,rig,originals,points);
    if(mesh){model.add(mesh);active.set(cut,mesh);}
  }
  if(style)rendered.set(model,{sources,style});else rendered.delete(model);
  return true;
}
