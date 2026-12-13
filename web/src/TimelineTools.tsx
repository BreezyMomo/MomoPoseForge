import {useEffect,useRef,useState} from 'react';
import {Captions,ChevronDown,ChevronLeft,ChevronRight,Clock3,Diamond,Film,LoaderCircle,MessageSquareText,NotebookPen,Pause,Play,Quote,Repeat2,RotateCcw,Trash2,X} from 'lucide-react';
import type {Storyboard,StoryFrame} from './storyboard';
import type {PoseEngine} from './PoseEngine';
import {parseDocument} from './files';
import {duration,locate,MAX_POSE_KEYS,retime,shotStarts,timeLabel,totalDuration,track,TRANSITIONS,writeKeys,type ShotDetails,type Transition} from './timeline';
import {TimelineRenderer} from './TimelineRenderer';
import {t} from './workbenchState';
import './timeline.css';

export type EditDetails=(data:ShotDetails)=>boolean;
type Field='dialogue'|'narration'|'notes';
function TextField({frame,field,edit}:{frame:StoryFrame;field:Field;edit:EditDetails}){
  const value=frame[field]??'';
  const [text,setText]=useState(value);
  useEffect(()=>setText(value),[value]);
  return <label className="script-field" data-field={field}>
    {field==='notes'?<span><NotebookPen size={16}/>{t('pose.time.notes')}</span>:<Quote size={16}/>}
    <textarea aria-label={t('pose.time.'+field)} rows={2} value={text} maxLength={field==='notes'?2000:600} placeholder={field==='notes'?t('pose.time.notesHelp'):t('pose.time.'+field)}
      onChange={e=>setText(e.target.value)} onKeyDown={e=>{
        if(e.key==='Escape')setText(value);
        if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))e.currentTarget.blur();
      }} onBlur={()=>{if(text!==value&&!edit({[field]:text}))setText(value);}}/>
  </label>;
}
function Seconds({value,max,min=0,change,label}:{value:number;max:number;min?:number;change:(ms:number)=>boolean;label:string}){
  const [seconds,set]=useState(String(value/1000));
  useEffect(()=>set(String(value/1000)),[value]);
  return <input aria-label={label} type="number" step=".1" min={min/1000} max={max/1000} value={seconds} onChange={e=>set(e.target.value)}
    onBlur={()=>{
      const ms=Math.round(Number(seconds)*1000);
      if(!seconds.trim()||!Number.isFinite(ms)||ms<min||ms>max||ms===value||!change(ms))set(String(value/1000));
      else set(String(ms/1000));
    }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
}
function Interpolation({value,change,label}:{value:Transition;change:(mode:Transition)=>void;label:string}){
  return <select aria-label={label} value={value} onChange={e=>change(e.target.value as Transition)}>
    {TRANSITIONS.map(mode=><option key={mode} value={mode}>{t('pose.time.'+mode)}</option>)}
  </select>;
}
export function ShotEditor({board,edit}:{board:Storyboard;edit:EditDetails}){
  const frame=board.frames[board.active];
  return <>
    <div className="timing-grid">
      <label>{t('pose.shotDuration')}<span><Clock3 size={14}/><Seconds value={duration(frame)} min={100} max={60000} change={ms=>edit(retime(frame,ms))} label={t('pose.time.duration')}/><small>{t('pose.shotSeconds')}</small></span></label>
      <label>{t('pose.time.transition')}<span><Interpolation label={t('pose.time.transition')} value={frame.transition??'cut'} change={transition=>edit({transition})}/><ChevronDown size={14}/></span></label>
    </div>
    {frame.keys?.length?<p className="studio-note">{t('pose.time.retime')}</p>:null}
    {frame.transition&&frame.transition!=='cut'&&<p className="studio-note">{t(board.active+1===board.frames.length?'pose.time.lastShot':'pose.time.transitionHint')}</p>}
  </>;
}

export function ShotScript({frame,edit}:{frame:StoryFrame;edit:EditDetails}){
  const [field,setField]=useState<'dialogue'|'narration'>(()=>frame.narration&&!frame.dialogue?'narration':'dialogue');
  return <section className="shot-script studio-section">
    <h2><MessageSquareText size={17}/>{t('pose.time.script')}</h2>
    <div className="script-switch" role="group" aria-label={t('pose.time.script')}>
      {(['dialogue','narration'] as const).map(key=><button key={key} type="button" aria-pressed={field===key}
        data-filled={!!frame[key]?.trim()} onClick={()=>setField(key)}>{t('pose.time.'+key)}</button>)}
    </div>
    <TextField key={field} frame={frame} field={field} edit={edit}/>
    <TextField frame={frame} field="notes" edit={edit}/>
  </section>;
}

type KeyProps={board:Storyboard;engine:PoseEngine;edit:EditDetails;play:(ms:number)=>void;
  disabled:boolean;notify:(s:string)=>void;selected:string;select:(id:string)=>void};
export function KeyEditor({board,engine,edit,play,disabled,notify,selected,select}:KeyProps){
  const [time,setTime]=useState(0),[ease,setEase]=useState<Transition>('smooth');
  const frame=board.frames[board.active],end=duration(frame),start=shotStarts(board)[board.active];
  useEffect(()=>setTime(t=>Math.min(t,end)),[end]);
  const actors=frame.scene.actors,actor=actors.find(a=>a.id===selected)??actors[0];
  const keys=frame.keys??[],current=track(frame,actor).find(k=>k.timeMs===time);
  const dormant=keys.filter(k=>k.actorId===actor.id).length-track(frame,actor).length;
  const locked=actor.locked||!actor.visible;
  const record=(all:boolean)=>{
    const list=all?actors.filter(a=>!a.locked&&a.visible):[actor];
    if(!list.length)return;
    const next=writeKeys(frame,list,time,current?.ease??ease);
    if(next.length>MAX_POSE_KEYS){notify(t('pose.time.limit',MAX_POSE_KEYS));return;}
    if(edit({keys:next}))notify(t('pose.time.keyCount',list.length));
  };
  const restore=()=>{
    if(!current||locked||engine.sceneSnapshot().activeActor!==actor.id)return;
    try{
      const live=engine.snapshot();
      const pose=parseDocument(JSON.stringify(current.pose),engine.rest,engine.activeRig);
      engine.apply({...live,...pose,name:live.name,views:live.views},true,false,false,false,false);
      engine.commit();
    }catch(e){notify((e as Error).message);}
  };
  const move=(ms:number)=>{
    if(track(frame,actor).some(k=>k.timeMs===ms)){notify(t('pose.time.keyConflict'));return false;}
    if(!edit({keys:keys.map(k=>k===current?{...k,timeMs:ms}:k)}))return false;
    setTime(ms);return true;
  };
  return <details className="pose-timeline">
    <summary><Diamond size={14}/>{t('pose.time.timeline')}<span>{keys.length} · {timeLabel(end)}</span></summary>
    <fieldset disabled={disabled}>
      <div className="timeline-track-head">
        <span>{t('pose.time.position')}</span><Seconds value={time} max={end} label={t('pose.time.position')} change={v=>{setTime(v);return true;}}/>
        <button className="timeline-icon" aria-label={t('pose.time.playShot')} title={t('pose.time.playShot')} onClick={()=>play(start)}><Play size={15}/></button>
      </div>
      <div className="track-rows">
        <input className="key-cursor" type="range" min={0} max={end} step={10} value={time}
          aria-label={t('pose.time.seek')} onChange={e=>setTime(Number(e.target.value))}/>
        {actors.map((a,i)=><div key={a.id} className="key-track">
          <button type="button" title={a.name} className="track-name" aria-pressed={a.id===actor.id} onClick={()=>select(a.id)}>{String(i+1).padStart(2,'0')} · {a.name}</button>
          <div className="key-rule">
            <i style={{left:time/end*100+'%'}}/>
            {track(frame,a).map(k=><button key={k.timeMs} type="button" className="key-marker"
              style={{left:k.timeMs/end*100+'%'}} title={a.name+' · '+timeLabel(k.timeMs)} aria-label={t('pose.time.keySelect',a.name,timeLabel(k.timeMs))}
              aria-pressed={k===current} onClick={()=>{select(a.id);setTime(k.timeMs);}}><Diamond size={13}/></button>)}
          </div>
        </div>)}
      </div>
      <div className="key-buttons">
        <button className="studio-action primary" disabled={locked} onClick={()=>record(false)}><Diamond size={13}/>{t(current?'pose.time.replace':'pose.time.record')}</button>
        <button className="studio-action" title={t('pose.time.castHint',MAX_POSE_KEYS)} disabled={actors.every(a=>a.locked||!a.visible)} onClick={()=>record(true)}>{t('pose.time.recordAll')}</button>
      </div>
      <div className="timing-grid">
        <label>{t('pose.time.keyEase')}<Interpolation label={t('pose.time.keyEase')} value={current?.ease??ease} change={value=>{
          setEase(value);if(current)edit({keys:keys.map(k=>k===current?{...k,ease:value}:k)});
        }}/></label>
        {current&&<label>{t('pose.time.keyMove')}<Seconds label={t('pose.time.keyMove')} value={current.timeMs} max={end} change={move}/></label>}
      </div>
      {current&&<div className="key-buttons">
        <button className="studio-action" onClick={restore} disabled={locked}>{t('pose.time.keyLoad')}</button>
        <button className="timeline-icon" aria-label={t('pose.time.keyDelete')} title={t('pose.time.keyDelete')} onClick={()=>edit({keys:keys.filter(k=>k!==current)})}><Trash2 size={15}/></button>
      </div>}
      <p className="studio-note">{t('pose.time.keyHelp')}</p>
      {dormant>0&&<p className="studio-note">{t('pose.time.dormant',dormant)}</p>}
    </fieldset>
  </details>;
}

export function StoryPlayer({board,initial,close}:{board:Storyboard;initial:number;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const [playing,setPlaying]=useState(true),[captions,setCaptions]=useState(true),[loop,setLoop]=useState(false),[speed,setSpeed]=useState(1);
  const [time,setTime]=useState(initial),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const clock=useRef({time:initial,playing:true,loop:false,speed:1,version:0});
  const length=totalDuration(board),starts=shotStarts(board),{frame,index}=locate(board,time);
  const output=frame.scene.camera?.output;
  const aspect=output?output.width/output.height:1;
  const seek=(ms:number)=>{
    const next=Math.max(0,Math.min(ms,length));
    clock.current.time=next;clock.current.version++;setTime(next);
  };
  const toggle=()=>{
    if(clock.current.time>=length)seek(0);
    clock.current.playing=!clock.current.playing;setPlaying(clock.current.playing);
  };
  useEffect(()=>{
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>('.toggle-play')?.focus();
    const renderer=new TimelineRenderer(board),cancel=new AbortController(),state=clock.current;
    let raf=0,last=0,previous=-1,previousIndex=-1;
    const tick=async(now:number)=>{
      if(cancel.signal.aborted)return;
      const dt=last?Math.max(0,now-last):0;
      last=now;
      if(state.playing){
        state.time+=dt*state.speed;
        if(state.time>=length){
          if(state.loop)state.time%=length;
          else{state.time=length;state.playing=false;setPlaying(false);}
        }
      }
      const ms=state.time,version=state.version;
      const {frame,index}=locate(board,ms);
      if(previous!==ms){
        const moving=!!frame.keys?.length||!!frame.transition&&frame.transition!=='cut';
        if(index!==previousIndex||moving){
          try{
            const engine=await renderer.render(ms,cancel.signal);
            if(cancel.signal.aborted)return;
            if(state.version===version&&canvas.current){
              const {width,height}=engine.cameraState.output;
              const factor=Math.min(1,960/Math.max(width,height));
              const w=Math.round(width*factor),h=Math.round(height*factor);
              const image=engine.renderCurrent(w,h,'surface');
              const surface=canvas.current;
              if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
              surface.getContext('2d')!.drawImage(image,0,0);
              setLoading(false);
              if(previousIndex!==index)last=performance.now();
              previousIndex=index;
            }
          }catch(e){
            if(!cancel.signal.aborted){setLoading(false);setPlaying(false);setError((e as Error).message);}
            return;
          }
        }
        if(state.version===version){previous=ms;setTime(ms);}
      }
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
    return ()=>{cancel.abort();cancelAnimationFrame(raf);renderer.dispose();};
  },[board,length]);
  return <dialog className="story-player" ref={dialog} aria-label={t('pose.time.preview')} onCancel={e=>{e.preventDefault();close();}}
    onKeyDown={e=>{if((e.target as HTMLElement).closest('input,select'))return;
      if(e.code==='Space'&&(e.target as HTMLElement).closest('button'))return;
      if(e.code==='Space'){e.preventDefault();toggle();}
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(time+(e.key==='ArrowLeft'?-100:100));}
    }}>
    <header><Film size={17}/><strong>{String(index+1).padStart(2,'0')} · {frame.title}</strong>
      <button className="timeline-icon" aria-label={t('pose.time.close')} onClick={close}><X size={17}/></button>
    </header>
    <div className="screen">
      <div className="screen-frame" style={{aspectRatio:aspect,width:'min(100cqw, '+(100*aspect)+'cqh)'}}>
        <canvas ref={canvas}/>
        {!error&&!loading&&captions&&<div className="captions">
          {frame.narration&&<em>{frame.narration}</em>}{frame.dialogue&&<b>{frame.dialogue}</b>}
        </div>}
      </div>
      {loading&&<LoaderCircle size={24} className="spin"/>}
      {error&&<div role="alert">{t('pose.time.failed')} · {error}</div>}
    </div>
    <div className="player-controls">
      <div className="player-ruler">{board.frames.map((f,i)=><button key={i} onClick={()=>seek(starts[i])} style={{flexGrow:duration(f)}}
        title={f.title} aria-label={String(i+1)+' · '+f.title} aria-current={i===index}>{String(i+1).padStart(2,'0')} · {f.title}</button>)}</div>
      <input type="range" aria-label={t('pose.time.seek')} min="0" max={length} step="1" value={Math.round(time)} onChange={e=>seek(Number(e.target.value))}/>
      <div className="player-transport">
        <button aria-label={t('pose.time.start')} title={t('pose.time.start')} onClick={()=>seek(0)}><RotateCcw size={16}/></button>
        <button aria-label={t('pose.prevShot')} disabled={!index} onClick={()=>seek(starts[index-1])}><ChevronLeft size={18}/></button>
        <button className="toggle-play" aria-label={t('pose.time.playPause')} disabled={!!error} onClick={toggle}>{playing?<Pause size={17}/>:<Play size={17}/>}</button>
        <button aria-label={t('pose.nextShot')} disabled={index===board.frames.length-1} onClick={()=>seek(starts[index+1])}><ChevronRight size={18}/></button>
        <output>{timeLabel(time)} / {timeLabel(length)}</output>
        <button aria-label={t('pose.time.captions')} title={t('pose.time.captions')} aria-pressed={captions} onClick={()=>setCaptions(!captions)}><Captions size={17}/></button>
        <button aria-label={t('pose.time.repeat')} title={t('pose.time.repeat')} aria-pressed={loop} onClick={()=>{clock.current.loop=!loop;setLoop(!loop);}}><Repeat2 size={16}/></button>
        <select aria-label={t('pose.time.speed')} value={speed} onChange={e=>{clock.current.speed=Number(e.target.value);setSpeed(clock.current.speed);}}>
          {[.25,.5,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}
        </select>
      </div>
    </div>
  </dialog>;
}
