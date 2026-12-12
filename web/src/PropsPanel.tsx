import {partName,propName,anchorName} from './productLabels';
import {t} from './workbenchState';
import {useEffect,useRef,useState} from 'react';
import {WorkbenchNumberInput} from '@momo/workbench/react';
import {Box,Copy,Eye,EyeOff,Plus,RotateCcw,Trash2} from 'lucide-react';
import type {PoseEngine} from './PoseEngine';
import {END_EFFECTORS,type Effector,type EngineInfo,type Vec3} from './types';
import {MAX_PROPS,newSceneProp,PROP_COLORS,propAnchors,type PropKind,type SceneProp} from './sceneProps';
import {SceneColor} from './EnvironmentPanel';

const groups={
  furniture:['chair','table','bench','sofa','shelf','lamp'],
  shapes:['box','bar','sphere','drum','steps','column'],
  interior:['board','clock','books','pot','window','rug'],
  outdoors:['fence','sign','tree','lantern','case','arch'],
} satisfies Record<string,PropKind[]>;
type Group=keyof typeof groups;

function PropNumber({label,value,min,max,step=.01,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void}){
  return <label className="prop-number"><span>{label}</span><WorkbenchNumberInput label={label} min={min} max={max} step={step} value={value} onValueCommit={onChange}/></label>;
}

export function PropsPanel({engine,info,onNotify}:{engine:PoseEngine|null;info:EngineInfo;onNotify:(message:string)=>void}){
  const props=info.props??[],[selected,setSelected]=useState(''),[anchorId,setAnchorId]=useState('center'),[end,setEnd]=useState<Effector>('LeftHand');
  const [category,setCategory]=useState<Group>('furniture'),list=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!selected||!list.current)return;
    const row=list.current.querySelector<HTMLElement>('.selected');
    if(row&&(row.offsetTop<list.current.scrollTop||row.offsetTop+row.offsetHeight>list.current.scrollTop+list.current.clientHeight))list.current.scrollTop=row.offsetTop;
  },[selected]);
  const prop=props.find(p=>p.id===selected)??props[0],anchors=prop?propAnchors(prop):[],anchor=anchors.find(a=>a.id===anchorId)??anchors[0];
  useEffect(()=>{if(END_EFFECTORS.includes(info.selected as Effector))setEnd(info.selected as Effector);},[info.selected]);
  const act=(action:()=>void)=>{try{action();}catch(e){onNotify((e as Error).message);}};
  const change=(patch:Partial<Pick<SceneProp,'position'|'size'|'yaw'|'visible'|'color'>>)=>{if(prop)act(()=>engine?.changeProp(prop.id,patch));};
  const vector=(field:'position'|'size',axis:number,value:number)=>{if(!prop)return;const next=[...prop[field]] as Vec3;next[axis]=value;change({[field]:next});};
  return <>
    <section className="inspector-section props-panel"><div className="section-label"><h2>{t('pose.sceneProps')}</h2><span>{props.length} / {MAX_PROPS}</span></div>
      <div className="scene-categories">{(Object.keys(groups) as Group[]).map(k=><button key={k} aria-pressed={category===k} onClick={()=>setCategory(k)}>{t('pose.scene.'+k)}</button>)}</div>
      <div className="prop-add">{groups[category].map(kind=><button key={kind} aria-label={t('pose.scene.addProp',propName(kind))} disabled={!info.ready||props.length>=MAX_PROPS} onClick={()=>act(()=>{const id=engine?.addProp(kind);if(id)setSelected(id);})}><Plus size={12}/>{propName(kind)}</button>)}</div>
      <div className="prop-list" aria-label={t('pose.sceneProps')} ref={list}>{props.map((p,i)=>{
        const label=propName(p.kind)+' '+(i+1),toggle=t(p.visible?'pose.scene.hideProp':'pose.scene.showProp',label);
        return <div className={p.id===prop?.id?'selected':''} key={p.id}>
          <button aria-pressed={p.id===prop?.id} onClick={()=>setSelected(p.id)}><Box size={14} fill={p.color??PROP_COLORS[p.kind]}/>{label}</button>
          <button aria-label={toggle} title={toggle} onClick={()=>act(()=>engine?.changeProp(p.id,{visible:!p.visible}))}>{p.visible?<Eye size={14}/>:<EyeOff size={14}/>}</button>
          <button aria-label={t('pose.scene.copyProp',label)} title={t('pose.scene.copyProp',label)} disabled={props.length>=MAX_PROPS} onClick={()=>act(()=>{const id=engine?.duplicateProp(p.id);if(id)setSelected(id);})}><Copy size={14}/></button>
          <button aria-label={t('pose.scene.removeProp',label)} title={t('pose.scene.removeProp',label)} onClick={()=>act(()=>engine?.removeProp(p.id))}><Trash2 size={14}/></button>
        </div>;
      })}</div>
      {!props.length&&<p className="field-help">{t('pose.propsIntro')}</p>}
    </section>
    {prop&&<>
      <section className="inspector-section props-panel"><div className="section-label"><h2>{propName(prop.kind)}{t('pose.settings')}</h2><span>{t('pose.metresDegrees')}</span></div>
        <p className="field-help">{t('pose.propOriginHelp')}</p>
        <div className="prop-fields">{['X','Y','Z'].map((axis,i)=><PropNumber key={`position-${prop.id}-${i}`} label={t('pose.positionAxis',axis)} value={prop.position[i]} min={-5} max={5} onChange={v=>vector('position',i,v)}/>)}</div>
        <div className="prop-fields">{[t('pose.widthFull'),t('pose.heightFull'),t('pose.depthFull')].map((axis,i)=><PropNumber key={`size-${prop.id}-${i}`} label={axis} value={prop.size[i]} min={.02} max={3} onChange={v=>vector('size',i,v)}/>)}</div>
        <div className="scene-prop-paint">
          <PropNumber key={`yaw-${prop.id}`} label={t('pose.yaw')} value={prop.yaw} min={-180} max={180} step={5} onChange={v=>change({yaw:v})}/>
          <SceneColor key={prop.id} label={t('pose.scene.propColor')} value={prop.color??PROP_COLORS[prop.kind]} change={color=>change({color})}/>
          <button className="scene-reset" title={t('pose.scene.resetProp')} aria-label={t('pose.scene.resetProp')} onClick={()=>change({size:newSceneProp(prop.kind,prop.id).size,color:undefined})}><RotateCcw size={14}/></button>
        </div>
      </section>
      {engine?.humanoid&&engine.activeRig.capabilities.pins&&!!anchor&&<section className="inspector-section props-panel"><div className="section-label"><h2>{t('pose.contactHelp')}</h2><span>{t('pose.positionAndPin')}</span></div>
        <label className="prop-select">{t('pose.part')}<select aria-label={t('pose.contactPart')} value={end} onChange={e=>setEnd(e.target.value as Effector)}>{END_EFFECTORS.map(e=><option key={e} value={e}>{t(e.endsWith('Hand')?'pose.scene.wrist':'pose.scene.sole',partName(e))}</option>)}</select></label>
        <label className="prop-select">{t('pose.contactPoint')}<select aria-label={t('pose.propContactPoint')} value={anchor?.id??''} onChange={e=>setAnchorId(e.target.value)}>{anchors.map(a=><option key={a.id} value={a.id}>{anchorName(prop.kind,a)}</option>)}</select></label>
        <button className="prop-contact" disabled={!info.ready||!prop.visible||!!engine?.pins[end]||prop.kind==='bar'&&end.endsWith('Foot')} onClick={()=>act(()=>{engine?.placeOnProp(prop.id,anchor.id,end);onNotify(t('pose.scene.anchored',partName(end)));})}>{end.endsWith('Hand')?t('pose.placeWrist'):t('pose.placeFoot')}</button>
        <button className="prop-unpin" disabled={!info.ready||!engine?.pins[end]} onClick={()=>act(()=>{engine?.select(end);engine?.setPin(false);})}>{t('pose.unpinPrefix')}{partName(end)}{t('pose.pinSuffix')}</button>
        <p className="field-help">{t('pose.propContactHelp')}</p>
      </section>}
    </>}
  </>;
}
