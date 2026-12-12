# MomoPoseForge

[简体中文](README.md) · [English](README.en.md)

Pose people and foxes, frame a shot, and build a storyboard in your browser. Export drawing references or AI control images. Three.js renders the scene in real time. Pose editing and file generation run locally in your browser.

**[Open editor](https://breezymomo.github.io/MomoPoseForge/) · [Illustrated manual](docs/README.en.md) · [Quick start](docs/01-quick-start.en.md) · [FAQ](docs/faq.en.md)**

![PoseForge workspace with characters, viewport, five views and properties](docs/images/en/workspace.jpg)

*This screenshot shows the previous layout. The new top bar switches between Cast, Pose, Scene, Storyboard and Assets.*

## What you can do

- **Compose a scene** with up to 8 independent characters, including multiple instances of one rig and mixed human/fox scenes. Each keeps its pose, appearance, placement, pins, visibility and lock state.
- **Pose each rig using its supported controls**: X Bot / Y Bot human IK, fingers, hand poses and mirroring; BodyChan / BodyKun limb IK, FK, hand poses and bend direction; Fox paw IK and head, torso and tail FK.
- **Create drawing references** with presets, partial presets on supported rigs, line art, human construction guides, a reference image and basic prop contact helpers.
- **Capture animation frames** as editable static poses. The fox includes native clips; compatible Mixamo human FBX / GLB animation can be imported.
- **[Design characters](docs/03-scene-and-assets.en.md)** with body shape, clothing and color controls for built-in models. Save reusable profiles or load a compatible skinned GLB / FBX on the same rig.
- **[Dress a scene](docs/04-animation-and-reference.en.md)** with four editable sets and five lighting moods. Adjust individual props, sky, floor, key and fill lights.
- **Compose five live views** with independent orthographic/perspective projection and zoom, save camera bookmarks, change aspect ratio and resolution, and select true top/bottom directions.
- **[Build a storyboard](docs/06-workspace-and-storage.en.md#arrange-shots-on-a-storyboard)** of up to 12 shots. Add dialogue, narration and notes, set timing, play the sequence and export a storyboard sheet or an animated PNG with captions.
- **Animate the cast** with individual or whole-cast pose keys and transitions between shots. A character can move across a cut when its identity and rig match.
- **[Batch export](docs/05-camera-and-export.en.md)** shot images, PNG sequences, transparent sprite atlases or AI control passes.
- **Export useful channels**: shaded surfaces, line art, construction guides, skeletons, depth, normals and masks. X Bot / Y Bot provide human OpenPose; generic joints cover all visible characters.
- **Use poses in other 3D applications**: export a static posed GLB, or retain bones, skinning and a current-pose clip. Export the selected character or the visible scene with embedded textures.
- **Continue editing** with portable `.poseforge` projects, lightweight scene JSON, pose/hand favorites and undo/redo.
- **Arrange your workspace** with docking, splits, floating panels, saved layouts, themes, density and Chinese/English UI.

Rig capabilities differ: see [Rigs and posing](docs/02-posing-and-rigs.en.md). Animals are never encoded as human OpenPose. BodyChan / BodyKun currently have no human OpenPose, automatic full-body reaching or sole support.

## First session

1. Open the [editor](https://breezymomo.github.io/MomoPoseForge/). In **Pose**, select a character and preset on the right. Open **Cast** to add a character or switch rigs.
2. Select a viewport control, then use **Move W / Rotate E** and the properties panel to refine the pose.
3. Choose a set in **Scene** and frame the shot. Select **Storyboard → Duplicate shot**, change the pose or camera, then select **Play storyboard**.
4. In **Assets**, download a surface or line art PNG of the current view. Choose **Images and data** for five views or additional channels.
5. Choose **Save project** and download a complete `.poseforge` to keep every shot and custom appearance.

Moving a supported hand, foot or paw uses IK; rotating a joint uses FK. Unpin an endpoint before moving it directly. Whole-character placement moves its pins too.

## Read by task

- [01 · Quick start](docs/01-quick-start.en.md)
- [02 · Rigs and posing](docs/02-posing-and-rigs.en.md)
- [03 · Characters and appearances](docs/03-scene-and-assets.en.md)
- [04 · Animation and references](docs/04-animation-and-reference.en.md)
- [05 · Cameras, five views and export](docs/05-camera-and-export.en.md)
- [06 · Workspace and saving](docs/06-workspace-and-storage.en.md)
- [FAQ](docs/faq.en.md) · [Development and GitHub Pages](docs/development.en.md)

The top **Help** menu offers a quick guide, illustrated manual, FAQ and GitHub repository. Documentation follows the UI language. The HTML manual is built and deployed with the editor.

## Run locally

Use Node.js 24; verified with Node 24.13.1. The browser needs working WebGL2. A desktop browser and mouse are suitable for precise posing.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Run commands from the repository root.

```sh
npm run test:setup
npm test
npm run check:docs
npm run build
```

The static site is written to `dist/`. `npm run build:pages` builds the editor and manual below `/MomoPoseForge/`. A push to `main` triggers validation and Pages deployment; see [Development](docs/development.en.md).

Shared layout, appearance, language and UI motion come from `@momo/workbench`. Its fixed package is included in `vendor/`; a standalone clone only needs `npm ci`, without sibling framework or TextureForge repositories. Do not copy another machine's `node_modules/`. Stop the dev server and rerun `npm ci` if dependencies cannot resolve. Startup and build check the required framework files.

## License

Copyright (c) 2026 BreezyMomo and contributors. The application is [GPL-3.0-only](LICENSE): commercial use is allowed; distributing modified versions or builds requires GPL compliance, including Corresponding Source and license notices.

Momo-authored creative output and accompanying original shaders, importers, runtime components and helper scripts that we have authority to license are additionally offered under [MIT](licenses/MIT.txt) for integration into commercial projects. User content remains with its owners; third-party code, models, animations and assets retain their own terms. See [Output licensing](OUTPUT-LICENSE.en.md). The editor, complete offline editor HTML, CLI and MCP server remain GPL programs.

## Data, scope and credits

Drafts, favorites and imported resources live in this browser's site storage. Computers, browsers, ports and hosted URLs do not share them automatically. Clearing site data can remove local work; save complete projects for backup. The editor does not run an online AI model; exported control images are intended for external workflows.

The official GitHub Pages editor uses Baidu Analytics for basic traffic and completed-export counts. It does not actively report project names, poses, models or image content, and automatic click collection is disabled. Local development and other domains do not load analytics. See [Analytics](docs/development.en.md#official-site-analytics).

Characters may overlap. Automatic inter-character contact, collision avoidance and arbitrary rig retargeting are not implemented. The fox has no human hand poses or sole support. Appearance import requires a compatible rig and does not auto-rig arbitrary models.

Character assets keep their respective licenses and credits:

- [X Bot](web/public/models/XBOT-ASSET.md) / [Y Bot](web/public/models/YBOT-ASSET.md): Adobe Mixamo characters and conversion notes.
- [Fox](web/public/models/fox/FOX-ASSET.md): model, rig, animation and scarf credits.
- [BodyChan / BodyKun](web/public/models/body-figures/BODY-FIGURES.md): vinchau's source assets, source-page CC0 declaration and conversion notes.

The existing [design](docs/product-design-v1.md), [implementation log](docs/implementation-v0.1.md), [references](docs/reference-tools-and-controls.md) and [AI export validation](docs/ai-export-workflow.md) are technical notes in Chinese.
