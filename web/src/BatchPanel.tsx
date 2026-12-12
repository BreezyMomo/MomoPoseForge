import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Clapperboard,Download,FileArchive,Grid2X2,Layers,ScanLine,X} from 'lucide-react';
import {batchText,type BatchMessage} from './batchMessages';
import {BATCH_MODES,BatchError,batchDefaults,EDGE_LIMITS,FRAME_RATES,planBatch,type BatchMode,type BatchOptions} from './batchPlan';
import {createBatchArchive,type BatchProgress,type RenderBatchFrame} from './batchExport';
import {download,safeName} from './files';
import type {Storyboard} from './storyboard';
import {useLanguage} from './workbenchState';
import {exportAnimation,planAnimation} from './animatedStoryboard';
import './batchPanel.css';

export type RunBatch=(job:(render:RenderBatchFrame,signal:AbortSignal)=>Promise<void>)=>Promise<void>;
type Props={board:Storyboard;disabled:boolean;run:RunBatch;notify:(m:string)=>void};
const icons={shots:Layers,sequence:Clapperboard,atlas:Grid2X2,ai:ScanLine};

export function BatchPanel(props:Props){
  const t=batchText(useLanguage()),[mode,setMode]=useState<BatchMode>();
  return <section className="studio-section batch-panel">
    <div className="studio-row"><h2>{t('batch')}</h2><small>ZIP</small></div>
    <div className="batch-shortcuts">{BATCH_MODES.map(key=>{
      const Icon=icons[key];
      return <button key={key} type="button" disabled={props.disabled} className="studio-action"
        aria-haspopup="dialog" title={t(`${key}Help`)} onClick={()=>setMode(key)}><Icon size={18}/>{t(key)}</button>;
    })}</div>
    {mode&&createPortal(<BatchDialog {...props} mode={mode} close={()=>setMode(undefined)}/>,document.body)}
  </section>;
}

export function AnimationButton(props:Props){
  const t=batchText(useLanguage()),[open,setOpen]=useState(false);
  return <>
    <button className="studio-action export-animation" aria-haspopup="dialog" disabled={props.disabled} onClick={()=>setOpen(true)}>
      <Clapperboard size={15}/>{t('animation')}
    </button>
    {open&&createPortal(<BatchDialog {...props} mode="sequence" animated close={()=>setOpen(false)}/>,document.body)}
  </>;
}

function BatchDialog({board,disabled,run,notify,mode,animated=false,close}:Props&{mode:BatchMode;animated?:boolean;close:()=>void}){
  const t=batchText(useLanguage()),dialog=useRef<HTMLDialogElement>(null),controller=useRef<AbortController|null>(null);
  const [options,setOptions]=useState<BatchOptions>(()=>({
    ...batchDefaults(mode,board.frames.length),...animated?{fps:8 as const,transparent:false}:{},
  }));
  const [captions,setCaptions]=useState(true);
  const [progress,setProgress]=useState<BatchProgress>(),[stopping,setStopping]=useState(false),[error,setError]=useState<BatchMessage>();
  const busy=!!progress;
  useEffect(()=>{
    dialog.current?.showModal();
    return ()=>controller.current?.abort();
  },[]);
  const summary=useMemo(()=>{
    try{
      const animation=animated?planAnimation(board,options):undefined;
      const plan=animation??planBatch(board,options);
      const sizes=[...new Set(plan.samples.map(s=>s.width+' × '+s.height))];
      return {plan,sizes,animation};
    }catch(e){return {issue:e instanceof BatchError?e.issue:'invalid' as const};}
  },[board,options,animated]);
  const change=(patch:Partial<BatchOptions>)=>{setError(undefined);setOptions({...options,...patch});};
  const stop=()=>{
    if(controller.current){setStopping(true);controller.current.abort();}
    else close();
  };
  const start=async()=>{
    if(disabled||controller.current||!summary.plan)return;
    const local=new AbortController();controller.current=local;
    setError(undefined);setStopping(false);setProgress({phase:'render',done:0,total:summary.plan.samples.length});
    let blob:Blob|undefined;
    try{
      await run(async(render,signal)=>{
        const abort=()=>local.abort();
        if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
        try{
          blob=animated?await exportAnimation(board,options,captions,render,local.signal,setProgress)
            :await createBatchArchive(board,options,render,local.signal,setProgress);
        }
        catch(e){
          if(local.signal.aborted)return;
          if(e instanceof BatchError)setError(e.issue);
          else{setError('failed');throw e;}
        }finally{signal.removeEventListener('abort',abort);}
      });
      if(local.signal.aborted){setError('cancelled');return;}
      if(blob){
        download(blob,safeName(board.frames[board.active].scene.name)+(animated?'-story.png':'-'+mode+'.zip'));
        close();notify(t(animated?'animationSaved':'saved'));
      }
    }catch{setError(local.signal.aborted?'cancelled':'failed');}
    finally{controller.current=null;setProgress(undefined);setStopping(false);}
  };
  const {plan,sizes,issue,animation}=summary;
  const labels=board.frames.map((shot,index)=><option key={index} value={index}>
    {String(index+1).padStart(2,'0')} · {shot.title}
  </option>);
  return <dialog className="batch-dialog" ref={dialog} aria-labelledby="batch-heading" onCancel={e=>{e.preventDefault();stop();}}>
    <div className="dialog-header">
      <div><span className="dialog-eyebrow">{t('batch')}</span><h2 id="batch-heading">{t(animated?'animation':mode)}</h2></div>
      <button className="icon-button" onClick={stop} disabled={busy} aria-label={t('close')}><X size={18}/></button>
    </div>
    <div className="batch-scroll">
      <p className="dialog-description">{t(animated?'animationHelp':`${mode}Help`)}</p>
      <fieldset className="batch-controls" disabled={busy||disabled}>
        <label>{t('first')}<select value={options.first} onChange={e=>change({first:+e.target.value,last:Math.max(options.last,+e.target.value)})}>{labels}</select></label>
        <label>{t('last')}<select value={options.last} onChange={e=>change({last:+e.target.value,first:Math.min(options.first,+e.target.value)})}>{labels}</select></label>
        {mode!=='shots'&&<label>{t('sample')}<select value={options.fps} onChange={e=>change({fps:+e.target.value as BatchOptions['fps']})}>
          {(animated||mode!=='sequence')&&<option value={0}>{t('perShot')}</option>}
          {FRAME_RATES.map(fps=><option key={fps} value={fps}>{fps} FPS</option>)}
        </select></label>}
        <label>{t('resolution')}<select value={options.edge} onChange={e=>change({edge:+e.target.value as BatchOptions['edge']})}>
          {EDGE_LIMITS.map(edge=><option key={edge} value={edge}>{edge?t('cap',edge):t('native')}</option>)}
        </select></label>
        {mode!=='ai'&&<label>{t('image')}<select value={options.image} onChange={e=>change({image:e.target.value as BatchOptions['image']})}>
          <option value="surface">{t('surface')}</option><option value="lineart">{t('lineart')}</option>
          {mode==='shots'&&<option value="both">{t('both')}</option>}
        </select></label>}
        {(mode==='shots'||mode==='sequence')&&<label className="batch-alpha">
          <input type="checkbox" checked={options.transparent} onChange={e=>change({transparent:e.target.checked})}/>{t('transparent')}
        </label>}
        {animated&&<label className="batch-alpha">
          <input type="checkbox" checked={captions} onChange={e=>{setCaptions(e.target.checked);setError(undefined);}}/>{t('caption')}
        </label>}
      </fieldset>
      <p className="batch-hint">{t('framing')}</p>
      {plan&&<div className="batch-summary" aria-live="polite">
        {animation?<><strong>{t('animationSummary',(plan.end-plan.start)/1000,animation.width,animation.height)}</strong>
        <span>{t('animationHint')}</span></>:<><strong>{t('summary',plan.samples.length,plan.images,(plan.end-plan.start)/1000)} · {sizes.length===1?sizes[0]+' px':t('mixed',sizes.length)}</strong>
        <span>{t('manifest')}</span></>}
      </div>}
      <p className="batch-hint">{t('limits')}</p>
      {(issue||error)&&<p className="batch-warning" role="alert">{t((issue??error)!)}</p>}
    </div>
    <div className="batch-footer">
      {progress?<><div role="status">
        {stopping?t('stopping'):t(progress.phase,progress.done,progress.total)}
        <progress value={progress.phase==='render'?.9*progress.done/progress.total:.9+progress.done/1000} max={1}/>
      </div><button className="studio-action" onClick={stop} disabled={stopping}>{t('cancel')}</button></>:<>
        <span>{animated?<><Clapperboard size={16}/> APNG</>:<><FileArchive size={16}/> ZIP</>}</span>
        <button className="primary-button momo-button" data-variant="primary" disabled={disabled||!!issue} onClick={()=>void start()}>
          <Download size={16}/>{t(animated?'animate':'start')}
        </button>
      </>}
    </div>
  </dialog>;
}
