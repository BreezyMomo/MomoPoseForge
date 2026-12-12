import type {RigDefinition} from './rigs';
import type {AppearanceRef} from './characterAppearance';

export const humanCuts={
  top:['none','vest','tee','long'],
  bottom:['none','shorts','trousers'],
  accent:['none','cuffs','gloves'],
  hat:['none','beanie','cap'],
} as const;
export const foxCuts={
  top:['none','coat','harness'],
  collar:['none','band','kerchief'],
  tail:['none','tip','ring'],
} as const;
export type Slot=keyof typeof humanCuts|keyof typeof foxCuts;
export type Cut=(typeof humanCuts)[keyof typeof humanCuts][number]|(typeof foxCuts)[keyof typeof foxCuts][number];
export type Garment={cut:Cut;color:string};
export type ShapeKey='head'|'body'|'limbs'|'plume';
export type Wardrobe={
  version:1;
  tint?:string;
  shape?:Partial<Record<ShapeKey,number>>;
  outfit?:Partial<Record<Slot,Garment>>;
};
export type Fit='human'|'fox'|'tint'|'none';
export const clothesFor=(fit:Fit):Partial<Record<Slot,readonly Cut[]>>=>fit==='fox'?foxCuts:fit==='human'?humanCuts:{};
export const shapeFor=(fit:Fit):readonly ShapeKey[]=>fit==='fox'?['head','body','plume']:fit==='human'?['head','body','limbs']:[];
// These cuts refer to calibrated bind surfaces. A compatible skeleton alone
// cannot guarantee the silhouette or the topology of an imported character.
export function wardrobeFit(rig:RigDefinition,appearance?:AppearanceRef):Fit{
  if(rig.asset.kind!=='gltf')return 'none';
  if(appearance||rig.version!==1)return 'tint';
  if(rig.id==='khronos-fox')return 'fox';
  if(rig.drawingGuides&&['mixamo-xbot-v2','mixamo-ybot-v1','momo-bodychan-fk','momo-bodykun-fk'].includes(rig.id))return 'human';
  return 'tint';
}

export const colorHex=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
export function validWardrobe(value:unknown,rig:RigDefinition,appearance?:AppearanceRef):value is Wardrobe{
  const fit=wardrobeFit(rig,appearance);
  if(fit==='none'||!record(value)||value.version!==1||Object.keys(value).some(k=>!['version','shape','outfit','tint'].includes(k)))return false;
  if(value.tint!==undefined&&!colorHex(value.tint))return false;
  if(value.shape!==undefined){
    const supported=shapeFor(fit);
    if(!record(value.shape)||Object.entries(value.shape).some(([key,n])=>!supported.includes(key as ShapeKey)||typeof n!=='number'||!Number.isInteger(n)||Math.abs(n)>25))return false;
  }
  if(value.outfit!==undefined){
    if(!record(value.outfit))return false;
    const cuts=clothesFor(fit);
    for(const [slot,item] of Object.entries(value.outfit)){
      if(!Object.hasOwn(cuts,slot)||!record(item)||!cuts[slot as Slot]?.includes(item.cut as Cut)||item.cut==='none'||
        !colorHex(item.color)||Object.keys(item).length!==2)return false;
    }
  }
  return true;
}

/** Normalise the editor's neutral state to the original v1 document. */
export function compactWardrobe(value:Wardrobe):Wardrobe|undefined{
  const shape=Object.fromEntries(Object.entries(value.shape??{}).filter(([,v])=>v!==0));
  if(!value.tint&&!Object.keys(shape).length&&!Object.keys(value.outfit??{}).length)return;
  return {version:1,...(value.tint?{tint:value.tint}:{}),...(Object.keys(shape).length?{shape}:{}),
    ...(Object.keys(value.outfit??{}).length?{outfit:structuredClone(value.outfit)}:{})};
}
