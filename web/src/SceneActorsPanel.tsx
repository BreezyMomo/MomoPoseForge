import {useLayoutEffect,useRef,useState} from 'react';
import {WorkbenchNumberInput} from '@momo/workbench/react';
import {Bone,Check,ChevronDown,ChevronRight,Copy,Eye,EyeOff,LoaderCircle,LockKeyhole,PawPrint,Pencil,Plus,Trash2,UnlockKeyhole,UserRound,UsersRound,X} from 'lucide-react';
import {RIGS,requireRig,type RigDefinition} from './rigs';
import {FOX_RIG} from './foxRig';
import type {PoseEngine} from './PoseEngine';
import type {EngineInfo,Vec3} from './types';
import {MAX_ACTORS,type ActorSummary} from './sceneDocument';
import {t,language} from './workbenchState';
import './sceneActors.css';

type Props={
  engine:PoseEngine|null;
  info:EngineInfo;
  disabled:boolean;
  onBusy:(busy:boolean)=>void;
  onNotify:(message:string)=>void;
  compact?:boolean;
  onManage?:()=>void;
};

const rigName=(rig:RigDefinition)=>language.interfaceLanguage()==='en'?rig.nameEn:rig.name;

function ActorCard({actor,index,selected,disabled,manage,engine}:{
  actor:ActorSummary;index:number;selected:boolean;disabled:boolean;manage:boolean;engine:PoseEngine|null;
}){
  const rig=requireRig(actor.rig);
  const Avatar=rig.id===FOX_RIG.id?PawPrint:rig.capabilities.hands?UserRound:Bone;
  const number=String(index+1).padStart(2,'0');
  const label=rigName(rig);
  const shortLabel=label.split(' · ')[0].replace(/^Mixamo /,'');
  const status=[!actor.visible&&t('pose.actorHidden'),actor.locked&&t('pose.actorLocked')].filter(Boolean);
  const description=[actor.name,number,label,...status].join(' · ');
  const visibility=t(actor.visible?'pose.hideActor':'pose.showActor');
  const lock=t(actor.locked?'pose.unlockActor':'pose.lockActor');
  return <div role="listitem" className="actor-card" data-selected={selected}>
    <button type="button" className="actor-card-select" title={description} aria-label={`${t('pose.selectActor')} ${description}`}
      aria-pressed={selected} disabled={disabled} onClick={()=>engine?.selectActor(actor.id)}>
      <span className="actor-avatar" aria-hidden="true">
        <Avatar size={17}/>{selected&&<Check className="actor-tick" size={12} strokeWidth={3}/>}
      </span>
      <span className="actor-identity">
        <strong>{actor.name}</strong>
        <small>
          <span>{number}</span>
          {!manage&&!actor.visible&&<EyeOff size={13} aria-hidden="true"/>}
          {!manage&&actor.locked&&<LockKeyhole size={12} aria-hidden="true"/>}
          <span>{actor.name===shortLabel?rig.nameEn.split(' · ')[0]:shortLabel}</span>
        </small>
      </span>
    </button>
    {manage&&<>
      <button type="button" className="actor-icon" disabled={disabled} title={visibility} aria-label={`${visibility} ${actor.name} ${number}`}
        onClick={()=>engine?.changeActor(actor.id,{visible:!actor.visible})}>{actor.visible?<Eye size={15}/>:<EyeOff size={15}/>}</button>
      <button type="button" className="actor-icon" disabled={disabled} title={lock} aria-label={`${lock} ${actor.name} ${number}`}
        onClick={()=>engine?.changeActor(actor.id,{locked:!actor.locked})}>{actor.locked?<LockKeyhole size={15}/>:<UnlockKeyhole size={15}/>}</button>
    </>}
  </div>;
}

function ActorPlacement({actor,engine,disabled}:{actor:ActorSummary;engine:PoseEngine|null;disabled:boolean}){
  const move=(axis:number,value:number)=>{
    const p=[...actor.position] as Vec3;
    p[axis]=value;
    engine?.moveActor(p,actor.rotation[1]);
  };
  return <div className="actor-placement">
    <div>{['X','Y','Z'].map((axis,i)=><label key={axis}><span>{axis} m</span>
      <WorkbenchNumberInput label={`${t('pose.actorPosition')} ${axis}`} min={-10} max={10} step={.1}
        value={Number(actor.position[i].toFixed(3))} disabled={disabled} onValueCommit={value=>move(i,value)}/>
    </label>)}</div>
    <label className="actor-yaw"><span>{t('pose.actorYaw')}</span>
      <WorkbenchNumberInput label={t('pose.actorYaw')} value={Number(actor.rotation[1].toFixed(1))} step={15}
        disabled={disabled} onValueCommit={value=>engine?.moveActor(actor.position,value)}/>
      <span>°</span>
    </label>
  </div>;
}

export function SceneActorsPanel({engine,info,disabled,onBusy,onNotify,compact=false,onManage}:Props){
  const [adding,setAdding]=useState(RIGS[0].id),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(true);
  const [rename,setRename]=useState<{id:string;name:string}|null>(null);
  const list=useRef<HTMLDivElement>(null);
  const actors=info.actors??[],active=actors.find(a=>a.id===info.activeActor);
  const blocked=disabled||busy||!info.ready,full=actors.length>=MAX_ACTORS,manage=!compact&&expanded;
  const run=async(action:()=>Promise<unknown>)=>{
    setBusy(true);onBusy(true);
    try{await action();}catch(e){onNotify((e as Error).message);}finally{setBusy(false);onBusy(false);}
  };
  // Selecting from the viewport should reveal the card without scrolling the whole inspector.
  useLayoutEffect(()=>{
    setRename(null);
    const box=list.current,row=box?.querySelector<HTMLElement>('[data-selected=true]');
    if(!box||!row)return;
    const reveal=()=>{
      const bottom=row.offsetTop+row.offsetHeight;
      if(row.offsetTop<box.scrollTop)box.scrollTop=row.offsetTop;
      else if(bottom>box.scrollTop+box.clientHeight)box.scrollTop=bottom-box.clientHeight;
    };
    reveal();
    const observer=new ResizeObserver(reveal);
    observer.observe(box);
    return ()=>observer.disconnect();
  },[active?.id,manage]);

  return <section className="scene-actors actor-panel" aria-label={t('pose.sceneActors')} aria-busy={busy}>
    <div className="actor-heading">
      <h2>{t('pose.sceneActors')}</h2><small>{actors.length} / {MAX_ACTORS}</small>
      {compact?onManage&&<button type="button" className="actor-icon" title={t('pose.manageActors')} aria-label={t('pose.manageActors')}
        onClick={onManage} disabled={blocked}><UsersRound size={16}/></button>:
        <button type="button" className="actor-icon" aria-expanded={expanded} title={t(expanded?'pose.collapseActors':'pose.expandActors')}
          aria-label={t(expanded?'pose.collapseActors':'pose.expandActors')} onClick={()=>setExpanded(!expanded)}>
          {expanded?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
        </button>}
    </div>
    <div ref={list} className="actor-cards" role="list" aria-label={t('pose.sceneActors')} data-manage={manage}>
      {actors.map((actor,index)=><ActorCard key={actor.id} actor={actor} index={index} selected={actor.id===info.activeActor}
        engine={engine} disabled={blocked} manage={manage}/>)}
    </div>
    {manage&&<div className="actor-add">
      <select aria-label={t('pose.addActorRig')} value={adding} disabled={blocked||full} onChange={e=>setAdding(e.target.value)}>
        {RIGS.map(r=><option key={r.id} value={r.id}>{rigName(r)}</option>)}
      </select>
      <button type="button" aria-label={t('pose.addActor')} title={t('pose.addActor')} disabled={blocked||full}
        onClick={()=>engine&&void run(()=>engine.addActor(requireRig(adding)))}>
        {busy?<LoaderCircle size={16} className="spin"/>:<Plus size={16}/>}
      </button>
    </div>}
    {active&&<>
      {manage&&(rename?.id===active.id?<form className="actor-rename" onSubmit={e=>{
        e.preventDefault();
        if(blocked||!rename.name.trim())return;
        try{engine?.changeActor(active.id,{name:rename.name});setRename(null);}catch(error){onNotify((error as Error).message);}
      }}>
        <input autoFocus aria-label={t('pose.actorName')} value={rename.name} maxLength={80} disabled={blocked}
          onChange={e=>setRename({id:active.id,name:e.target.value})} onKeyDown={e=>{if(e.key==='Escape')setRename(null);}}/>
        <button className="actor-icon" aria-label={t('pose.confirmRename')} title={t('pose.confirmRename')} disabled={blocked||!rename.name.trim()}><Check size={16}/></button>
        <button type="button" className="actor-icon" aria-label={t('pose.cancelRename')} title={t('pose.cancelRename')} onClick={()=>setRename(null)}><X size={16}/></button>
      </form>:<div className="actor-actions">
        <button type="button" className="actor-start-rename" aria-label={t('pose.renameActor')} title={t('pose.renameActor')} disabled={blocked} onClick={()=>setRename({id:active.id,name:active.name})}>
          <Pencil size={14}/><span>{t('pose.renameAsset')}</span>
        </button>
        <button type="button" className="actor-icon" aria-label={t('pose.duplicateActor')} title={t('pose.duplicateActor')}
          disabled={blocked||full} onClick={()=>engine&&void run(()=>engine.duplicateActor())}><Copy size={15}/></button>
        <button type="button" className="actor-icon actor-delete" aria-label={t('pose.removeActor')} title={t('pose.removeActor')}
          disabled={blocked||actors.length<=1||active.locked} onClick={()=>engine&&void run(()=>engine.removeActor(active.id))}><Trash2 size={15}/></button>
      </div>)}
      {!compact&&<>
        <div className="actor-edit-mode" role="group" aria-label={t('pose.actorEditMode')}>
          <button type="button" aria-pressed={!info.actorTransform} disabled={blocked||!info.actorEditable} onClick={()=>engine?.setActorTransform(false)}>{t('pose.poseActor')}</button>
          <button type="button" aria-pressed={!!info.actorTransform} disabled={blocked||!info.actorEditable}
            onClick={()=>{engine?.setActorTransform(true);engine?.setMode('translate');}}>{t('pose.placeActor')}</button>
        </div>
        {Math.max(Math.abs(active.rotation[0]),Math.abs(active.rotation[2]))>.1&&<div className="actor-actions">
          <span className="field-help">{t('pose.actorTilted')}</span>
          <button type="button" disabled={blocked||!info.actorEditable} title={t('pose.uprightActorHelp')}
            onClick={()=>{engine?.moveActor(active.position,active.rotation[1]);onNotify(t('pose.actorUpright'));}}>{t('pose.uprightActor')}</button>
        </div>}
        {info.actorTransform&&<ActorPlacement key={active.id} actor={active} engine={engine} disabled={blocked||!info.actorEditable}/>}
      </>}
      {(!active.visible||active.locked)&&<p className="actor-readonly" role="status">{t(!active.visible?'pose.actorHiddenHelp':'pose.actorLockedHelp')}</p>}
    </>}
  </section>;
}
