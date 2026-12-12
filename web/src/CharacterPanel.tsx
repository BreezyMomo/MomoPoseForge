import {useEffect,useRef,useState} from 'react';
import {Upload,LoaderCircle} from 'lucide-react';
import type {PoseEngine} from './PoseEngine';
import type {EngineInfo} from './types';
import {MAX_CHARACTER_BYTES,type AppearanceRef} from './characterAppearance';
import {characterLibrary} from './characterLibrary';
import {assetChanges} from './assetDatabase';
import {t,language} from './workbenchState';
import {CharacterWorkshop} from './CharacterWorkshop';
import type {CharacterProfile} from './characterProfiles';
export function CharacterPanel({engine,info,onNotify,onBusy,onManage}:{engine:PoseEngine|null;info:EngineInfo;onNotify:(s:string)=>void;onBusy:(busy:boolean)=>void;onManage:()=>void}){
  const [items,setItems]=useState<AppearanceRef[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const builtins=(engine?.activeRig.appearances??[]).map(a=>({id:a.id,name:language.interfaceLanguage()==='en'?a.nameEn:a.name,rig:engine!.activeRig.id,rigVersion:engine!.activeRig.version}));
  const options=[...builtins,...items.filter(i=>!builtins.some(b=>b.id===i.id))];
  const input=useRef<HTMLInputElement>(null),request=useRef(0),alive=useRef(true);
  useEffect(()=>{let active=true;alive.current=true;setItems([]);setError('');if(engine)void characterLibrary.list(engine.activeRig.id,engine.activeRig.version).then(rows=>{if(active)setItems(rows);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;alive.current=false;request.current++;onBusy(false);};},[engine,onBusy]);
  useEffect(()=>{let active=true;const refresh=()=>{if(engine)void characterLibrary.list(engine.activeRig.id,engine.activeRig.version).then(rows=>{if(active)setItems(rows);}).catch(()=>{});};assetChanges.addEventListener('change',refresh);return()=>{active=false;assetChanges.removeEventListener('change',refresh);};},[engine]);
  const choose=async(ref?:AppearanceRef,file?:File,profile?:CharacterProfile)=>{
    if(!engine?.ready)return;const token=++request.current;setError('');setBusy(true);onBusy(true);
    const rig=engine.activeRig,model=engine.model;
    const current=()=>alive.current&&token===request.current&&!engine.disposed&&engine.model===model&&engine.activeRig===rig;
    try{
      let bytes:ArrayBuffer|undefined;
      if(file){
        if(!/\.(glb|fbx)$/i.test(file.name)||file.size>MAX_CHARACTER_BYTES)throw new Error(t('pose.characterFileLimit'));
        bytes=await file.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes),id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
        ref={id,name:file.name.replace(/\.(glb|fbx)$/i,'').slice(0,80)||'Character',rig:engine.activeRig.id,rigVersion:engine.activeRig.version,format:file.name.toLowerCase().endsWith('.fbx')?'fbx':'glb'};
      }
      if(!current())return;
      if(ref)await engine.prepareAppearance(ref,bytes);
      if(!current())return;
      if(bytes&&ref){ref=await characterLibrary.put({ref,bytes});if(!current())return;const added=ref;setItems(previous=>[added,...previous.filter(i=>i.id!==added.id)]);}
      engine.setAppearance(ref,true,profile?.wardrobe,profile?.name);onNotify(t(profile?'pose.wardrobe.applied':'pose.characterChanged'));
    }catch(e){if(alive.current&&token===request.current)setError((e as Error).message);}
    finally{if(alive.current&&token===request.current){setBusy(false);onBusy(false);}}
  };
  if(!engine)return null;
  return <>
    <CharacterWorkshop engine={engine} info={info} busy={busy} notify={onNotify}
      applyProfile={profile=>void choose(options.find(item=>item.id===profile.appearance?.id)??profile.appearance,undefined,profile)}>
    <div className="section-label"><h2>{t('pose.characterTitle')}</h2><span>GLB / FBX</span></div>
    <label className="character-field">{t('pose.characterLook')}<select aria-label={t('pose.characterLook')} disabled={busy||!info.ready} value={info.appearance?.id??''} onChange={e=>void choose(options.find(i=>i.id===e.target.value))}><option value="">{t('pose.originalCharacter')}</option>{info.appearance&&!options.some(i=>i.id===info.appearance!.id)&&<option value={info.appearance.id}>{info.appearance.name}</option>}{options.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
    <button className="character-action" disabled={busy||!info.ready} onClick={()=>input.current?.click()}>{busy?<LoaderCircle size={15} className="spin"/>:<Upload size={15}/>} {t(busy?'pose.loadingCharacter':'pose.importCharacter')}</button>
    <input ref={input} type="file" accept=".glb,.fbx,model/gltf-binary" className="visually-hidden" onChange={e=>{const file=e.target.files?.[0];if(file)void choose(undefined,file);e.target.value='';}}/>
    <p className="field-help">{t('pose.characterHelp')}</p>
    <p className="field-help">{t(engine?.humanoid?'pose.characterHumanHelp':'pose.characterRigHelp')}</p>
    <p className="reference-storage-note">{t('pose.characterStorageHelp')}</p><button className="character-action" disabled={busy||!info.ready} onClick={onManage}>{t('pose.manageAssets')}</button>
    </CharacterWorkshop>
    {error&&<p className="reference-error" role="alert">{error}</p>}
  </>;
}
