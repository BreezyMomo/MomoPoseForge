import {ShotEditor,type EditDetails} from './TimelineTools';
import {duration} from './timeline';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUpRight,Box,Camera,Check,ChevronRight,Clapperboard,CopyPlus,Download,FolderOpen,Image,Layers2,Move3D,Pencil,Trash2} from 'lucide-react';
import type {Preset,EngineInfo} from './types';
import {presetName,presetDescription} from './productLabels';
import {requireRig} from './rigs';
import {MAX_STORY_FRAMES,type Storyboard} from './storyboard';
import type {StoryAction} from './sceneSession';
import type {ExportOptions} from './files';
import {t} from './workbenchState';

const WORKSPACES=['actors','motion','scene','story','assets'] as const;
export type Workspace=typeof WORKSPACES[number];
export type StudioPaper='slate'|'sand'|'dark';

export function StudioNav({active,change}:{active:Workspace;change:(task:Workspace)=>void}){
  return <nav className="studio-nav" aria-label={t('pose.workspaces')}>
    {WORKSPACES.map(task=><button key={task} aria-pressed={task===active} onClick={()=>change(task)}>{t('pose.workspace.'+task)}</button>)}
  </nav>;
}

type StoryProps={board:Storyboard;disabled:boolean;change:(action:StoryAction,index?:number,title?:string)=>void};
const number=(i:number)=>String(i+1).padStart(2,'0');
export function StoryStrip({board,disabled,change}:StoryProps){
  const active=useRef<HTMLButtonElement>(null);
  useEffect(()=>{active.current?.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});},[board.active]);
  return <section className="story-strip" aria-label={t('pose.workspace.story')}>
    {board.frames.map((frame,index)=><button key={index} ref={board.active===index?active:null} aria-pressed={board.active===index}
      title={frame.title} disabled={disabled} onClick={()=>change('select',index)}>
      <span className="shot-image">{frame.thumbnail?<img alt="" src={frame.thumbnail}/>:<Clapperboard size={20}/>}<small>{duration(frame)/1000}s</small></span>
      <span className="shot-label">{number(index)} · {frame.title}</span></button>)}
    <button disabled={disabled||board.frames.length>=MAX_STORY_FRAMES} className="shot-add" onClick={()=>change('duplicate',-1,t('pose.shotNumber',board.frames.length+1))}>
      <span className="shot-image"><CopyPlus size={20}/></span><span>{t('pose.copyShot')}</span>
    </button>
  </section>;
}
export function StoryTools({board,disabled,change,edit,save,sheet,annotate,play,animation}:StoryProps&{animation:React.ReactNode;annotate:EditDetails;play:(time:number)=>void;edit:()=>void;save:()=>void;sheet:()=>void}){
  const {active,frames}=board,frame=frames[active],size=frames.length;
  const [title,setTitle]=useState(frame.title);
  useEffect(()=>setTitle(frame.title),[frame.title,active]);
  const copy=()=>change('duplicate',-1,t('pose.shotNumber',size+1));
  const select=(index:number)=>change('select',index);
  return <fieldset className="studio-section" disabled={disabled}>
    <div className="studio-row"><h2>{t('pose.workspace.story')}</h2><small>{active+1} / {size}</small></div>
    <div className="shot-pager">
      <button aria-label={t('pose.prevShot')} disabled={active===0} onClick={()=>select(active-1)}><ArrowLeft size={16}/></button>
      <select aria-label={t('pose.selectShot')} value={active} onChange={e=>select(Number(e.target.value))}>
        {frames.map((f,i)=><option key={i} value={i}>{number(i)} · {f.title}</option>)}
      </select>
      <button aria-label={t('pose.nextShot')} disabled={active===size-1} onClick={()=>select(active+1)}><ArrowRight size={16}/></button>
    </div>
    <label className="shot-title">{t('pose.shotTitle')}<input value={title} maxLength={80} onChange={e=>setTitle(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur();if(e.key==='Escape')setTitle(frame.title);}}
      onBlur={()=>{if(title.trim()&&title.trim()!==frame.title)change('rename',active,title.trim());else setTitle(frame.title);}}/></label>
    <ShotEditor board={board} edit={annotate} play={play}/>
    <button className="studio-action primary" disabled={size>=MAX_STORY_FRAMES} onClick={copy}><CopyPlus size={16}/>{t('pose.copyShot')}</button>
    <button className="studio-action" onClick={edit}><Move3D size={16}/>{t('pose.editShot')}</button>
    <div className="shot-order">
      <button disabled={!active} onClick={()=>change('move',active-1)}><ArrowLeft size={14}/>{t('pose.moveEarlier')}</button>
      <button disabled={active===size-1} onClick={()=>change('move',active+1)}>{t('pose.moveLater')}<ArrowRight size={14}/></button>
      <button aria-label={t('pose.deleteShot')} title={t('pose.deleteShot')} disabled={size===1} onClick={()=>change('delete')}><Trash2 size={15}/></button>
    </div>
    <p className="studio-note">{t('pose.storyHelp',MAX_STORY_FRAMES)}</p>
    <button className="studio-action" onClick={sheet}><Image size={15}/>{t('pose.storySheet')}</button>
    <p className="studio-note">{t('pose.sheetHelp')}</p>
    {animation}
    <button className="studio-action" onClick={save}><Download size={15}/>{t('pose.save')}</button>
  </fieldset>;
}

export function QuickPoses({presets,thumbs,selected,choose,library,disabled}:{
  presets:readonly Preset[];thumbs:Record<string,string>;selected:string;choose:(id:string)=>void;library:()=>void;disabled:boolean;
}){
  const picks=['wave','kneel','sit','run'];
  const items=[...new Set([...picks.map(id=>presets.find(p=>p.id===id)),...presets])].filter((p):p is Preset=>!!p).slice(0,4);
  return <section className="studio-section quick-poses">
    <div className="studio-row"><h2>{t('pose.presets')}</h2><button onClick={library}>{t('pose.panel.presets')}<ChevronRight size={14}/></button></div>
    <div className="quick-grid">{items.map(p=><button key={p.id} onClick={()=>choose(p.id)} aria-pressed={selected===p.id}
      disabled={disabled} title={presetDescription(p)}><span className="quick-image">{thumbs[p.id]?<img src={thumbs[p.id]} alt=""/>:<Move3D size={20}/>}
      {selected===p.id&&<i><Check size={12}/></i>}</span><span>{presetName(p)}</span></button>)}</div>
  </section>;
}

export function SceneTools({environment,paper,changePaper,thirds,toggleThirds,showCameras}:{
  environment:boolean;
  paper:StudioPaper;changePaper:(paper:StudioPaper)=>void;thirds:boolean;toggleThirds:()=>void;showCameras:()=>void;
}){
  return <section className="studio-section">
    {!environment&&<><h2>{t('pose.studioPaper')}</h2>
    <div role="group" className="paper-picker" aria-label={t('pose.studioPaper')}>{(['slate','sand','dark'] as const).map(value=>
      <button key={value} aria-pressed={paper===value} onClick={()=>changePaper(value)}><i data-tone={value}/>{t('pose.paper.'+value)}</button>)}</div></>}
    <label className="setting-row"><span>{t('pose.thirds')}</span><input type="checkbox" role="switch" checked={thirds} onChange={toggleThirds}/></label>
    {!environment&&<p className="studio-note">{t('pose.paperHelp')}</p>}
    <button className="studio-action" onClick={showCameras}><Camera size={16}/>{t('pose.camera')}</button>
  </section>;
}

export function DeliverySummary({info,options}:{info:EngineInfo;options:ExportOptions}){
  const actors=info.actors?.filter(a=>a.visible)??[];
  const people=actors.filter(a=>requireRig(a.rig).capabilities.openPose);
  const {width,height}=info.camera?.output??{width:768,height:1024};
  const channels=[
    options.surface&&t('pose.surface'),options.lineart&&t('pose.lineart'),
    options.guides&&actors.some(a=>requireRig(a.rig).drawingGuides)&&t('pose.guidesChannel'),
    options.skeleton&&t('pose.skeleton'),options.keypoints&&'JSON',
    options.depth&&t('pose.depth'),options.normal&&t('pose.normal'),
    (options.depth||options.normal)&&'Mask',options.sheet&&t('pose.sheetFile'),options.project&&t('pose.projectFile')
  ].filter(Boolean);
  return <div className="delivery-summary">
    <strong>{t(options.scope==='five'?'pose.allViews':'pose.currentView')} · {width} × {height}{(options.surface||options.lineart)&&' · '+t(options.transparent?'pose.alphaOn':'pose.alphaOff')}</strong>
    <span>{t('pose.visibleCount',actors.length)} · {channels.join(' / ')||t('pose.noChannels')}</span>
    {options.keypoints&&people.length>0&&<span>OpenPose · {people.map(a=>a.name).join('、')}</span>}
  </div>;
}
export function DeliveryTools({info,options,disabled,open,manage,quick,transparent}:{info:EngineInfo;options:ExportOptions;disabled:boolean;transparent:(value:boolean)=>void;
  open:(format:'images'|'model')=>void;manage:()=>void;quick:(lineart:boolean)=>void;
}){
  return <section className="studio-section">
    <div className="studio-row"><h2>{t('pose.currentView')}</h2><small>{info.camera?.output.width} × {info.camera?.output.height}</small></div>
    <button className="studio-action" disabled={disabled} onClick={()=>quick(false)}><Image size={16}/>{t('pose.surface')} PNG <ArrowUpRight size={14}/></button>
    <button className="studio-action" disabled={disabled} onClick={()=>quick(true)}><Pencil size={16}/>{t('pose.lineart')} PNG <ArrowUpRight size={14}/></button>
    <label className="setting-row"><span>{t('pose.transparent')}</span><input type="checkbox" role="switch" checked={options.transparent} onChange={e=>transparent(e.target.checked)}/></label>
    <h2>{t('pose.exportFormat')}</h2>
    <DeliverySummary info={info} options={options}/>
    <button className="studio-action primary" disabled={disabled} onClick={()=>open('images')}><Layers2 size={16}/>{t('pose.imageExport')}</button>
    <button className="studio-action" disabled={disabled} onClick={()=>open('model')}><Box size={16}/>{t('pose.modelExportTab')}</button>
    <p className="studio-note">{t('pose.activeShotExport')}</p>
    <button className="studio-action" onClick={manage}><FolderOpen size={16}/>{t('pose.manageAssets')}</button>
  </section>;
}
