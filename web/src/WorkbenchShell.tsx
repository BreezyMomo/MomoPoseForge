import {useLayoutEffect,useMemo,useRef,useState,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {createDockWorkspace,type DockWorkspace} from '@momo/workbench/dock';
import {mountDockMenu} from '@momo/workbench/react';
import {createPoseLayout,POSE_WORKBENCH_PANELS,POSE_WORKBENCH_KEY} from './workbenchLayout';
import {t,language,appearance} from './workbenchState';
import '@momo/workbench/dock.css';
import '@momo/workbench/motion.css';
import '@momo/workbench/theme-tokens.css';
import './workbench.css';
import '@momo/workbench/react.css';
import '@momo/workbench/tabs.css';

type PanelId=typeof POSE_WORKBENCH_PANELS[number]['id'];
export function WorkbenchShell({panels,menuHost,managerRef,onMessage,focused,story}:{panels:Record<PanelId,ReactNode>;menuHost:RefObject<HTMLDivElement|null>;managerRef:RefObject<DockWorkspace|null>;onMessage:(message:string)=>void;focused:boolean;story:boolean}){
  const [compact,setCompact]=useState(()=>window.matchMedia('(max-width:900px)').matches);
  useLayoutEffect(()=>{
    const width=window.matchMedia('(max-width:900px)');
    const update=()=>setCompact(width.matches);
    width.addEventListener('change',update);
    return ()=>width.removeEventListener('change',update);
  },[]);
  const focusHost=useRef<HTMLDivElement>(null);
  const host=useRef<HTMLDivElement>(null),message=useRef(onMessage);message.current=onMessage;
  const containers=useMemo(()=>Object.fromEntries(POSE_WORKBENCH_PANELS.map(({id})=>{const node=document.createElement('div');node.className=`pose-workbench-panel pose-workbench-${id}`;node.dataset.workbenchPanel=id;return[id,node];})),[]);
  useLayoutEffect(()=>{
    if(!host.current||!menuHost.current)return;
    const manager=createDockWorkspace({
      host:host.current,menuHost:menuHost.current,panels:containers,model:createPoseLayout(compact),renderMenu:options=>mountDockMenu({...options,appearance,language}),storageKey:POSE_WORKBENCH_KEY+(compact?':compact':''),
      ui:{text:t,format:(key:string,...values:unknown[])=>t(key,...values),onLanguageChange:language.onLanguageChange},
      menuPresets:[{id:'default',title:'layout.restoreDefaultLayout'},...compact?[]:[{id:'classic',title:'pose.layout.classic'}],{id:'focus',title:'layout.focusCanvas'},{id:'inspect',title:'pose.layout.inspect'}],
      onMessage:(value:string)=>message.current(value),
    });
    managerRef.current=manager;
    return()=>{managerRef.current=null;manager.dispose();};
  },[containers,menuHost,managerRef,compact]);
  useLayoutEffect(()=>{
    const manager=managerRef.current;
    if(story&&compact&&manager?.active('viewport')&&!manager.active('views')){
      manager.control([{action:'preset',preset:'views'}]);
    }
  },[story,compact,managerRef]);
  useLayoutEffect(()=>{
    if(!focused||!focusHost.current)return;
    // Reparent the stable portal, keeping the renderer, camera and saved layout intact.
    const node=containers.viewport,parent=node.parentNode;
    focusHost.current.appendChild(node);
    focusHost.current.querySelector<HTMLButtonElement>('button[data-exit-focus]')?.focus({preventScroll:true});
    return ()=>{parent?.appendChild(node);};
  },[focused,containers,compact]);
  return <><div ref={host} className="pose-workbench" inert={focused} aria-label={t('pose.workbench')}/><div className="pose-workbench studio-focus" hidden={!focused} ref={focusHost}/>{Object.entries(panels).map(([id,content])=>createPortal(content,containers[id],id))}</>;
}
