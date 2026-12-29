import * as THREE from 'three';
import type { ActorState, VisibleSocketSlot } from '../core/stateTypes.ts';
import { getItemOrThrow, getRoleOrThrow } from '../data/registry.ts';
import { AssetLoader, createItemFallbackMesh } from './AssetLoader.ts';

export interface WorkerRig {
  root: THREE.Group;
  visualPivot: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  sockets: Record<VisibleSocketSlot, THREE.Object3D>;
  attachedIds: Record<VisibleSocketSlot, string | null>;
  steamGroup: THREE.Group;
  workaholicRing: THREE.Mesh;
  rootRing: THREE.Mesh;
  crazyRing: THREE.Mesh;
  proBeacon: THREE.Mesh;
}

const SOCKET_OFFSETS: Record<VisibleSocketSlot, [number, number, number]> = {
  slot_face: [0, 1.06, 0.25],
  slot_back: [0, 0.56, -0.25],
  slot_waist: [0.24, 0.34, 0.05],
  slot_hand: [0.3, 0.52, 0.22]
};

export function createWorkerRig(actor: ActorState, loader: AssetLoader): WorkerRig {
  const role = getRoleOrThrow(actor.roleId);
  const root = new THREE.Group();
  root.name = `worker_${actor.id}`;

  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  const bodyMat = new THREE.MeshStandardMaterial({ color: role.bodyColor, roughness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: role.accentColor, roughness: 0.45 });

  // Graybox fallback body wrapped cleanly so char_worker.glb replaces it with zero overlap
  const fallbackCharGroup = new THREE.Group();
  fallbackCharGroup.name = 'fallback_char_worker';

  // Torso (height ~0.62)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.62, 10), bodyMat);
  torso.position.y = 0.44;
  torso.castShadow = true;
  fallbackCharGroup.add(torso);

  // Q-style big head (height reaches ~1.35m)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), headMat);
  head.position.y = 1.05;
  head.castShadow = true;
  fallbackCharGroup.add(head);

  // Simple eyes facing +Z
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });
  const eyeGeom = new THREE.BoxGeometry(0.06, 0.07, 0.03);
  const leftEye = new THREE.Mesh(eyeGeom, eyeMat);
  leftEye.position.set(-0.09, 1.08, 0.21);
  const rightEye = new THREE.Mesh(eyeGeom, eyeMat);
  rightEye.position.set(0.09, 1.08, 0.21);
  fallbackCharGroup.add(leftEye, rightEye);

  // Role micro-accessory (tie / cup / cyber visor)
  const accessory = new THREE.Mesh(
    role.id === 'prompter'
      ? new THREE.BoxGeometry(0.38, 0.1, 0.08)
      : new THREE.BoxGeometry(0.1, 0.26, 0.06),
    accentMat
  );
  accessory.position.set(0, role.id === 'prompter' ? 1.08 : 0.52, 0.24);
  fallbackCharGroup.add(accessory);

  const modelWrap = loader.getOrCreateModel('char_worker', () => fallbackCharGroup);
  modelWrap.name = 'char_worker_model';
  visualPivot.add(modelWrap);

  // Role ground ring so all 4 workers remain visually distinct while sharing char_worker.glb
  const roleRing = new THREE.Mesh(
    new THREE.RingGeometry(actor.isPlayer ? 0.42 : 0.36, actor.isPlayer ? 0.54 : 0.45, 24),
    new THREE.MeshBasicMaterial({
      color: actor.isPlayer ? '#38bdf8' : role.bodyColor,
      transparent: !actor.isPlayer,
      opacity: actor.isPlayer ? 1.0 : 0.65,
      side: THREE.DoubleSide
    })
  );
  roleRing.rotation.x = -Math.PI / 2;
  roleRing.position.y = 0.03;
  root.add(roleRing);

  // 4 Standard Empty Sockets
  const sockets = {} as Record<VisibleSocketSlot, THREE.Object3D>;
  (Object.keys(SOCKET_OFFSETS) as VisibleSocketSlot[]).forEach((slotKey) => {
    const [x, y, z] = SOCKET_OFFSETS[slotKey];
    const node = new THREE.Object3D();
    node.name = slotKey;
    node.position.set(x, y, z);
    visualPivot.add(node);
    sockets[slotKey] = node;
  });

  // Overheat steam puffs
  const steamGroup = new THREE.Group();
  const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08 + i * 0.02, 8, 8), steamMat);
    puff.position.set((i - 1) * 0.14, 1.48 + i * 0.16, 0);
    steamGroup.add(puff);
  }
  steamGroup.visible = false;
  visualPivot.add(steamGroup);

  // Status rings & beacon
  const workaholicRing = new THREE.Mesh(
    new THREE.RingGeometry(role.auraRadius - 0.1, Math.max(0.2, role.auraRadius), 32),
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  workaholicRing.rotation.x = -Math.PI / 2;
  workaholicRing.position.y = 0.02;
  workaholicRing.visible = role.auraHeatPerSecToOthers > 0;
  root.add(workaholicRing);

  const rootRing = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.88, 24),
    new THREE.MeshBasicMaterial({ color: '#ec4899', transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  rootRing.rotation.x = -Math.PI / 2;
  rootRing.position.y = 0.04;
  rootRing.visible = false;
  root.add(rootRing);

  const crazyRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 24),
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.75, side: THREE.DoubleSide })
  );
  crazyRing.rotation.x = -Math.PI / 2;
  crazyRing.position.y = 0.05;
  crazyRing.visible = false;
  root.add(crazyRing);

  const proBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.35, 3.8, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  proBeacon.position.y = 2.1;
  proBeacon.visible = false;
  root.add(proBeacon);

  return {
    root,
    visualPivot,
    bodyMat,
    headMat,
    sockets,
    attachedIds: { slot_face: null, slot_back: null, slot_waist: null, slot_hand: null },
    steamGroup,
    workaholicRing,
    rootRing,
    crazyRing,
    proBeacon
  };
}

export function syncWorkerRig(
  rig: WorkerRig,
  actor: ActorState,
  elapsedSec: number,
  loader: AssetLoader
): void {
  rig.root.visible = !actor.escaped;
  if (actor.escaped) return;

  rig.root.position.set(actor.position.x, 0, actor.position.z);
  const yaw = Math.atan2(actor.facing.x, actor.facing.z);
  rig.root.rotation.y = yaw;

  // Procedural animation matching the 9 AnimationId states
  rig.visualPivot.position.set(0, 0, 0);
  rig.visualPivot.rotation.set(0, 0, 0);
  switch (actor.anim) {
    case 'walk':
      rig.visualPivot.position.y = Math.abs(Math.sin(elapsedSec * 10)) * 0.08;
      rig.visualPivot.rotation.z = Math.sin(elapsedSec * 10) * 0.06;
      break;
    case 'walk_panic':
      rig.visualPivot.position.y = Math.abs(Math.sin(elapsedSec * 16)) * 0.12;
      rig.visualPivot.rotation.z = Math.sin(elapsedSec * 22) * 0.12;
      break;
    case 'typing':
      rig.visualPivot.position.y = -0.05;
      rig.visualPivot.rotation.x = 0.16 + Math.sin(elapsedSec * 24) * 0.04;
      break;
    case 'slip_fall':
      rig.visualPivot.rotation.x = -Math.PI * 0.42;
      rig.visualPivot.position.y = 0.25;
      break;
    case 'crazy_run':
      rig.visualPivot.position.y = Math.abs(Math.sin(elapsedSec * 20)) * 0.18;
      rig.visualPivot.rotation.z = Math.sin(elapsedSec * 28) * 0.22;
      break;
    case 'mask_shatter':
      rig.visualPivot.rotation.x = -0.25;
      break;
    case 'throw_slap':
      rig.visualPivot.rotation.x = 0.3;
      break;
    case 'interact':
      rig.visualPivot.position.y = 0.06;
      break;
    case 'idle':
    default:
      rig.visualPivot.position.y = Math.sin(elapsedSec * 2.5) * 0.02;
      break;
  }

  // Head color shifts toward red when overheating
  const heatRatio = Math.max(0, Math.min(1, actor.heat / 100));
  rig.headMat.color.setRGB(1.0, 0.84 - heatRatio * 0.48, 0.67 - heatRatio * 0.48);

  rig.steamGroup.visible = actor.heat >= 75 || actor.isCrazy;
  if (rig.steamGroup.visible) {
    rig.steamGroup.children.forEach((child, idx) => {
      child.position.y = 1.45 + ((elapsedSec * 1.4 + idx * 0.33) % 0.6);
    });
  }

  rig.rootRing.visible = actor.controls.rootSec > 0;
  rig.crazyRing.visible = actor.isCrazy;
  if (actor.isCrazy) {
    const scale = 1 + (Math.sin(elapsedSec * 12) * 0.2 + 0.2);
    rig.crazyRing.scale.set(scale, scale, 1);
  }
  rig.proBeacon.visible = actor.proUnlimitedTimerSec > 0;
  rig.workaholicRing.visible = getRoleOrThrow(actor.roleId).auraHeatPerSecToOthers > 0 && !actor.isCrazy;

  // Diff and mount visible socket attachments
  (['slot_face', 'slot_back', 'slot_waist', 'slot_hand'] as VisibleSocketSlot[]).forEach((slotKey) => {
    const desiredId = actor.slots[slotKey];
    if (rig.attachedIds[slotKey] === desiredId) return;
    rig.attachedIds[slotKey] = desiredId;
    const node = rig.sockets[slotKey];
    node.clear();
    if (desiredId) {
      const def = getItemOrThrow(desiredId);
      const mesh = loader.getOrCreateModel(desiredId, () => createItemFallbackMesh(def));
      mesh.scale.setScalar(slotKey === 'slot_face' ? 0.68 : slotKey === 'slot_back' ? 0.82 : 0.72);
      if (slotKey === 'slot_back' && (desiredId === 'pot_v18' || desiredId === 'anti_pot')) {
        mesh.rotation.x = Math.PI / 2;
      }
      node.add(mesh);
    }
  });
}
