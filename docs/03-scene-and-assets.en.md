# 03 · Characters and appearances

[简体中文](03-scene-and-assets.md) · [English](03-scene-and-assets.en.md)

[Manual](README.en.md) · [Rigs and posing](02-posing-and-rigs.en.md)

## Add and select actors

Open **Cast** in the top bar. In **Scene characters** on the right, choose a rig to add and click **+**. Each shot can include up to 8 independent characters, including people, foxes and repeated rigs.

![Human and fox in the same scene](images/en/actors.jpg)

*This screenshot shows the previous layout. You can now switch characters on the right in both Cast and Pose.*

Choose a character card or click a selectable surface in the viewport. Each card shows the character name above its rig, so you can distinguish characters that share a rig. Properties, presets, appearance and animation follow the selection. In **Pose**, choose **Manage characters** to open **Cast**. Duplicate creates an independent static-pose copy. You can undo removal. Each shot keeps at least one character.

## Placement, visibility and locking

Choose **Cast → Place character** and use the gizmo or position and heading fields. Return to **Pose joints** for individual joints. Use the eye and lock icons beside each card to control visibility and locking.

- **Hidden** actors stay in the project but are omitted from image and joint exports.
- **Locked** actors still render and export, while editing controls are disabled.
- **Rename** changes the actor name without changing its rig/resource identity.

Cameras, lighting, ground, five views, reference image and props are shared. Depth, normal and mask images preserve mutual occlusion. Actors can intersect; there is no automatic handshake, hug or collision avoidance.

## Switch the rig

The selected character's rig selector replaces only that actor. Other actors remain intact. This session caches that actor's poses for previously used rigs; switching back can restore them. Projects save each actor's current rig and pose, not all alternate rig caches.

Rigs differ in joints, proportions and constraints. Switching is not automatic animation retargeting. Add another instance if you want to keep both characters.

## Character studio

In **Cast**, select a visible, unlocked character and scroll to **Character studio**. Each character keeps its own look. Duplicate a character to try a variation independently.

- **Shape** adjusts head size, torso volume and color. X Bot, Y Bot, BodyChan and BodyKun also offer limb volume. Fox offers tail volume. These changes keep bone lengths, the pose and pins intact.
- **Outfit** combines tops, bottoms, gloves or wristbands, and hats. Fox can wear a vest or harness, neckwear and a tail accessory. Click the color beside a garment to customize it. Choose **None** to remove it. Fitted garments follow the skeleton and may clip during extreme bends.
- **Profiles** lets you name a look and choose **Save new profile**. In another scene, select a character with the same rig and click the profile thumbnail. It applies the name, model and styling while keeping the current pose and position. Use the pencil or trash icon to rename or remove a profile. Previously styled characters stay unchanged.

Profiles are local to this browser and grouped by rig version. Scenes and complete projects save each character's current look. Surface images and GLB files include the chosen garments. To reuse a character on another device, open the complete project there and save a new profile.

## Replace the full model

1. Open **Cast → Character studio → Model**. Switching models resets shape, color and clothing. Save a profile first to keep the current look.
2. Choose a built-in appearance or import a complete GLB / FBX, up to 32 MiB.
3. The file must match the current rig's bone names/hierarchy, use skinned surfaces/clothing and embed its textures.
4. Continue posing after a successful import; the control rig and pose remain.

Export the body and its clothing together before importing. X Bot and Y Bot accept compatible Mixamo hierarchies. Other rigs require their own matching hierarchy. Replacement models support tinting and profiles. Shape and outfit controls are fitted to the five original models listed above. Arbitrary FBX meshes, unskinned objects and VRM are not auto-rigged.

## Dress the shared scene

In **Scene → Scene workshop**, choose Classroom, Lounge, Station or Garden to add props and update the lighting. Existing props stay in place. Combine any of 24 prop types, with up to 32 items per shot. Choose Daylight, Overcast, Sunset, Night or Stage, then adjust light direction, color, intensity and background. See [Scene setup and props](04-animation-and-reference.en.md).

## Manage local resources

Open **Assets → Manage assets**. Browse appearances and external clips by rig, rename them, move them to trash and restore them. Built-in appearances are read-only. Deleting an active clip exits its preview. Appearance source bytes remain available for existing references and undo. Moving an item to trash does not permanently clear browser storage.

The library belongs to this browser's site storage. Use a [complete project](06-workspace-and-storage.en.md) to move custom characters and clips to another device.

Next: [Animation and references](04-animation-and-reference.en.md)
