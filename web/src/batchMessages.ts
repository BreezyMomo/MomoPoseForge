import {createMessageCatalog} from '@momo/workbench/i18n';

const labels={
  batch:['批量导出','Batch export'],
  animation:['导出动态分镜','Export animated storyboard'],
  animationHelp:['生成循环播放的动态 PNG（APNG）。混合尺寸的镜头会居中留边。','Save a looping animated PNG (APNG). Shots of different sizes are centered with margins.'],
  caption:['带台词与旁白','Dialogue and narration'],
  captionTooLong:['字幕放不下，请缩短台词或旁白，或关闭字幕。','Captions do not fit. Shorten the script or turn off captions.'],
  animationSummary:['{0} 秒 · {1} × {2} px','{0} s · {1} × {2} px'],
  animationHint:['请用支持 APNG 的浏览器查看。部分看图工具只显示首帧。','View in a browser with APNG support. Some image viewers only show the first frame.'],
  animate:['导出动图','Export APNG'],
  animationSaved:['已开始下载动态 PNG','Animated PNG download started'],
  shots:['分镜图片','Shot images'],
  sequence:['PNG 序列','PNG sequence'],
  atlas:['游戏精灵图集','Sprite atlas'],
  ai:['AI 控制图','AI controls'],
  shotsHelp:['按故事板顺序导出每格起始画面，可同时保存彩色图和线稿。','Export each opening frame in storyboard order. Include both color and line art if needed.'],
  sequenceHelp:['按时间轴采样，包括关键帧和过渡。连续编号从 0001 开始。','Sample the timeline with keyframes and transitions. File numbers start at 0001.'],
  atlasHelp:['透明 PNG 图集按需分页，每页最多 2048 × 2048，帧间留 2 像素。附带逐帧矩形、中心点与时长 JSON。','Transparent PNG pages up to 2048 × 2048 with 2 px gaps. JSON includes frame rectangles, center pivots and durations.'],
  aiHelp:['按通道保存深度、法线、遮罩和通用关节。仅为有映射的可见人体生成 OpenPose 图和关键点。','Separate folders for depth, normals, masks and joints. OpenPose images and keypoints include only visible actors with a human mapping.'],
  first:['起始镜头','First shot'],last:['结束镜头','Last shot'],
  sample:['采样方式','Sampling'],perShot:['每格一张','One per shot'],
  resolution:['分辨率','Resolution'],native:['各格原尺寸','Native per shot'],cap:['长边最多 {0} px','Up to {0} px long edge'],
  image:['画面内容','Image'],surface:['彩色图','Color'],lineart:['线稿','Line art'],both:['彩色图和线稿','Color and line art'],
  transparent:['透明背景','Transparent background'],
  framing:['保留每格画幅和构图，不放大、不裁切。','Each shot keeps its framing and aspect ratio, without upscaling or cropping.'],
  summary:['{0} 帧 · {1} 张 PNG · {2} 秒','{0} frames · {1} PNGs · {2} s'],
  mixed:['{0} 种画幅尺寸','{0} output sizes'],
  manifest:['ZIP 包含时间、镜头文本、相机和角色清单。','The ZIP includes timing, shot text, camera and cast metadata.'],
  limits:['每批最多 240 帧、1.2 亿像素和 96 MiB。','Up to 240 frames, 120 megapixels and 96 MiB per batch.'],
  start:['导出 ZIP','Export ZIP'],close:['关闭','Close'],cancel:['取消导出','Cancel export'],
  render:['渲染中 · {0} / {1}','Rendering · {0} / {1}'],pack:['正在打包 · {0}%','Packing · {0}%'],
  stopping:['正在取消…','Cancelling…'],cancelled:['已取消，未生成下载。','Cancelled. No files downloaded.'],
  saved:['已开始下载 ZIP','ZIP download started'],
  invalid:['请检查镜头范围、时长和画幅。','Check the shot range, durations and image dimensions.'],
  empty:['有镜头没有可见角色或道具，请调整显隐或缩小范围。','A shot has no visible actors or props. Check visibility or select a smaller range.'],
  tooMany:['超过 240 帧，请缩短范围或降低帧率。','Over 240 frames. Select fewer shots or a lower frame rate.'],
  tooLarge:['总量超过 1.2 亿像素，请降低分辨率或减少帧数。','Over 120 megapixels. Reduce the resolution or frame count.'],
  tooHeavy:['文件超过 96 MiB，请分段导出或降低分辨率。','File exceeds 96 MiB. Export fewer shots or lower the resolution.'],
  encodeFailed:['无法生成 PNG，请降低分辨率后重试。','Could not encode the PNG. Try a lower resolution.'],
  failed:['导出失败，请检查镜头后重试。','Export failed. Check the selected shots and retry.'],
} as const;

const config={default:'zh-CN',languages:[{code:'zh-CN',name:'简体中文'},{code:'en',name:'English'}]};
const catalog=createMessageCatalog({config,catalogs:Object.fromEntries(config.languages.map(({code})=>[
  code,Object.fromEntries(Object.entries(labels).map(([key,pair])=>[key,pair[code==='en'?1:0]])),
]))});
export type BatchMessage=keyof typeof labels;
export const batchText=(locale:string)=>(key:BatchMessage,...args:unknown[])=>catalog.formatMessage(key,args,locale);
