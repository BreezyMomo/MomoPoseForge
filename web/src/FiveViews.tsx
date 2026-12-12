import {useEffect,useId,useRef,useState} from 'react';
import {Camera,Copy,Lock,LockOpen,Maximize,Minus,Plus,RotateCcw,SlidersHorizontal,X} from 'lucide-react';
import {t} from './workbenchState';
import {viewName} from './productLabels';
import type {PoseEngine} from './PoseEngine';
import type {ViewSlot} from './types';
import type {CameraSettings} from './cameraState';
import './fiveViews.css';

function LiveView({engine,id,ready}:{engine:PoseEngine|null;id:string;ready:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{if(engine&&ready&&canvas.current)return engine.attachViewPreview(id,canvas.current);},[engine,id,ready]);
  return <canvas ref={canvas} aria-hidden="true"/>;
}

export function ViewProjection({engine,slot,label}:{engine:PoseEngine|null;slot:ViewSlot;label:string}){
  return <select disabled={!engine?.ready} aria-label={label} value={slot.projection??'orthographic'} onChange={e=>engine?.setViewProjection(slot.id,e.target.value as 'orthographic'|'perspective')}><option value="orthographic">{t('pose.orthographic')}</option><option value="perspective">{t('pose.perspective')}</option></select>;
}

export function FiveViews({engine,ready,slots,settings,view,onChoose,onCamera,onNotify}:{engine:PoseEngine|null;ready:boolean;slots:ViewSlot[];settings:CameraSettings;view:string;onChoose:(id:string)=>void;onCamera:()=>void;onNotify:(text:string)=>void}){
  // Editing a saved slot must not move the observer before its direction is copied.
  const [editing,setEditing]=useState(view);
  const toolbarId=useId();
  const toolbar=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const index=slots.findIndex(slot=>slot.id===editing);
  const target=slots[index],name=target&&viewName(target),zoom=target?.zoom??1;
  const locked=settings.framing.locked;
  const lockLabel=locked?t('pose.unlockViewFraming'):t('pose.lockFraming');
  const close=()=>{setEditing('');trigger.current?.focus();};
  return <section className="views-strip live-views-strip" aria-label={t('pose.viewsPreview')}>
    <div className="live-views-bar" data-editing={!!target}>
      {target?<div className="view-camera-tools" id={toolbarId} ref={toolbar} role="group" aria-label={t('pose.editViewSlot',name)}
        onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();}}}>
        <strong title={name}>{name}</strong>
        <ViewProjection engine={ready?engine:null} slot={target} label={t('pose.slotProjection',index+1)}/>
        <div className="view-zoom">
          <button disabled={!ready||zoom<=.25} aria-label={t('pose.zoomOutView',name)} onClick={()=>engine?.setViewZoom(target.id,zoom/1.2)}><Minus size={14}/></button>
          <button disabled={!ready} className="view-zoom-reset" aria-label={t('pose.resetViewZoom',name)} title={t('pose.resetViewZoom',name)} onClick={()=>engine?.setViewZoom(target.id,1)}>{Math.round(zoom*100)}%</button>
          <button disabled={!ready||zoom>=4} aria-label={t('pose.zoomInView',name)} onClick={()=>engine?.setViewZoom(target.id,zoom*1.2)}><Plus size={14}/></button>
        </div>
        <button disabled={!ready} aria-label={t('pose.copyViewDirection',name)} title={t('pose.copyViewDirection',name)} onClick={()=>{
          engine?.captureView(target.id);onNotify(t('pose.viewUpdated',name));
        }}><Copy size={14}/></button>
        <button aria-label={t('pose.closeViewTools')} title={t('pose.closeViewTools')} onClick={close}><X size={15}/></button>
      </div>:<span className="view-live-label">{t('pose.liveViews')} · {locked?t('pose.framingLocked'):t('pose.autoFit')}</span>}
      <div className="live-views-actions">
        <button disabled={!ready} aria-label={lockLabel} aria-pressed={locked} title={lockLabel} onClick={()=>engine?.setFramingLock(!locked)}>{locked?<Lock size={14}/>:<LockOpen size={14}/>}</button>
        <button disabled={!ready} aria-label={t('pose.refit')} title={t('pose.refit')} onClick={()=>engine?.reframe()}><Maximize size={14}/></button>
        <button disabled={!ready} aria-label={t('pose.resetViews')} title={t('pose.resetCamera')} onClick={()=>{engine?.resetViews();onNotify(t('pose.defaultViewsRestored'));}}><RotateCcw size={14}/></button>
        <button disabled={!ready} aria-label={t('pose.camera')} title={t('pose.camera')} onClick={onCamera}><Camera size={15}/><span>{t('pose.camera')}</span></button>
      </div>
    </div>
    <div className="live-views-grid">{slots.map(slot=>{
      const label=viewName(slot),expanded=slot.id===editing;
      return <div className={`view-card${view===slot.id?' selected':''}`} key={slot.id}>
        <button className="view-tile" disabled={!ready||settings.locked} aria-pressed={view===slot.id} aria-label={label}
          title={settings.locked?t('pose.cameraLockHelp'):label} onClick={()=>{
            setEditing(slot.id);onChoose(slot.id);
          }}>
          <span className="view-image"><LiveView engine={engine} id={slot.id} ready={ready}/></span>
          <span className="view-tile-label">{label}</span>
        </button>
        <button className="view-adjust" ref={expanded?trigger:undefined} disabled={!ready}
          aria-label={t('pose.editViewSlot',label)} title={t('pose.editViewSlot',label)}
          aria-expanded={expanded} aria-controls={expanded?toolbarId:undefined}
          onClick={()=>{
            if(expanded){close();return;}
            setEditing(slot.id);
            requestAnimationFrame(()=>toolbar.current?.querySelector('select')?.focus());
          }}><SlidersHorizontal size={13}/></button>
      </div>;
    })}</div>
  </section>;
}
