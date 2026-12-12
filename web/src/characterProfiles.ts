import {validAppearance,type AppearanceRef} from './characterAppearance';
import type {RigDefinition} from './rigs';
import {validWardrobe,type Wardrobe} from './wardrobe';

export type CharacterProfile={
  id:string;name:string;rig:string;rigVersion:number;
  appearance?:AppearanceRef;wardrobe?:Wardrobe;thumbnail?:string;
};
type Store=Pick<Storage,'getItem'|'setItem'>;
const profileKey=(rig:RigDefinition)=>`momo-pose-forge:profiles:v1:${rig.id}@${rig.version}`;
const validName=(n:unknown):n is string=>typeof n==='string'&&n.length<=80&&!!n.trim()&&!/[\u0000-\u001f]/.test(n);
function validProfile(value:unknown,rig:RigDefinition):value is CharacterProfile{
  if(!value||typeof value!=='object')return false;
  const p=value as CharacterProfile;
  return typeof p.id==='string'&&/^[a-z0-9_-]{1,80}$/i.test(p.id)&&validName(p.name)&&p.rig===rig.id&&p.rigVersion===rig.version&&
    (p.appearance===undefined||validAppearance(p.appearance,rig))&&
    (p.wardrobe===undefined||validWardrobe(p.wardrobe,rig,p.appearance))&&
    (p.thumbnail===undefined||typeof p.thumbnail==='string'&&p.thumbnail.length<128000&&/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(p.thumbnail));
}

// Store a reusable identity, never joints, placement, camera or scene resources.
// Source models live in the existing character library under their content id.
export function readProfiles(store:Store,rig:RigDefinition):CharacterProfile[]{
  const rows:unknown=JSON.parse(store.getItem(profileKey(rig))??'[]');
  if(!Array.isArray(rows))throw new Error('pose.wardrobe.noStorage');
  return rows.filter((p):p is CharacterProfile=>validProfile(p,rig));
}
export function editProfile(store:Store,rig:RigDefinition,change:
  |{kind:'save';entry:CharacterProfile}|{kind:'rename';id:string;name:string}|{kind:'remove';id:string}){
  const rows=readProfiles(store,rig);
  let next:CharacterProfile[];
  if(change.kind==='save'){
    if(!validProfile(change.entry,rig))throw new Error('pose.wardrobe.noStorage');
    next=[structuredClone(change.entry),...rows.filter(p=>p.id!==change.entry.id)];
  }else if(change.kind==='rename'){
    if(!validName(change.name))throw new Error('pose.wardrobe.noStorage');
    next=rows.map(row=>row.id===change.id?{...row,name:change.name.trim()}:row);
  }else next=rows.filter(row=>row.id!==change.id);
  store.setItem(profileKey(rig),JSON.stringify(next));
  return next;
}
