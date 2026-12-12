import {createRequire} from 'node:module';
import JSZip from 'jszip';
import {PerspectiveCamera} from 'three';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {PoseEngine} from './PoseEngine';
import {createBatchArchive} from './batchExport';
import {planAnimation,exportAnimation} from './animatedStoryboard';
import {batchText} from './batchMessages';
import {batchDefaults,planBatch,spriteRect,type BatchOptions} from './batchPlan';
import {defaultCameraSettings} from './cameraState';
import {FOX_RIG} from './foxRig';
import {requireRig,XBOT_RIG} from './rigs';
import type {SceneActor} from './sceneDocument';
import type {Storyboard,StoryFrame} from './storyboard';
import {locate} from './timeline';
import {DEFAULT_VIEWS} from './types';

const png=createRequire(import.meta.url)('pngjs').PNG.sync as {
  write(input:{width:number;height:number;data:Buffer}):Buffer;
  read(input:Buffer):{width:number;height:number;data:Buffer};
};
const human=XBOT_RIG.id,fox=FOX_RIG.id;
function shot(rigs:string[],width=512,height=256,durationMs=500):StoryFrame{
  const actors=rigs.map((rig,i)=>({id:'actor-'+i,name:'Actor '+i,pose:{rig,rigVersion:1},visible:true,locked:false} as SceneActor));
  return {title:'小路 / Road',dialogue:'夏天来了',notes:'下一格转身',durationMs,scene:{
    format:'momo-pose-forge-scene',version:1,name:'雨后',activeActor:actors[0].id,actors,
    views:structuredClone(DEFAULT_VIEWS),camera:{...defaultCameraSettings(),output:{width,height}},
  }};
}
function board(...frames:StoryFrame[]):Storyboard{return {frames,active:0};}

// The Node harness substitutes the drawing surface, but encodes and reads real PNGs and ZIPs.
function canvas(width=0,height=0){
  let pixels:Buffer|undefined;
  return {
    width,height,
    getContext(){return {fillRect:()=>{},clearRect:()=>{},measureText:(s:string)=>({width:s.length*10}),fillText:vi.fn(),drawImage:(image:ReturnType<typeof canvas>,x:number,y:number)=>{
      pixels??=Buffer.alloc(this.width*this.height*4);
      for(let i=0;i<image.height;i++){
        const start=((i+y)*this.width+x)*4;
        pixels.fill(255,start,start+image.width*4);
      }
    }};},
    toBlob(callback:BlobCallback,type:string){
      const data=pixels??Buffer.alloc(this.width*this.height*4,255);
      const encoded=png.write({width:this.width,height:this.height,data});
      callback(new Blob([Uint8Array.from(encoded)],{type}));
    },
  };
}
function fixture(input:Storyboard){
  const surfaces:ReturnType<typeof canvas>[]=[];
  const draw=(w=0,h=0)=>{const c=canvas(w,h);surfaces.push(c);return c;};
  vi.stubGlobal('document',{createElement:()=>draw()});
  const renderImage=vi.fn((_slot,w,h,_kind,_alpha,_camera,_options)=>draw(w,h)),openPose=vi.fn();
  const render=vi.fn(async(ms:number)=>{
    const {scene}=locate(input,ms).frame;
    const actors=scene.actors.filter(a=>a.visible).map(a=>({id:a.id,name:a.name,rig:a.pose.rig,rigVersion:1,visible:true}));
    const people=actors.filter(a=>requireRig(a.rig).capabilities.openPose).map(a=>({actor_id:a.id}));
    openPose.mockReturnValue({people});
    return {
      actorList:()=>actors,props:scene.props??[],renderImage,openPose,renderCurrent:draw,
      sceneJoints:()=>({actors}),hasHumanActors:()=>!!people.length,
      exportCamera:(aspect:number)=>new PerspectiveCamera(35,aspect,.01,100),
      depthRange:()=>({near:.2,far:4}),
    } as unknown as PoseEngine;
  });
  const create=async(options:BatchOptions)=>{
    const file=await createBatchArchive(input,options,render,new AbortController().signal,()=>{});
    expect(file.type).toBe('application/zip');
    const zip=await JSZip.loadAsync(await file.arrayBuffer(),{checkCRC32:true});
    const json=async(path:string)=>JSON.parse(await zip.file(path)!.async('string'));
    const picture=async(path:string)=>png.read(await zip.file(path)!.async('nodebuffer'));
    return {zip,json,picture,manifest:await json('manifest.json')};
  };
  return {create,render,renderImage,openPose,surfaces};
}
afterEach(()=>vi.unstubAllGlobals());

describe('批量素材导出',()=>{
  it('动态分镜适配横竖镜头，静态分镜合并停留时间，混合骨架过渡保留采样',async()=>{
    const input=board(shot([fox],384,512),shot([human,fox,fox]),shot([human,human]));
    input.frames[1].transition='smooth';
    const options:BatchOptions={...batchDefaults('sequence',3),fps:6};
    const {draws,width,height}=planAnimation(input,options);
    expect([width,height]).toEqual([512,512]);
    expect(draws.map(d=>d.durationMs)).toEqual([500,166,167,167,500]);
    expect(planAnimation(input,{...options,fps:0}).draws.map(d=>d.durationMs)).toEqual([500,500,500]);
    const {render,surfaces}=fixture(input),signal=new AbortController().signal;
    const result=await exportAnimation(input,options,true,render,signal,()=>{});
    expect(result.type).toBe('image/png');
    expect(render.mock.calls.flat()).toEqual(draws.map(d=>d.timeMs));
    expect(surfaces.every(c=>!c.width&&!c.height)).toBe(true);
    input.frames[0].dialogue='字\n'.repeat(80);
    await expect(exportAnimation(input,options,true,render,signal,()=>{})).rejects.toThrow('captionTooLong');
    expect(surfaces.every(c=>!c.width&&!c.height)).toBe(true);
  });
  it('动态分镜取消后释放画布，混合尺寸按统一画布计算像素预算',async()=>{
    const input=board(shot([fox],1024,512,10000),shot([human],512,1024,10000));
    const {render,surfaces}=fixture(input),controller=new AbortController();
    const options:BatchOptions={...batchDefaults('sequence',2),fps:8,edge:0};
    expect(()=>planAnimation(input,options)).toThrow('tooLarge');
    await expect(exportAnimation(input,{...options,edge:512},false,render,controller.signal,()=>controller.abort()))
      .rejects.toMatchObject({name:'AbortError'});
    expect(render).not.toHaveBeenCalled();
    expect(surfaces.every(c=>!c.width&&!c.height)).toBe(true);
  });
  it('双语选项与动态统计采用当前界面语言',()=>{
    expect(batchText('en')('atlas')).toBe('Sprite atlas');
    expect(batchText('zh-CN')('summary',3,6,1.5)).toBe('3 帧 · 6 张 PNG · 1.5 秒');
  });
  it('逐格导出原画幅的彩色图与线稿，文字只在清单内，角色独立',async()=>{
    const input=board(shot([human,human,fox]),shot([fox],384,512)),original=structuredClone(input);
    const {create,render,renderImage,surfaces}=fixture(input);
    const {manifest,picture,zip}=await create({...batchDefaults('shots',2),transparent:true});
    expect(render.mock.calls).toEqual([[0],[500]]);
    expect(renderImage.mock.calls.map(args=>args[3])).toEqual(['surface','lineart','surface','lineart']);
    expect(renderImage.mock.calls.every(args=>args[4]===true)).toBe(true);
    expect((await picture('lineart/0002.png')).width).toBe(384);
    expect((await picture('surface/0001.png')).height).toBe(256);
    expect(manifest.frames[0].actors).toHaveLength(3);expect(manifest.frames[1].actors[0].rig).toBe(fox);
    expect(manifest.rigs).toHaveLength(2);expect(manifest.rigs[1].attribution.authors).toContain('tomkranis');
    expect(manifest.shots[0].dialogue).toBe('夏天来了');
    expect(Object.keys(zip.files)).toHaveLength(5);expect(input).toEqual(original);
    expect(surfaces.every(c=>c.width===0&&c.height===0)).toBe(true);
  });
  it('固定帧率从选区开始，切镜瞬间采用新画幅，最后一帧时长截到选区终点',async()=>{
    const input=board(shot([human]),shot([fox],512,256,250),shot([human],384,512,120));
    const {render,create}=fixture(input);
    const {manifest,picture}=await create({...batchDefaults('sequence',3),edge:256,first:1});
    expect(render.mock.calls.flat()).toEqual([500,583,666,750,833]);
    expect(manifest.frames.map((f:{durationMs:number})=>f.durationMs)).toEqual([83,83,84,83,37]);
    expect(manifest.frames[3].shot).toBe(3);expect(manifest.startMs).toBe(500);expect(manifest.endMs).toBe(870);
    expect((await picture('surface/0003.png')).height).toBe(128);
    expect((await picture('surface/0004.png')).width).toBe(192);
  });
  it.each([1,2,4] as const)('最长 60 秒的单格以 %i FPS 覆盖完整时间，允许恰好 240 帧',fps=>{
    const input=board(shot([fox],768,1024,60000));
    const plan=planBatch(input,{...batchDefaults('sequence',1),fps});
    expect(plan.samples).toHaveLength(60*fps);
    expect(plan.samples.at(-1)).toMatchObject({timeMs:60000-1000/fps,durationMs:1000/fps});
    expect(plan.end).toBe(60000);
  });
  it('透明图集包含可读取的矩形和时间，混合横竖幅不拉伸，间隔保持透明',async()=>{
    const input=board(shot([human,human,fox]),shot([fox],256,512));
    const {create,renderImage}=fixture(input);
    const {manifest,picture,json}=await create(batchDefaults('atlas',2));
    const map=await json('atlas/page-0001.json'),page=await picture('atlas/page-0001.png');
    expect(renderImage.mock.calls.every(args=>args[4])).toBe(true);
    expect(map.meta.image).toBe('page-0001.png');expect([page.width,page.height]).toEqual([514,256]);
    expect(map.frames['0001.png'].frame).toEqual({x:0,y:64,w:256,h:128});
    expect(map.frames['0002.png'].frame).toEqual(manifest.frames[1].sprite);
    expect(map.frames['0002.png'].duration).toBe(500);
    const alpha=(x:number,y:number)=>page.data[(y*page.width+x)*4+3];
    expect([alpha(0,0),alpha(0,64),alpha(256,80),alpha(322,0)]).toEqual([0,255,0,255]);
  });
  it('超出一页后自动分页并重置矩形原点，每页尺寸在上限内',()=>{
    const input=board(shot([fox],1024,1024,2000));
    const plan=planBatch(input,{...batchDefaults('atlas',1),fps:6,edge:0});
    expect(plan.pages).toHaveLength(12);
    plan.pages.forEach((page,i)=>{
      expect(page.width).toBeLessThanOrEqual(2048);expect(page.height).toBeLessThanOrEqual(2048);
      expect(spriteRect(page,i,plan.samples[i])).toEqual({x:0,y:0,w:1024,h:1024});
    });
  });
  it('AI 通道保持通用关节和角色 ID，仅为可见且有映射的人体绘制 OpenPose',async()=>{
    const input=board(shot([human,human,fox]),shot([fox,human]));input.frames[1].scene.actors[1].visible=false;
    const {create,renderImage,openPose}=fixture(input);
    const {manifest,json,zip}=await create(batchDefaults('ai',2));
    expect(openPose).toHaveBeenCalledOnce();
    expect((await json('keypoints/0001.json')).people.map((p:{actor_id:string})=>p.actor_id)).toEqual(['actor-0','actor-1']);
    expect(renderImage.mock.calls.find(c=>c[3]==='skeleton')![6].humanOnly).toBe(true);
    expect(zip.file('openpose/0002.png')).toBeNull();expect(zip.file('keypoints/0002.json')).toBeNull();
    expect((await json('joints/0002.json')).actors[0].rig).toBe(fox);
    expect(manifest.frames[1].depthRange).toEqual({near:.2,far:4});
    const controls=await json('controls.json');
    expect(controls.frames[0].inputs).toHaveLength(3);expect(controls.frames[1].inputs).toHaveLength(2);
    expect(controls.frames.every((f:{inputs:{path:string}[]})=>f.inputs.every(i=>zip.file(i.path)))).toBe(true);
  });
  it('渲染前验证范围、帧数、像素预算、空镜头及图集透明背景',()=>{
    const input=board(shot([human],2048,2048,60000));
    expect(()=>planBatch(input,batchDefaults('sequence',1))).toThrow('tooMany');
    expect(()=>planBatch(input,{...batchDefaults('atlas',1),transparent:false})).toThrow('invalid');
    expect(()=>planBatch(input,{...batchDefaults('shots',1),last:1})).toThrow('invalid');
    input.frames[0].durationMs=2000;
    expect(()=>planBatch(input,{...batchDefaults('ai',1),fps:24,edge:0})).toThrow('tooLarge');
    input.frames[0].scene.actors[0].visible=false;
    expect(()=>planBatch(input,batchDefaults('shots',1))).toThrow('empty');
  });
  it.each(['render','pack'] as const)('在 %s 期间取消不再绘制，也不产生下载',async phase=>{
    const input=board(shot([fox]),shot([human]));
    const {render,surfaces}=fixture(input),controller=new AbortController();
    const task=createBatchArchive(input,batchDefaults('atlas',2),render,controller.signal,p=>{
      if(p.phase===phase&&(phase==='pack'||p.done===1))controller.abort();
    });
    await expect(task).rejects.toMatchObject({name:'AbortError'});
    expect(render).toHaveBeenCalledTimes(phase==='pack'?2:1);
    expect(surfaces.every(c=>!c.width&&!c.height)).toBe(true);
  });
});
