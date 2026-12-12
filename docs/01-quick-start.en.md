# 01 · Quick start

[简体中文](01-quick-start.md) · [English](01-quick-start.en.md)

[Manual](README.en.md) · Next: [Rigs and posing](02-posing-and-rigs.en.md)

## 1. Meet the workspace

Open the [editor](https://breezymomo.github.io/MomoPoseForge/). A fresh visit loads the default human; an existing local draft restores the previous scene.

![PoseForge workspace](images/en/workspace.jpg)

*Screenshots on this page show the previous layout. Use the new top bar to switch workspaces.*

- **Cast** lets you add and place characters, switch rigs, choose outfits and save profiles.
- **Pose** opens by default. Switch characters and choose from up to four suggested presets on the right, then drag controls in the viewport.
- **Scene** lets you choose a set and lighting mood, place props and frame a shot. Select a thumbnail in Five views to inspect that direction in the main viewport.
- **Storyboard** lets you duplicate the current shot and change the pose, framing or dialogue for the next one. Use **Play storyboard** to check the timing.
- **Assets** offers images, control data, GLB downloads and batch exports.

On desktop, choose **Layout → Classic three columns** to keep both side panels open. On narrow screens, choose **Pose library**, **Cameras** or **Properties**, then **Back to canvas**. Enter **Focus mode** to inspect the composition and press **Esc** to return.

## 2. Start from a preset

1. Start with the default human or open **Cast** and choose X Bot, Y Bot, BodyChan, BodyKun or Fox for the selected character.
2. Choose a preset in **Pose**. For more options, open **Pose library** from the right panel or **Layout**. The full library opens on the left and supports search and filters for human presets.
3. Select a viewport control or use the body-part list in Properties.
4. Press **W** for Move and drag an axis, or **E** for Rotate and drag a ring.
5. Refine numeric values on the right. **Ctrl Z** undoes a drag; **Ctrl Shift Z** redoes it.

Supported hand/foot IK bends the limb with its endpoint. Heads, spines, tails and fingers are generally rotated with FK. See [Rigs and posing](02-posing-and-rigs.en.md) for actual capabilities.

## 3. Navigate and place characters

**Camera**: hold the right mouse button inside the viewport, look with the mouse and move with WASD. Q moves down, E moves up, Shift speeds up. Release the button to restore W/E posing shortcuts. Middle-drag pans, the wheel zooms, and F focuses.

Choose **Cast → Place character** to move the actor or adjust its heading. Pins move with it. Return to **Pose joints** to edit the body. Moving the pelvis alone tries to retain hand and foot support.

For a second shot, choose **Storyboard → Duplicate shot**, then **Pose this shot**. Try changing a standing pose to a wave. Return to the storyboard and select the first shot to see the original pose. See [Workspace and saving](06-workspace-and-storage.en.md#arrange-shots-on-a-storyboard) to keep the whole sequence.

For a moving shot, select the fox. In **Pose → Pose timeline**, key a sniffing pose at zero seconds. Set the time to 1.5 seconds, choose a head-up preset and click **Set key** again. In **Storyboard**, choose **Play storyboard**. To share it, choose **Export animated storyboard**, toggle captions and click **Export APNG**.

## 4. Save an editable project

1. Name the project in the top bar.
2. Choose **Save project** and select any external animation clips to include.
3. Choose **Download project bundle** to save a `.poseforge` file.
4. On another device, choose **Open project** and select that file.

Automatic drafts belong to this browser and site. A complete project saves every shot. Lightweight JSON saves only the current shot and omits custom appearance files.

## 5. Export references

For one image, open **Assets → Current view** and select **Surface PNG** or **Line art PNG**. To export a set, follow these steps.

1. Check the five views for cropping.
2. Choose **Export**, set the current/five views, output dimensions and channels.
3. Use shaded surfaces or line art for drawing. Choose skeleton, depth or normals when your external AI workflow needs them.
4. Download and extract the ZIP. Save a project separately to retain editing resources.

![Export settings and image previews](images/en/export.jpg)

Next: [Rigs and posing](02-posing-and-rigs.en.md) · [Choosing export channels](05-camera-and-export.en.md)
