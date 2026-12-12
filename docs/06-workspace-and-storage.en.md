# 06 · Workspace and saving

[简体中文](06-workspace-and-storage.md) · [English](06-workspace-and-storage.en.md)

[Manual](README.en.md) · [FAQ](faq.en.md)

## Arrange panels

On desktop, the default layout puts the viewport and cameras on the left. The right panel changes as you switch between **Cast**, **Pose**, **Scene**, **Storyboard** and **Assets** in the top bar. Open **Pose library** from **Pose** or **Layout**. Choose **Layout → Classic three columns** to keep both side panels open. Use **Focus mode** to inspect the composition and press **Esc** to return.

Drag a panel tab and release over a docking target to split, merge into tabs or create an in-page floating panel. Resize with dividers. Restore closed panels, select presets or save named layouts using **Layout**.

Layout changes do not rebuild actors or clear their poses. Narrow screens primarily use tabs: open the library or properties you need, then return to the viewport. Preset columns adapt to panel width.

## Appearance and language

The top **Appearance** control exposes the theme, control style, tabs and density supported by this workspace. Preview changes, save to retain them or cancel to restore the prior selection. UI appearance does not change character colors, projects or exported images.

The language selector supports Simplified Chinese and English. Fixed UI text and the manual link follow the selection; your actor, project and favorite names are not translated. Some solver/file-validation messages may still be in Chinese.

Layout, appearance and language are site preferences, outside project data and pose undo.

## Help menu

The top **Help** dropdown follows TextureForge: **Quick guide** opens controls in the current page; **Illustrated user manual** and **Frequently asked questions** open the matching language documentation in new tabs; **GitHub repository** opens the project home.

![Top-bar Help menu](images/en/help-menu.jpg)

*This screenshot shows the previous layout.*

Click outside, move keyboard focus out or press Escape to dismiss. Enter / Space opens it, Tab reaches the entries, and Escape returns focus to Help. The quick guide follows the selected rig's controls without changing actor poses or project data.

## Arrange shots on a storyboard

A storyboard holds up to 12 shots. Each keeps its own cast, poses, props, cameras, text and keyframes. You can plan the story with still images first and add keys to the shots that need motion.

1. Set up the first shot, open **Storyboard**, enter a **Shot name** and press **Enter**.
2. Set **Duration (s)** between 0.1 and 60 seconds. The default is 2 seconds. Expand **Script** to add dialogue, narration and director’s notes. Dialogue and narration allow up to 600 characters each, and notes allow 2,000. Click outside the field or press **Ctrl / Cmd + Enter** to apply the text. **Esc** discards uncommitted text.
3. Choose **Duplicate shot**, then **Pose this shot**. The copy keeps the scene, editing pose, duration and transition. Its script, notes and key tracks start empty. Adjust the pose or switch to **Scene** to reframe the camera. The previous shot stays intact.
4. Return to **Storyboard** and select a thumbnail or use the arrows to switch shots. Choose **Earlier** or **Later** to reorder them. The trash icon removes the current shot. At least one shot remains.

**Next shot** defaults to **Cut**. Choose **Linear** or **Smooth** to blend into the next shot’s opening pose over the time remaining in the current shot. This requires the same actor instance, rig and calibration version. Cameras blend when they use the same projection. Rig changes, cast changes and projection switches take effect at the shot boundary. The final shot holds its last pose.

## Record motion for an actor

Try a two-second shot in which Fox follows a scent and then looks up.

1. Open **Pose → Pose timeline**, select Fox and set **Shot time** to 0. Apply **Sniff** and choose **Set key**.
2. Set the time to 1.5 seconds, apply **Look up** and record another key. Select the first diamond and set **To next key** to **Smooth**. With **Next shot** set to **Cut**, Fox holds the raised head for the last half-second.
3. Choose **Play from this shot** to check the timing. To revise a key, select its diamond, choose **Load pose**, make your changes and click **Update key**. Moving the cursor or selecting a diamond sets the recording position and leaves your editing pose intact.

Each actor has an independent track. **Key cast** records one key per visible, unlocked actor and replaces existing keys at the same time on those tracks. A shot holds up to 96 keys across all tracks. Use **Move to** to move a key to an unoccupied time on its track. The trash icon removes the selected key. Changing shot duration scales all key times in that shot.

Switching rigs preserves the original rig’s keys. Switch back to edit them. Removing an actor also removes that actor’s keys from the shot. Tracks record placement, orientation and pose. Appearance, scenery and props belong to the shot. Motion blends the recorded joint transforms without solving pins again on every frame. To maintain a hand or foot contact, check the intermediate poses and add keys where needed.

## Preview and share a storyboard

- **Play storyboard** starts at the beginning. Click a shot name or drag the playhead to jump. You can pause, loop, change playback speed and toggle dialogue and narration. Speed changes affect only the preview. Closing the player returns to your editing scene. Dialogue and narration appear as captions. Director’s notes stay out of playback.
- **Export animated storyboard** saves a looping animated PNG (APNG). Choose a frame rate for motion and camera transitions, or **One per shot** to hold each opening frame for the shot duration. Mixed sizes are centered with margins. Choose line art, transparency and captions as needed. Captions include dialogue and narration. Notes stay off screen. The limits are 240 frames, 120 megapixels and 96 MiB. If you only see the first frame, open the image in a browser that supports APNG.
- **Download storyboard PNG** combines numbered editing previews, shot names, narration and dialogue on one page. It omits director’s notes. Each preview is up to 640 pixels on its longest side. Open any shot with a missing preview to refresh it. If the editing pose differs from the zero-second key, the sheet and the first playback frame will differ too.
- For the opening frame of each shot, a PNG sequence or a sprite atlas, use [Batch export in Assets](05-camera-and-export.en.md#batch-export). Its ZIP manifest includes dialogue, narration and director’s notes. Check these before sharing.

## Choose a save format

| Method | Contents | Use |
| --- | --- | --- |
| Automatic draft | All shots, selection, text, timing and keys, with resources in the local library | Resume in the same browser at the same address |
| Complete `.poseforge` | All shots and timelines, current selection, custom appearances from every shot and selected external clips | Transfer, sharing and backup |
| Lightweight `.scene.json` | The current editing scene and asset references, without script, keys or other shots | Transfer one scene to a browser with the same resources |
| Pose favorites | Compatible pose and thumbnail | Apply to the selected actor without replacing the scene |
| Hand favorites | Hand shape | Reuse fingers or transfer a hand library |
| Images and data ZIP | The current shot’s images, controls, manifest and optional scene JSON | Drawing or compositing with multiple views |
| Batch ZIP | Samples from a selected range of shots and their manifest | Editing, game art or external AI workflows |

Duplicating or renaming a shot, changing its timing or script, or recording keys switches the complete project to v3. The timeline is saved even for a single shot. Scenes with an untouched storyboard continue to use v2. Legacy `.pose.json` and v1 bundles open as single-actor scenes.

Complete bundles support up to 128 MiB and 24 distinct external clips. The active shot at save time determines the available external clips and playback bookmarks. Custom appearances from other shots are included, with repeated assets stored once. The receiving app supplies built-in models and must support the corresponding rig versions.

An image ZIP or lightweight JSON is not a full resource backup. Transfer a `.poseforge` and verify it on the receiving device.

## Continue on another device

1. Choose **Save project**, select external clips, then click **Download project bundle**. Each actor's current external clip in the active shot is selected by default.
2. Transfer the downloaded file.
3. On the other device, choose **Open project**.
4. Check the cast, appearances, script, keys and clip bookmarks across shots. Choose **Play storyboard** to verify timing.

Project loading validates resources before replacing the scene; failure retains the current scene. Loading stays in static edit mode instead of playing every actor. Session undo stacks and cached poses for alternate rigs are not transferred.

## Local storage and recovery

Storage is scoped by address. `localhost`, `127.0.0.1`, different ports, hosted URLs and different browsers do not share it automatically. Private browsing, permissions and browser cleanup affect persistence.

If a draft exceeds the browser quota, the editor retries with compression. If this also fails, the previous draft remains intact and the editor reports the failure. Clearing site data may remove drafts, favorites, assets and preferences. There is no server copy. Save a complete project before addressing a storage-quota problem.

When a local draft's optional appearance is unavailable, recovery can use the original surface while preserving the pose. Other draft-recovery errors retain the original draft rather than overwrite it with an empty scene. Explicit project imports still validate required resources strictly.
