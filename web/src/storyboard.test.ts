import {describe,expect,it} from 'vitest';
import JSZip from 'jszip';
import {defaultCameraSettings} from './cameraState';
import {XBOT_RIG} from './rigs';
import {sceneFromPose} from './sceneDocument';
import {createSceneBundle,readSceneBundle} from './sceneBundle';
import {sha256} from './projectBundle';
import {createStoryboard,MAX_STORY_FRAMES,readStoryboard} from './storyboard';
import {DEFAULT_VIEWS,END_EFFECTORS} from './types';

const scene=()=>sceneFromPose({
  format:'momo-pose-forge',version:1,name:'Test',rig:XBOT_RIG.id,rigVersion:XBOT_RIG.version,
  root:{position:[0,0,0],quaternion:[0,0,0,1]},joints:{Hips:{position:[0,1,0],quaternion:[0,0,0,1]}},
  targets:Object.fromEntries(END_EFFECTORS.map(n=>[n,[0,0,0]])),
  poles:Object.fromEntries(END_EFFECTORS.map(n=>[n,[0,0,1]])),
  hands:{Left:'张手',Right:'张手'},ground:true,pins:{},views:structuredClone(DEFAULT_VIEWS),
  camera:defaultCameraSettings(),
});

describe('故事板',()=>{
  it('创建时隔离原场景，读取时隔离各格的同名实例、相机和五视图',()=>{
    const original=scene(),board=createStoryboard(original,'初遇');
    board.frames[0].scene.actors[0].pose.root.position[0]=1;
    expect(original.actors[0].pose.root.position[0]).toBe(0);
    board.frames.push({...board.frames[0],title:'靠近'});
    const restored=readStoryboard(JSON.stringify(board));
    expect(restored).toEqual(board);
    const [first,next]=restored.frames;
    next.scene.actors[0].pose.root.position[0]=2;
    next.scene.views[0].azimuth=50;
    next.scene.camera!.output.width=500;
    expect(first.scene).toEqual(board.frames[0].scene);
  });

  it('允许十二格，拒绝越界索引、空故事板及不合法的非活动格',()=>{
    const first=createStoryboard(scene()).frames[0];
    const board={frames:Array(MAX_STORY_FRAMES).fill(first),active:MAX_STORY_FRAMES-1};
    expect(readStoryboard(JSON.stringify(board))).toEqual(board);
    for(const active of [-1,.5,MAX_STORY_FRAMES,'0',null]){
      expect(()=>readStoryboard(JSON.stringify({...board,active}))).toThrow();
    }
    for(const frames of [[],[...board.frames,first],[first,{...first,title:'   '}],[first,{title:'无场景'}],
      [first,{...first,scene:{...scene(),actors:[]}}],[first,{...first,scene:{...scene(),camera:{}}}]]){
      expect(()=>readStoryboard(JSON.stringify({frames,active:0}))).toThrow();
    }
  });

  it('保留本地预览，不信任外部缩略图地址和伪造的图片类型',()=>{
    const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=';
    const first=createStoryboard(scene()).frames[0];
    const frames=[png,'https://example.invalid/preview.png',png.replace('png','webp'),'data:image/svg+xml;base64,AAAA'].map(thumbnail=>({...first,thumbnail}));
    expect(readStoryboard(JSON.stringify({frames,active:0})).frames.map(f=>f.thumbnail)).toEqual([png,undefined,undefined,undefined]);
  });

  it('旧单场景仍写为 v2，故事板写为 v3，项目文件受哈希保护',async()=>{
    const input=scene();
    const single=await JSZip.loadAsync(await (await createSceneBundle(input,[],[])).arrayBuffer());
    expect(JSON.parse(await single.file('manifest.json')!.async('string')).version).toBe(2);
    const board=createStoryboard(input);
    const packed=await JSZip.loadAsync(await (await createSceneBundle(input,[],[],board)).arrayBuffer());
    expect(JSON.parse(await packed.file('manifest.json')!.async('string')).version).toBe(3);
    packed.file('storyboard.json',JSON.stringify(board).replace('Test','Fake'));
    await expect(readSceneBundle(await packed.generateAsync({type:'arraybuffer'}))).rejects.toThrow(/校验/);
  });

  it('非活动镜头所需的外观不可缺失，同一资源不能声明成两种格式',async()=>{
    const input=scene(),board=createStoryboard(input);
    const inactive=scene();board.frames.push({title:'远景',scene:inactive});
    const zip=await JSZip.loadAsync(await (await createSceneBundle(input,[],[],board)).arrayBuffer());
    const manifest=JSON.parse(await zip.file('manifest.json')!.async('string'));
    const ref={id:'a'.repeat(64),name:'Custom',rig:XBOT_RIG.id,rigVersion:XBOT_RIG.version};
    inactive.actors[0].pose.appearance=ref;
    const project=new TextEncoder().encode(JSON.stringify(board));
    zip.file('storyboard.json',project);
    manifest.project.bytes=project.byteLength;manifest.project.sha256=await sha256(project.buffer);
    zip.file('manifest.json',JSON.stringify(manifest));
    await expect(readSceneBundle(await zip.generateAsync({type:'arraybuffer'}))).rejects.toThrow('缺少角色');
    input.actors[0].pose.appearance={...ref,format:'fbx'};
    await expect(createSceneBundle(input,[],[],board)).rejects.toThrow('格式不一致');
  });
});
