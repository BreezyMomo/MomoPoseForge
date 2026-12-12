# 05 · Cameras, five views and export

[简体中文](05-camera-and-export.md) · [English](05-camera-and-export.en.md)

[Manual](README.en.md) · [Quick start](01-quick-start.en.md)

## Observation and output views

Free observation is for editing. The bottom five views update while posing, changing numeric controls, or playing animation, using the same visible scene. Each slot independently supports orthographic or perspective projection; old projects remain orthographic. Defaults are Front, Oblique, Side, Oblique high (+45°) and Oblique low (−30°). The last two are not vertical top/bottom views.

Click a thumbnail in **Cameras** to use that camera in the main viewport. To keep your current viewing direction, click the sliders icon on the thumbnail. Controls above the previews let you change projection and adjust zoom with − / +. Click the percentage to reset to 100%. Restore the **Cameras** panel from **Layout** if it is hidden.

In **Scene**, choose a viewport background and turn on **Rule of thirds** to check composition. The viewport color and grid stay out of exports. If you set up a scene environment, opaque color images include its backdrop and visible ground. Transparent output removes both and keeps visible props.

Open **Camera and output** to change directions, names, projection, zoom and perspective field of view, or replace a slot with the current observation direction. Copying a direction preserves the slot’s projection and zoom. Choose Top (+90°) or Bottom (−90°) for true vertical views. There are still five output slots.

- **Observation camera lock** prevents accidental navigation.
- **Five-view framing lock** retains the shared center and scale. Refit explicitly when posing moves content out of frame.
- **Camera bookmarks** store complete observations, up to 12, without changing poses.
- **Output frame** supports 256–2048 pixels on each side, including square, landscape, portrait and custom proportions.

Automatic framing uses the union of visible actors and props. Hidden actors are omitted; locked actors remain included.

Live previews retain their framing during a drag instead of continuously fitting the moving pose. Automatic fitting still runs when an edit is committed. For stable framing across edits, use the framing lock next to the five-view heading and refit explicitly when needed. Previews and exports share camera parameters; perspective or differently zoomed slots do not claim a shared orthographic scale. These settings belong to the shared scene and survive project restoration and actor/rig switches.

## Surfaces, line art and construction guides

The viewport offers surface, line-art and skeleton display. Line art uses the actual mesh silhouette and edges, with 0.5–3 pixel line width, for all actors and props.

X Bot, Y Bot, BodyChan / BodyKun can display head crosses, torso centerlines, shoulder lines and pelvis guides. These follow posing and occlusion as drawing marks without changing body geometry. Fox has ordinary mesh outlines, not human construction guides.

Select the line-art export channel to produce `lineart.png`, optionally on a transparent background. The construction-guide channel creates transparent `construction-guides.png` for overlays. A viewport display mode does not automatically enable its export channel.

## Choose channels by purpose

For a single image at the current output size, open **Assets → Current view** and choose **Surface PNG** or **Line art PNG**. For transparency, turn on **Transparent character background** before downloading. Open **Images and data** for five views or additional channels.

**Current view**, **Images and data** and **GLB** use the current shot’s editing pose. For multiple shots or continuous motion, use [Batch export](#batch-export). [Save a complete project](06-workspace-and-storage.en.md#choose-a-save-format) to continue editing on another device.

![Export channels, framing and previews](images/en/export.jpg)

*Screenshots on this page show the previous layout. You can also open export settings from Assets in the new top bar.*

| Purpose | Suggested output | Meaning |
| --- | --- | --- |
| Drawing and composition | Surface or line art, optionally guides | Shape, occlusion, perspective and body direction |
| Human pose conditioning | OpenPose image / JSON | Supported human bodies and hand keypoints only |
| Scene spatial conditioning | Depth | Distance along the camera direction |
| Surface orientation conditioning | Normals | Surface directions, distinct from depth |
| Foreground extraction/compositing | Mask | Visible character and prop foreground |
| Custom analysis/integration | Generic joints / skeleton image | Per-actor joints, hierarchy, world and projected positions |

Set views, dimensions, background and channels, wait for the preview, then download the ZIP. Depth or normal export automatically includes `mask.png`; there is no separate mask checkbox. More channels and larger sizes take longer to render and compress.

## Batch export

Arrange shots and durations in the [storyboard](06-workspace-and-storage.en.md#arrange-shots-on-a-storyboard). Choose **Play storyboard** to check the motion, then open **Assets → Batch export**.

| Preset | Sampling | ZIP contents |
| --- | --- | --- |
| Shot images | Opening frame of each shot, including keys at zero | Color images in `surface/`, line art in `lineart/`, or both. Optional transparency |
| PNG sequence | Fixed frame rate, including movement between keys and transitions between shots | Color or line art numbered `0001.png`, `0002.png` and so on. Transparent by default |
| Sprite atlas | One per shot or fixed frame rate | Transparent PNG pages in `atlas/` with matching JSON for frame rectangles, center pivots and durations |
| AI controls | One per shot or fixed frame rate | Separate folders for depth, normals, masks, joints and applicable human OpenPose data |

1. Select **First shot** and **Last shot**. Both are included. For timed output, choose 1, 2, 4, 6, 8, 12, 15, 24 or 30 FPS. Two shots of 2 seconds each produce 24 frames at 6 FPS. A 60-second shot produces exactly 240 frames at 4 FPS. Sampling begins at the start of the range and stops before its endpoint. A very short shot can fall between samples. Choose **One per shot** when every shot needs an image.
2. Select **Native per shot** or cap the long edge at 256, 512, 768 or 1024 pixels. Each shot uses its own camera and aspect ratio without upscaling or cropping. For uniform frames, set the same dimensions on all shots before exporting. Images combine all visible actors and props. Hide other actors and props first for single-character sprites.
3. Check the frame count, PNG count and duration. Choose **Export ZIP**. You can **Cancel export** during rendering or packing. Each batch supports up to 240 frames, 120 megapixels and 96 MiB. The pixel budget counts all image channels and includes atlas page space. If a limit is exceeded, shorten the range, lower the frame rate or reduce the long edge.

**Sprite atlas** creates pages up to 2048 × 2048 pixels with 2 px gaps between cells. Use `meta.image` in `page-0001.json` to find the matching PNG. Each entry in `frames` specifies a rectangle in `frame.x/y/w/h`, measured in pixels from the upper left. Mixed sizes are centered in transparent cells. The pivot is `(0.5, 0.5)` and `duration` is in milliseconds.

Every batch includes `manifest.json`. The `frames` list gives file paths, dimensions, cameras, visible actors and props in playback order. Each `timeMs` is relative to the start of the entire story. The frame lasts `durationMs` milliseconds. **Dialogue, narration and director’s notes are included in the manifest.** Review them before sharing. Batch PNGs omit subtitles and reference overlays.

## Identify actors in exported files

Surfaces, line art, depth, normals and masks render the visible scene together, retaining actor/prop occlusion. Hidden actors are omitted from images and joints; locked actors are included.

Human OpenPose has separate `people[]` entries with `actor_id`. Fox, BodyChan and BodyKun are not encoded as COCO humans; use generic `joints.json` or scene joints. Multi-actor `skeleton.png` can show all visible rigs while OpenPose images retain human encoding.

When you include project data in **Images and data**, `project.scene.json` stores the current shot’s scene and legacy `project.pose.json` represents the selected actor. The image ZIP manifest records dimensions, views, channels and actors. Asset notes retain credits. Use batch ZIPs for delivery and a complete project for editing.

## Export to other 3D applications

Choose **Export → 3D model · GLB**, select the model type and scope, then **Download GLB**. Capture or cancel animation preview first.

![GLB model type, scope and download](images/en/glb-export.jpg)

- **Static posed model** bakes the current deformation into ordinary meshes without bones, for scene placement, composition and drawing reference.
- **Keep skeleton and current pose** retains bones, skinning and current local transforms. A constant `PoseForge_CurrentPose` clip lasts about 1/30 second. It stores one pose rather than a full motion; apply it if the receiving application resets the pose.
- **Visible scene** includes all visible characters and props. Locked actors remain included; hidden actors and props are excluded. Multiple instances of the same rig keep independent poses and resources.
- **Selected character** includes only the selected visible actor, without other actors or props, retaining its scene position and orientation.

Human, Fox and drawing rigs use the same export entry and their actual hierarchies. Fox is not converted into a human skeleton. The active appearance and textures are included; cached outfits are excluded. Appearance names and rig source information are retained in GLB metadata.

GLB uses metres and Y-up coordinates; the receiving application may convert axes/units. Textures are embedded, but materials, lighting and rendering depend on that application. Editor handles, skeleton guide lines, ground grid, lights, cameras and reference images are excluded. IK controllers, joint limits, pins and inter-character contacts are not converted into engine controls.

Unity requires a GLB importer such as [glTFast](https://github.com/Unity-Technologies/com.unity.cloud.gltfast/blob/main/Packages/com.unity.cloud.gltfast/Documentation~/ImportEditor.md) before placing the file in `Assets`. FBX export, full-motion export and automatic cross-rig retargeting are not included. GLB is for external 3D applications; keep a complete `.poseforge` project to continue editing in PoseForge.

## External AI workflows

The site supplies control images/data rather than generating AI images or models. The downstream model/workflow must support the selected channel, dimensions, keypoint encoding and normal convention. Files do not become conditioning inputs automatically.

**Assets → Batch export → AI controls** includes `controls.json` with per-frame paths, suggested weights and channel conventions. Match the same frame number across `depth/`, `normal/`, `mask/` and `joints/`. Depth runs from white nearby to black in the distance. Check each frame’s `depthRange` in the manifest and use its mask to distinguish distant surfaces from the black background.

Only frames with visible actors that support human mapping get files in `openpose/` and `keypoints/`. For example, if the first shot contains X Bot and Fox and the second shows only Fox, the second retains its joint and spatial data. The human directories skip its frame number.

The batch ZIP provides data for an external workflow. For the local ControlNet runner and configuration, use the single-shot **Images and data** export with a compatible human visible and select skeleton, depth or normals. Both workflows require manual setup in external tools such as ComfyUI.

Next: [Workspace and saving](06-workspace-and-storage.en.md)
