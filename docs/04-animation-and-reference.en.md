# 04 · Capturing poses, animating shots and building scenes

[简体中文](04-animation-and-reference.md) · [English](04-animation-and-reference.en.md)

[Manual](README.en.md) · [Characters and resources](03-scene-and-assets.en.md)

## Animation sources

- **Fox** includes Survey, Walk and Run clips.
- **X Bot / Y Bot** accept FBX and GLB animations with a compatible Mixamo hierarchy. Supply files you own or have permission to use. The site does not download Mixamo content automatically.
- **BodyChan / BodyKun** support presets, hand poses and manual adjustments. External human motion retargeting is currently unavailable.

Animation import reads motion. **Character appearance import** replaces surfaces and clothing. Arbitrary motion mapping across different rigs is not implemented.

## Capture a frame

1. Select the actor and open **Animation** in the left panel.
2. Select a native clip, or import FBX / GLB on a supported human rig.
3. Play, pause and choose a frame using the slider or previous/next frame buttons.
4. Choose **Capture pose and edit** below playback to turn that frame into an editable static pose.
5. Continue with IK / FK, then save the project.

![Fox playback, frame selection and pose capture](images/en/animation.jpg)

**Return to original pose** cancels preview and restores the pose from before playback. Pausing alone does not capture the pose. Switching actors or rigs ends an uncaptured preview.

Each actor keeps its own clips and playback position. Clip preview moves only the selected actor. Imported motion uses the current character’s bone lengths, so deformation may differ from the source. Turn off **Preview in place** to retain horizontal movement.

## Animate a shot with keys

Capturing a frame gives you an editable pose. To use it in a sequence, open **Pose → Pose timeline**. Try making a character lean down to greet the fox.

1. Select the character, set **Shot time** to zero, pose them standing upright and choose **Set key**.
2. Move to one second, lean the character forward and choose **Set key** again. Recording at the same time updates that actor’s existing key.
3. Select the fox and repeat the process to make it look up. **Key cast** records every visible, unlocked actor together. A shot can hold 96 keys across all actors.
4. Select a diamond and choose **Load pose** to edit it, or change **To next key** to adjust the transition. Use the play button to preview from this shot.
5. In **Storyboard**, set the duration and **Next shot** transition, then choose **Play storyboard**. Changing duration scales the times of the keys within the shot.

Keys belong to an actor and rig. Switching rigs keeps the original rig’s keys available when you switch back. Motion can blend between shots for the same actor on the same rig. Camera transitions require matching projections. Props and lighting switch at the start of the next shot.

## Set the scene and adjust lighting

In **Scene → Scene workshop**, choose Classroom, Lounge, Station or Garden. A set adds editable props and applies its lighting. Existing props and actors stay in place. A single undo restores the previous scene. If the set needs more space than you have, remove unused props first.

**Mood and light** offers Daylight, Overcast, Sunset, Night and Stage. Open **Edit light and backdrop** to aim the key light, set key, fill and ambient intensity, pick key and fill colors, and change the sky, horizon and floor colors. Toggle the floor and shadows independently. The reset button restores studio lighting and paper while keeping your props.

All actors in a shot share its set and lighting. Scene JSON and full projects preserve both. **Opaque surface images** include the sky and floor. Transparent surface images keep the lighting on actors and props and omit the sky and floor. Line art, depth, normals and masks also omit those layers. A whole-scene GLB carries visible props. Set up the lights and background in your destination software.

## Edit props and position limbs

**Scene → Props** offers 24 objects in Furniture, Shapes, Interior and Outdoor. Each shot holds up to 32 props, including hidden ones. Select a prop to edit its position, dimensions, heading and color. The buttons on its row show, hide, duplicate or remove it. Positions use the bottom center as the origin. Chair height measures the seat. If a back wall blocks a rear view, hide the corresponding box in the list.

On supported human rigs, select a prop with contact points, choose a wrist or foot and apply the placement. Successful placement pins the endpoint in world space. An unreachable target leaves the previous pose intact. After moving a prop, unpin and position the limb again. Adjust sitting, gripping and collisions manually. Fox supports four-paw IK, pins and FK adjustments. Automatic full-body reach and physical foot contact are unavailable for Fox.

## Use a reference image

In **Scene → Reference image**, import a PNG, JPEG or WebP up to 10 MB. Adjust opacity, uniform scale and position, then lock the reference layer before posing.

This shared 2D layer does not recognize bodies or generate poses. It is saved with the project but excluded from surface, line art, skeleton, depth, normal and mask images. Pose undo retains the current reference layer.

Continue to [Cameras, five views and export](05-camera-and-export.en.md).
