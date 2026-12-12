import {afterEach,describe,expect,it,vi} from 'vitest';
import {rasterInfo} from './referenceImage';
import {renderStorySheet} from './storySheet';
import type {Storyboard} from './storyboard';
import type {SceneDocument} from './sceneDocument';

const portrait='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAAECAYAAABLLYUHAAAAC0lEQVR4AWMgAwAAADQAAT4fXroAAAAASUVORK5CYII=';
const wide='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAYAAAA7KqwyAAAADklEQVR4AWMYBaOAGgAAAkkAAcmhkSQAAAAASUVORK5CYII=';
const oversize='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAABAEAAAABCAYAAACvzLcLAAAAGklEQVR4Ae3BAQEAAACCoP6vdkjAAAAAgA8BEAUAAR+W3xAAAAAASUVORK5CYII=';
const board=(...images:(string|undefined)[]):Storyboard=>({
  active:images.length-1,frames:images.map((thumbnail,i)=>({
    thumbnail,title:`分镜 ${i+1}`,scene:{name:`故事 ${i+1}`} as SceneDocument,
  })),
});

function fixture(){
  const close=vi.fn(),decode=vi.fn(async(file:Blob)=>{
    const info=rasterInfo(new Uint8Array(await file.arrayBuffer()))!;
    expect(file.type).toBe(info.mime);
    return {...info,close};
  });
  const ctx={
    measureText:(s:string)=>({width:[...s].length*24}),
    fillRect:vi.fn(),fillText:vi.fn(),drawImage:vi.fn(),scale:vi.fn(),
  };
  const encode=vi.fn(),canvas={width:0,height:0,getContext:()=>ctx,toBlob:(onBlob:BlobCallback,type:string)=>{
    encode(canvas.width,canvas.height);onBlob(new Blob(['png'],{type}));
  }};
  vi.stubGlobal('document',{createElement:()=>canvas});
  vi.stubGlobal('createImageBitmap',decode);
  return {ctx,close,decode,canvas,encode};
}
afterEach(()=>vi.unstubAllGlobals());

describe('故事板预览整页导出',()=>{
  it('按顺序绘制完整横竖幅，使用活动场景名称，逐张释放解码资源',async()=>{
    const {ctx,close,decode,canvas}=fixture(),shots=board(wide,portrait),before=structuredClone(shots);
    const file=await renderStorySheet(shots);
    expect(file.type).toBe('image/png');expect(shots).toEqual(before);
    expect(ctx.fillText.mock.calls.map(([s])=>s)).toEqual(['故事 2','01','分镜 1','02','分镜 2']);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    for(const args of ctx.drawImage.mock.calls){
      expect(args).toHaveLength(5); // No source crop.
      const [image,x,y,w,h]=args;
      expect(w/h).toBeCloseTo(image.width/image.height);expect(x).toBeGreaterThan(0);expect(y).toBeGreaterThan(0);
    }
    expect(close.mock.invocationCallOrder[0]).toBeLessThan(decode.mock.invocationCallOrder[1]);
    expect(close).toHaveBeenCalledTimes(2);expect(canvas.width*canvas.height).toBe(0);
  });

  it('总览包含旁白和台词，不显示内部备注',async()=>{
    const {ctx}=fixture(),shots=board(wide);
    Object.assign(shots.frames[0],{dialogue:'听见了吗？',narration:'风停了。',notes:'再拍一次'});
    await renderStorySheet(shots);
    const words=ctx.fillText.mock.calls.map(([s])=>s).join('');
    expect(words).toContain('风停了。');
    expect(words).toContain('听见了吗？');
    expect(words).not.toContain('再拍一次');
  });

  it('十二格的长标题自动换行，保留文字和编号，限制整页像素数',async()=>{
    const {ctx,encode}=fixture(),shots=board(...Array(12).fill(portrait));
    shots.frames[0].title='远处的小狐狸'.repeat(12);
    await renderStorySheet(shots);
    const [width,height]=encode.mock.calls[0];
    expect(width*height).toBeLessThan(8_100_000);expect(Math.max(width,height)).toBeLessThanOrEqual(3840);
    const words=ctx.fillText.mock.calls.map(([s])=>s);
    expect(words.join('')).toContain(shots.frames[0].title);expect(words.slice(-2)).toEqual(['12','分镜 12']);
    expect(ctx.drawImage).toHaveBeenCalledTimes(12);
  });

  it('拒绝空板、超过十二格、缺图、任意 URL、错误类型和超尺寸的预览',async()=>{
    const {decode}=fixture();
    for(const shots of [board(),board(...Array(13).fill(wide)),board(wide,undefined),board('https://example.invalid/story.png'),
      board('blob:local'),board('data:image/svg+xml;base64,AAAA'),board(portrait.replace('png','webp')),board(oversize)]){
      await expect(renderStorySheet(shots)).rejects.toThrow();
    }
    expect(decode).not.toHaveBeenCalled();
  });

  it('解码失败不输出残缺图片；编码失败同样释放画布',async()=>{
    const {decode,canvas,encode,close}=fixture();
    decode.mockRejectedValueOnce(new Error('decode'));
    await expect(renderStorySheet(board(wide))).rejects.toThrow('decode');
    expect(encode).not.toHaveBeenCalled();expect(canvas.width*canvas.height).toBe(0);
    canvas.toBlob=callback=>callback(null);
    await expect(renderStorySheet(board(portrait))).rejects.toThrow('PNG');
    expect(close).toHaveBeenCalledOnce();expect(canvas.width*canvas.height).toBe(0);
  });
});
