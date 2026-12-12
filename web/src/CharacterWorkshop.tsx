import {useEffect,useRef,useState,type ReactNode} from 'react';
import {BookmarkPlus,Check,ChevronRight,Pencil,RotateCcw,Shirt,Trash2,UserRound,X} from 'lucide-react';
import type {PoseEngine} from './PoseEngine';
import type {EngineInfo} from './types';
import {clothesFor,shapeFor,wardrobeFit,type Cut,type Fit,type ShapeKey,type Slot,type Wardrobe} from './wardrobe';
import {editProfile,readProfiles,type CharacterProfile} from './characterProfiles';
import {t} from './workbenchState';

const palette=['#d7c7b7','#c68865','#805d50','#c74857','#edb445','#558379','#527bb2','#5f528e','#303343'];
const defaults:Record<Slot,string>={top:'#28767b',bottom:'#334158',accent:'#e69452',hat:'#d65444',collar:'#de544a',tail:'#f2d7ad'};
type Change=(next:Wardrobe,commit?:boolean)=>void;
function ColorWell({value,label,choose}:{value:string;label:string;choose:(hex:string)=>void}){
  const input=useRef<HTMLInputElement>(null);
  // Native change fires when the picker closes. Intermediate picker samples
  // should not fill the editor's undo stack.
  useEffect(()=>{
    const target=input.current!;
    const change=()=>choose(target.value);
    target.value=value;
    target.addEventListener('change',change);
    return ()=>target.removeEventListener('change',change);
  },[value,choose]);
  return <input ref={input} className="studio-color-well" type="color" aria-label={label} title={label} defaultValue={value}/>;
}
function ShapeControl({field,style,change}:{field:ShapeKey;style:Wardrobe;change:Change}){
  const current=style.shape?.[field]??0;
  const start=useRef<number|null>(null);
  const apply=(v:number,commit=true)=>change({...style,shape:{...style.shape,[field]:v}},commit);
  const release=(v:number)=>{if(start.current!==null&&v!==start.current)apply(v);start.current=null;};
  const label=t('pose.wardrobe.'+field);
  return <div className="shape-control">
    <label>
      <span>{label}</span><output>{current>0?'+':''}{current}%</output>
      <input type="range" aria-label={label} min={-25} max={25} step={1} value={current}
        aria-valuetext={current+'%'} onPointerDown={e=>{start.current=current;e.currentTarget.setPointerCapture(e.pointerId);}}
        onChange={e=>apply(e.currentTarget.valueAsNumber,start.current===null)}
        onPointerUp={e=>release(e.currentTarget.valueAsNumber)} onLostPointerCapture={e=>release(e.currentTarget.valueAsNumber)}
        onPointerCancel={()=>{if(start.current!==null)apply(start.current,false);start.current=null;}}
        onBlur={e=>release(e.currentTarget.valueAsNumber)}/>
    </label>
    <button type="button" aria-label={t('pose.wardrobe.resetOne',label)} title={t('pose.wardrobe.resetOne',label)}
      disabled={!current} onClick={()=>apply(0)}><RotateCcw size={14}/></button>
  </div>;
}
function ShapePanel({fit,style,change}:{fit:Fit;style:Wardrobe;change:Change}){
  const label=t(fit==='fox'?'pose.wardrobe.fur':'pose.wardrobe.color');
  return <>
    {shapeFor(fit).map(field=><ShapeControl key={field} field={field} style={style} change={change}/>)}
    <div className="workshop-line"><span>{label}</span>
      <button type="button" className="profile-link" disabled={!style.tint} onClick={()=>change({...style,tint:undefined})}>{t('pose.wardrobe.base')}</button>
    </div>
    <div className="character-swatches" role="group" aria-label={label}>
      {palette.map(color=><button type="button" aria-label={label+' '+color} title={color} key={color}
        aria-pressed={style.tint===color} onClick={()=>change({...style,tint:color})}>
        <span style={{backgroundColor:color}}/>
      </button>)}
      <ColorWell value={style.tint??'#ffffff'} label={t('pose.wardrobe.pick',label)} choose={tint=>change({...style,tint})}/>
    </div>
    <p className="workshop-note">{t(fit==='tint'?'pose.wardrobe.colorOnly':'pose.wardrobe.shapeHelp')}</p>
    {fit!=='tint'&&<button type="button" className="workshop-reset" disabled={!style.shape} onClick={()=>change({...style,shape:undefined})}>
      <RotateCcw size={14}/>{t('pose.wardrobe.resetShape')}</button>}
  </>;
}
function OutfitPanel({fit,style,change}:{fit:Fit;style:Wardrobe;change:Change}){
  const choices=clothesFor(fit);
  return <>
    {(Object.keys(choices) as Slot[]).map(slot=>{
      const current=style.outfit?.[slot],color=current?.color??defaults[slot],label=t('pose.wardrobe.'+slot);
      const update=(cut:Cut,color:string)=>{
        const outfit={...style.outfit};
        if(cut==='none')delete outfit[slot];else outfit[slot]={cut,color};
        change({...style,outfit});
      };
      return <div key={slot} className="garment-control">
        <label><span>{label}</span><select aria-label={label} value={current?.cut??'none'} onChange={e=>update(e.target.value as Cut,color)}>
          {choices[slot]!.map(cut=><option key={cut} value={cut}>{t('pose.wardrobe.'+cut)}</option>)}
        </select></label>
        {current?<ColorWell value={color} label={t('pose.wardrobe.pick',label)} choose={hex=>update(current.cut,hex)}/>:<span aria-hidden="true" className="garment-empty"/>}
      </div>;
    })}
    <p className="workshop-note">{t('pose.wardrobe.fitHelp')}</p>
    <button type="button" className="workshop-reset" disabled={!style.outfit} onClick={()=>change({...style,outfit:undefined})}>
      <Shirt size={14}/>{t('pose.wardrobe.resetClothes')}</button>
  </>;
}

type Props={engine:PoseEngine;info:EngineInfo;applyProfile:(p:CharacterProfile)=>void;notify:(message:string)=>void};
function Profiles({engine,info,applyProfile,notify}:Props){
  const rig=engine.activeRig;
  const [name,setName]=useState(()=>info.actors?.find(a=>a.id===info.activeActor)?.name??'');
  const [rows,setRows]=useState<CharacterProfile[]>([]),[error,setError]=useState(false);
  const [edit,setEdit]=useState<{id:string;name:string}|null>(null),[remove,setRemove]=useState('');
  useEffect(()=>{
    const refresh=()=>{try{setRows(readProfiles(localStorage,rig));setError(false);}catch{setError(true);}};
    refresh();window.addEventListener('storage',refresh);
    return ()=>window.removeEventListener('storage',refresh);
  },[rig]);
  const update=(change:Parameters<typeof editProfile>[2],success?:string)=>{
    try{
      setRows(editProfile(localStorage,rig,change));setError(false);setEdit(null);setRemove('');
      if(success)notify(t(success));
    }catch{setError(true);}
  };
  const save=()=>{
    if(!name.trim())return;
    let thumbnail:string|undefined;
    try{thumbnail=engine.selectedThumbnail();}catch{/* The reusable profile can be saved without a preview. */}
    update({kind:'save',entry:{id:crypto.randomUUID(),rig:rig.id,rigVersion:rig.version,name:name.trim(),
      wardrobe:info.wardrobe,appearance:info.appearance,thumbnail}},'pose.wardrobe.saved');
  };
  return <>
    <form className="profile-save" onSubmit={e=>{e.preventDefault();save();}}>
      <label>{t('pose.wardrobe.profileName')}<input type="text" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
      <button type="submit" disabled={!name.trim()}><BookmarkPlus size={15}/>{t('pose.wardrobe.saveProfile')}</button>
    </form>
    {error&&<p className="reference-error" role="alert">{t('pose.wardrobe.noStorage')}</p>}
    <div className="profile-list">
      {!rows.length&&<p className="workshop-note">{t('pose.wardrobe.empty')}</p>}
      {rows.map(row=><div key={row.id} className="profile-card">
        {edit?.id===row.id?<form onSubmit={e=>{e.preventDefault();update({...edit,kind:'rename'});}}>
          <input autoFocus maxLength={80} aria-label={t('pose.wardrobe.profileName')} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}
            onKeyDown={e=>{if(e.key==='Escape')setEdit(null);}}/>
          <button type="submit" aria-label={t('pose.confirmRename')} disabled={!edit.name.trim()}><Check size={15}/></button>
          <button type="button" aria-label={t('pose.cancelRename')} onClick={()=>setEdit(null)}><X size={15}/></button>
        </form>:remove===row.id?<div className="profile-confirm">
          <span>{t('pose.wardrobe.removePrompt',row.name)}</span>
          <button type="button" onClick={()=>setRemove('')}>{t('pose.cancel')}</button>
          <button type="button" onClick={()=>update({kind:'remove',id:row.id},'pose.wardrobe.removed')}>{t('pose.deleteAsset')}</button>
        </div>:<>
          <button type="button" className="profile-apply" aria-label={t('pose.wardrobe.apply',row.name)} title={t('pose.wardrobe.apply',row.name)}
            onClick={()=>{applyProfile(row);setName(row.name);}}>
            {row.thumbnail?<img src={row.thumbnail} alt=""/>:<UserRound size={16}/>}
            <span>{row.name}</span><ChevronRight size={13}/>
          </button>
          <button type="button" title={t('pose.wardrobe.rename')} aria-label={t('pose.wardrobe.rename')} onClick={()=>{setEdit({id:row.id,name:row.name});setRemove('');}}><Pencil size={13}/></button>
          <button type="button" title={t('pose.wardrobe.remove')} aria-label={t('pose.wardrobe.remove')} onClick={()=>{setRemove(row.id);setEdit(null);}}><Trash2 size={13}/></button>
        </>}
      </div>)}
    </div>
    <p className="workshop-note">{t('pose.wardrobe.help')}</p>
  </>;
}
export function CharacterWorkshop({engine,info,applyProfile,notify,children,busy}:Props&{children:ReactNode;busy:boolean}){
  const fit=wardrobeFit(engine.activeRig,info.appearance);
  const [page,setPage]=useState('body');
  const tabs=[...(fit==='none'?[]:['body']),...(fit==='human'||fit==='fox'?['clothes']:[]),'profile','model'];
  const current=tabs.includes(page)?page:tabs[0];
  const style=info.wardrobe??{version:1};
  const change:Change=(next,commit=true)=>engine.setWardrobe(next,commit);
  return <section className="inspector-section character-panel character-workshop" aria-label={t('pose.wardrobe.title')} aria-busy={busy}>
    <div className="section-label"><h2>{t('pose.wardrobe.title')}</h2>
      <button type="button" className="profile-link" onClick={()=>engine.setWardrobe()} disabled={busy||!info.wardrobe||!!info.motion?.active}
        title={t('pose.wardrobe.reset')} aria-label={t('pose.wardrobe.reset')}>
        <RotateCcw size={15}/>
      </button>
    </div>
    <fieldset disabled={busy||!info.ready||info.actorEditable===false||!!info.motion?.active}>
      <div className="workshop-tabs" role="group" aria-label={t('pose.wardrobe.title')}>
        {tabs.map(key=><button key={key} type="button" onClick={()=>setPage(key)} aria-pressed={current===key}>{t('pose.wardrobe.'+key+'Tab')}</button>)}
      </div>
      {current==='body'?<ShapePanel fit={fit} style={style} change={change}/>:current==='clothes'?<OutfitPanel fit={fit} style={style} change={change}/>:
        current==='profile'?<Profiles engine={engine} info={info} applyProfile={applyProfile} notify={notify}/>:<>
          {info.wardrobe&&<p className="workshop-note">{t('pose.wardrobe.modelHelp')}</p>}{children}
        </>}
    </fieldset>
  </section>;
}
