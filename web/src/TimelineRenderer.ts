import {PoseEngine} from './PoseEngine';
import {requireRig} from './rigs';
import type {Storyboard} from './storyboard';
import {sampleTimeline} from './timeline';

/** A separate renderer prevents scrubbing, errors or cancellation from changing the working
 * scene, selected rig, live motion, camera, undo state or draft. Only one shot lives in it. */
export class TimelineRenderer {
  private engine?:PoseEngine;
  private host?:HTMLDivElement;
  private index=-1;
  private disposed=false;
  constructor(private readonly board:Storyboard){}
  async render(timeMs:number,signal:AbortSignal){
    const check=()=>{
      signal.throwIfAborted();
      if(this.disposed)throw new DOMException('Playback closed','AbortError');
    };
    check();
    const sample=sampleTimeline(this.board,timeMs);
    const scene=this.board.frames[sample.index].scene;
    if(!this.engine){
      const host=this.host=document.createElement('div');
      host.setAttribute('aria-hidden','true');host.inert=true;
      host.style.cssText='position:fixed;inset:0 auto auto 0;width:32px;height:32px;opacity:0;pointer-events:none;z-index:-1';
      document.body.appendChild(host);
      const rig=requireRig(scene.actors.find(a=>a.id===scene.activeActor)!.pose.rig);
      const engine=this.engine=new PoseEngine(host,()=>{},()=>{},rig,true);
      await engine.load();check();
      engine.setInteractionBlocked(true);
      engine.setGrid(false);
      engine.setCleanView(true);
    }
    const engine=this.engine;
    if(this.index!==sample.index){
      await engine.restoreScene(scene,{rigDrafts:new Map(),fromSession:true},false);
      check();this.index=sample.index;
    }
    engine.showTimelineSample(sample);
    return engine;
  }
  dispose(){
    this.disposed=true;
    this.engine?.dispose();this.engine=undefined;
    this.host?.remove();this.host=undefined;
  }
}
