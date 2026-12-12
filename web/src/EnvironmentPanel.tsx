import {useEffect,useRef,useState} from 'react';
import {ChevronRight,RotateCcw,SunMedium} from 'lucide-react';
import type {PoseEngine} from './PoseEngine';
import {defaultEnvironment,LIGHT_RANGES,MOODS,SETS,type LightParameter,type Mood,type SceneEnvironment,type SetName} from './sceneEnvironment';
import {MAX_PROPS} from './sceneProps';
import {t} from './workbenchState';
import './sceneWorkshop.css';

/** Listen for the native change event, so a color picker creates one undo step. */
export function SceneColor({value,label,change}:{value:string;label:string;change:(value:string)=>void}){
  const input=useRef<HTMLInputElement>(null),notify=useRef(change);
  notify.current=change;
  useEffect(()=>{
    const node=input.current!;
    const commit=()=>notify.current(node.value);
    node.addEventListener('change',commit);
    return()=>node.removeEventListener('change',commit);
  },[]);
  useEffect(()=>{if(input.current)input.current.value=value;},[value]);
  return <label className="scene-color"><input ref={input} type="color" defaultValue={value} aria-label={label}/><span>{label}</span></label>;
}

function SetSketch({name}:{name:SetName}){
  const env=MOODS[SETS[name].mood];
  return <svg aria-hidden="true" viewBox="0 0 96 48" style={{background:'linear-gradient('+env.sky+', '+env.horizon+')'}}>
    <path fill={env.floor} d="M0 36h96v12H0z"/>
    {name==='classroom'?<>
      <path fill="#8c6544" d="M22 6h52v24H22z"/><path fill="#365e56" d="M24 8h48v20H24z"/>
      <path stroke="#ccddcc" fill="none" d="M30 21l5-9 5 9z M48 15h14m-14 4h7"/>
      <g fill="#956644">{[5,38,71].map(x=><path key={x} transform={'translate('+x+' 0)'} d="M0 32h20v3H18v8h-2v-8H4v8H2v-8H0z"/>)}</g>
    </>:name==='lounge'?<>
      <path fill="#654436" d="M21 33h58v6H21zM10 37h9v2h-9z"/><path stroke="#76524b" d="M14 13v24"/>
      <path fill="#ffdfa7" d="M10 8h8l4 10H6z"/><rect x="26" y="16" width="48" height="20" rx="4" fill="#345663"/>
      <path fill="#668795" d="M21 24h7v5h44v-5h7v12H21z"/><path stroke="#ccdfd5" strokeWidth="4" d="M29 28h20m2 0h20"/>
      <path fill="#e9b181" d="M18 40h64l7 4H11z"/>
    </>:name==='station'?<>
      <path fill="#ffe5af" d="M10 7h9v8h-9z"/><path stroke="#282c3a" strokeWidth="2" d="M14.5 15v25M9 7h11m57 9v24"/>
      <path fill="#30526d" d="M69 8h16v13H69z"/><path stroke="#c6dae5" strokeWidth="2" d="M72 13h10m-10 4h5"/>
      <path fill="#b67353" d="M22 30h40v4h-4v6h-2v-6H28v6h-2v-6h-4z"/><rect x="60" y="31" width="10" height="12" rx="2" fill="#d69765"/>
    </>:<>
      <path fill="none" stroke="#b68d72" strokeWidth="5" d="M22 38V21a15 15 0 0 1 30 0v17"/>
      <path stroke="#6c493a" strokeWidth="4" d="M71 17v23"/>
      <circle cx="71" cy="16" r="13" fill="#547650"/><circle cx="80" cy="21" r="9" fill="#729763"/><circle cx="62" cy="20" r="8" fill="#638859"/>
      <path fill="#875e45" d="M8 31h34v4h-4v6h-2v-6H14v6h-2v-6H8z"/>
    </>}
  </svg>;
}

function LightRange({param,engine}:{param:LightParameter;engine:PoseEngine}){
  const [min,max,step]=LIGHT_RANGES[param],initial=(engine.environment??defaultEnvironment())[param];
  const [value,setValue]=useState(initial);
  const dragging=useRef(false);
  useEffect(()=>{setValue(initial);},[initial]);
  const finish=()=>{if(dragging.current){dragging.current=false;engine.commit();}};
  const label=t('pose.scene.'+param);
  return <label className="scene-light-range">
    <span>{label}</span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
      onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);dragging.current=true;}}
      onChange={event=>{
        const next=event.target.valueAsNumber;
        setValue(next);
        engine.setEnvironment({...engine.environment??defaultEnvironment(),[param]:next},!dragging.current);
      }}
      onPointerUp={finish} onLostPointerCapture={finish} onBlur={finish}/>
    <output>{step===1?value+'°':value.toFixed(1)}</output>
  </label>;
}

export function EnvironmentPanel({engine,disabled,notify}:{engine:PoseEngine|null;disabled:boolean;notify:(m:string)=>void}){
  const environment=engine?.environment,visible=environment??defaultEnvironment();
  const change=(patch:Partial<SceneEnvironment>)=>engine?.setEnvironment({...engine.environment??defaultEnvironment(),...patch});
  const add=(name:SetName)=>{
    if(!engine)return;
    if(engine.addSceneSet(name))notify(t('pose.scene.added',t('pose.scene.'+name)));
    else notify(t('pose.scene.noSpace',SETS[name].items.length,MAX_PROPS-engine.props.length));
  };
  return <fieldset className="scene-workshop" disabled={disabled||!engine?.ready}>
    <section className="inspector-section">
      <div className="section-label"><h2>{t('pose.scene.workshop')}</h2></div>
      <div className="scene-sets">{(Object.keys(SETS) as SetName[]).map(name=>{
        const title=t('pose.scene.'+name),count=SETS[name].items.length,label=t('pose.scene.setAdd',title,count);
        return <button type="button" key={name} title={label} aria-label={label} onClick={()=>add(name)}>
          <SetSketch name={name}/><span>{title}</span>
        </button>;
      })}</div>
      <p className="field-help">{t('pose.scene.setHelp')}</p>
    </section>
    <section className="inspector-section">
      <div className="section-label"><h2>{t('pose.scene.light')}</h2>
        <button className="scene-reset" type="button" disabled={!environment} aria-label={t('pose.scene.reset')} title={t('pose.scene.reset')} onClick={()=>engine?.setEnvironment()}><RotateCcw size={14}/></button>
      </div>
      <div className="scene-moods">{(Object.keys(MOODS) as Mood[]).map(mood=>{
        const preset=MOODS[mood],active=environment&&Object.entries(preset).every(([key,v])=>environment[key as keyof SceneEnvironment]===v);
        return <button type="button" key={mood} aria-pressed={!!active} onClick={()=>engine?.setEnvironment(preset)}>
          <span className="scene-sky" style={{background:'linear-gradient('+preset.sky+', '+preset.horizon+' 70%, '+preset.floor+' 71%)'}}>
            <SunMedium size={14} style={{color:preset.keyColor}}/>
          </span>
          {t('pose.scene.'+mood)}
        </button>;
      })}</div>
      <details className="scene-adjust">
        <summary><ChevronRight size={14}/>{t('pose.scene.fine')}</summary>
        {engine&&(Object.keys(LIGHT_RANGES) as LightParameter[]).map(k=><LightRange key={k} param={k} engine={engine}/>)}
        <div className="scene-switches">
          {(['showFloor','shadows'] as const).map(key=><label key={key}>
            <input type="checkbox" checked={visible[key]} onChange={e=>change({[key]:e.target.checked})}/>{t('pose.scene.'+key)}
          </label>)}
        </div>
        <div className="scene-swatches">{(['keyColor','fillColor','sky','horizon','floor'] as const).map(key=>
          <SceneColor key={key} value={visible[key]} label={t('pose.scene.'+key)} change={color=>change({[key]:color})}/>
        )}</div>
      </details>
      {!!environment&&<p className="field-help">{t('pose.scene.reminder')}</p>}
    </section>
  </fieldset>;
}
