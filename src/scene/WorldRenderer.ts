import * as THREE from 'three';
import { OFFICE_BOUNDS, OFFICE_ZONES } from '../core/mapLayout.ts';
import type { MatchState, SceneObjectState } from '../core/stateTypes.ts';
import { getItemOrThrow } from '../data/registry.ts';
import { AssetLoader, createItemFallbackMesh } from './AssetLoader.ts';
import { createWorkerRig, syncWorkerRig, type WorkerRig } from './SocketRig.ts';

interface SceneObjectVisual {
  group: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  doorPivot?: THREE.Group;
  doorRightPivot?: THREE.Group;
  fakeTapeMesh?: THREE.Mesh;
  beamMesh?: THREE.Mesh;
}

export class WorldRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly loader = new AssetLoader();

  private readonly workerRigs = new Map<string, WorkerRig>();
  private readonly sceneObjVisuals = new Map<string, SceneObjectVisual>();
  private readonly pickupMeshes = new Map<string, THREE.Object3D>();
  private readonly zoneMeshes = new Map<string, THREE.Group>();

  private bossGroup!: THREE.Group;
  private bossHeadMat!: THREE.MeshStandardMaterial;
  private bossVisualPivot!: THREE.Group;
  private shakeTimerSec = 0;

  constructor(canvas: HTMLCanvasElement, initialState: MatchState) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    this.camera.position.set(0, 14.5, 13.5);
    this.camera.lookAt(0, 0, 0);

    this.scene.background = new THREE.Color('#0f172a');
    this.addLights();
    this.buildMatchContent(initialState);
    this.resize();
  }

  resetMatch(state: MatchState): void {
    this.scene.clear();
    this.workerRigs.clear();
    this.sceneObjVisuals.clear();
    this.pickupMeshes.clear();
    this.zoneMeshes.clear();
    this.shakeTimerSec = 0;

    this.addLights();
    this.buildMatchContent(state);
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight('#f8fafc', '#334155', 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fffbeb', 1.15);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    this.scene.add(sun);
  }

  private buildMatchContent(state: MatchState): void {
    this.buildOfficeEnvironment();
    this.buildSceneObjects(state.sceneObjects);
    this.buildBoss(state.boss.kind);

    for (const actor of state.actors) {
      const rig = createWorkerRig(actor, this.loader);
      this.workerRigs.set(actor.id, rig);
      this.scene.add(rig.root);
    }
  }

  private buildOfficeEnvironment(): void {
    const w = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
    const d = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;

    // Zone floor pads
    for (const z of OFFICE_ZONES) {
      const zw = z.maxX - z.minX;
      const zd = z.maxZ - z.minZ;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(zw, 0.1, zd),
        new THREE.MeshStandardMaterial({ color: z.floorColor, roughness: 0.9 })
      );
      pad.position.set((z.minX + z.maxX) * 0.5, -0.05, (z.minZ + z.maxZ) * 0.5);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }

    const grid = new THREE.GridHelper(Math.max(w, d), 20, '#94a3b8', '#cbd5e1');
    grid.position.y = 0.01;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    this.scene.add(grid);

    // Low perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
    const walls: [number, number, number, number, number][] = [
      [0, -d / 2 - 0.15, w + 0.6, 1.1, 0.3],
      [0, d / 2 + 0.15, w + 0.6, 0.35, 0.3],
      [-w / 2 - 0.15, 0, 0.3, 1.1, d],
      [w / 2 + 0.15, 0, 0.3, 1.1, d]
    ];
    for (const [x, z, bw, bh, bd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
      wall.position.set(x, bh * 0.5, z);
      wall.receiveShadow = true;
      this.scene.add(wall);
    }
  }

  private buildSceneObjects(objects: SceneObjectState[]): void {
    for (const obj of objects) {
      const group = new THREE.Group();
      group.position.set(obj.position.x, 0, obj.position.z);
      const indicatorMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.35
      });

      const visual: SceneObjectVisual = { group, indicatorMat };

      if (obj.kind === 'workstation') {
        const fallbackDeskGroup = new THREE.Group();
        const desk = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.72, 0.9),
          new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 })
        );
        desk.position.y = 0.36;
        desk.castShadow = true;
        desk.receiveShadow = true;
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.08), indicatorMat);
        monitor.position.set(0, 0.98, -0.2);
        fallbackDeskGroup.add(desk, monitor);

        const deskModel = this.loader.getOrCreateModel('prop_desk', () => fallbackDeskGroup);
        const statusBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), indicatorMat);
        statusBeacon.position.set(0, 1.38, -0.2);
        group.add(deskModel, statusBeacon);
      } else if (obj.kind === 'toilet_stall') {
        const fallbackToiletGroup = new THREE.Group();
        const boothMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.6 });
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 1.6), boothMat);
        leftWall.position.set(-0.78, 0.9, 0);
        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 1.6), boothMat);
        rightWall.position.set(0.78, 0.9, 0);
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.14), boothMat);
        backWall.position.set(0, 0.9, -0.75);
        const toiletBowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.22, 0.48, 10),
          new THREE.MeshStandardMaterial({ color: '#f8fafc' })
        );
        toiletBowl.position.set(0, 0.24, -0.35);

        const doorPivot = new THREE.Group();
        doorPivot.position.set(-0.72, 0, 0.75);
        const doorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.42, 1.55, 0.08),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 })
        );
        doorMesh.position.set(0.71, 0.82, 0);
        doorPivot.add(doorMesh);
        fallbackToiletGroup.add(leftWall, rightWall, backWall, toiletBowl, doorPivot);

        const toiletModel = this.loader.getOrCreateModel('prop_toilet', () => fallbackToiletGroup);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), indicatorMat);
        lamp.position.set(0, 1.9, 0.72);

        const fakeTapeMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.16, 0.12),
          new THREE.MeshBasicMaterial({ color: '#facc15' })
        );
        fakeTapeMesh.position.set(0, 1.0, 0.80);
        fakeTapeMesh.rotation.z = 0.18;
        fakeTapeMesh.visible = false;

        group.add(toiletModel, lamp, fakeTapeMesh);
        visual.doorPivot = doorPivot;
        visual.fakeTapeMesh = fakeTapeMesh;
      } else if (obj.kind === 'coffee_machine') {
        const counter = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.78, 0.85),
          new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 })
        );
        counter.position.y = 0.39;
        const machine = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.55, 0.45),
          new THREE.MeshStandardMaterial({ color: '#1e293b' })
        );
        machine.position.set(0, 1.05, 0);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), indicatorMat);
        lamp.position.set(0, 1.4, 0.15);
        group.add(counter, machine, lamp);
      } else if (obj.kind === 'pro_desk') {
        const desk = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.76, 1.0),
          new THREE.MeshStandardMaterial({ color: '#ca8a04', metalness: 0.35, roughness: 0.4 })
        );
        desk.position.y = 0.38;
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.08), indicatorMat);
        monitor.position.set(0, 1.04, -0.22);
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.55, 3.6, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.25, side: THREE.DoubleSide })
        );
        beam.position.y = 2.0;
        beam.visible = false;
        group.add(desk, monitor, beam);
        visual.beamMesh = beam;
      } else if (obj.kind === 'elevator') {
        const frameMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.4 });
        const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.3, 0.6), frameMat);
        leftPillar.position.set(-1.35, 1.15, 0);
        const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.3, 0.6), frameMat);
        rightPillar.position.set(1.35, 1.15, 0);
        const header = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.4, 0.6), frameMat);
        header.position.set(0, 2.3, 0);

        const doorMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.35 });
        const leftDoorPivot = new THREE.Group();
        const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.0, 0.14), doorMat);
        leftDoor.position.set(-0.59, 1.0, 0);
        leftDoorPivot.add(leftDoor);

        const rightDoorPivot = new THREE.Group();
        const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.0, 0.14), doorMat);
        rightDoor.position.set(0.59, 1.0, 0);
        rightDoorPivot.add(rightDoor);

        const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.2), indicatorMat);
        beacon.position.set(0, 2.32, 0.28);

        group.add(leftPillar, rightPillar, header, leftDoorPivot, rightDoorPivot, beacon);
        visual.doorPivot = leftDoorPivot;
        visual.doorRightPivot = rightDoorPivot;
      }

      this.scene.add(group);
      this.sceneObjVisuals.set(obj.id, visual);
    }
  }

  private buildBoss(kind: MatchState['boss']['kind']): void {
    this.bossGroup = new THREE.Group();
    this.bossVisualPivot = new THREE.Group();
    this.bossGroup.add(this.bossVisualPivot);

    const suit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: kind === 'boss_ai' ? '#475569' : '#0f172a', roughness: 0.45 })
    );
    suit.position.y = 0.55;
    suit.castShadow = true;

    this.bossHeadMat = new THREE.MeshStandardMaterial({
      color: kind === 'boss_ai' ? '#ef4444' : '#fdba74',
      emissive: kind === 'boss_ai' ? '#ef4444' : '#000000',
      emissiveIntensity: kind === 'boss_ai' ? 0.55 : 0
    });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), this.bossHeadMat);
    head.position.y = 1.24;
    head.castShadow = true;

    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.36, 0.08),
      new THREE.MeshStandardMaterial({ color: '#dc2626' })
    );
    tie.position.set(0, 0.65, 0.3);

    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.3, 36),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.y = 0.02;

    this.bossVisualPivot.add(suit, head, tie);
    this.bossGroup.add(dangerRing);
    this.scene.add(this.bossGroup);
  }

  triggerShake(durationSec = 0.25): void {
    this.shakeTimerSec = Math.max(this.shakeTimerSec, durationSec);
  }

  sync(state: MatchState, dt: number): void {
    // Follow player smoothly
    const player = state.actors.find((a) => a.isPlayer) ?? state.actors[0];
    if (player) {
      const targetCamX = player.position.x * 0.45;
      const targetCamZ = player.position.z * 0.45 + 12.2;
      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 6);
      this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 6);
      if (this.shakeTimerSec > 0) {
        this.shakeTimerSec = Math.max(0, this.shakeTimerSec - dt);
        this.camera.position.x += (Math.random() - 0.5) * 0.35;
      }
      this.camera.lookAt(player.position.x * 0.35, 0.4, player.position.z * 0.35);
    }

    // Sync actors
    for (const actor of state.actors) {
      const rig = this.workerRigs.get(actor.id);
      if (rig) syncWorkerRig(rig, actor, state.elapsedSec, this.loader);
    }

    // Sync boss
    this.bossGroup.position.set(state.boss.position.x, 0, state.boss.position.z);
    this.bossGroup.rotation.y = Math.atan2(state.boss.facing.x, state.boss.facing.z);
    if (state.boss.slipSec > 0) {
      this.bossVisualPivot.rotation.x = -Math.PI * 0.42;
      this.bossVisualPivot.position.y = 0.3;
    } else {
      this.bossVisualPivot.rotation.x = 0;
      this.bossVisualPivot.position.y = Math.abs(Math.sin(state.elapsedSec * 9)) * 0.08;
    }

    // Sync scene object visual states
    for (const obj of state.sceneObjects) {
      const vis = this.sceneObjVisuals.get(obj.id);
      if (!vis) continue;
      if (obj.kind === 'workstation') {
        const col = obj.state === 'working' ? '#22d3ee' : obj.state === 'rate_limited_429' ? '#ef4444' : '#3b82f6';
        vis.indicatorMat.color.set(col);
        vis.indicatorMat.emissive.set(col);
      } else if (obj.kind === 'toilet_stall') {
        const col =
          obj.state === 'locked'
            ? '#ef4444'
            : obj.state === 'occupied'
              ? '#f59e0b'
              : obj.state === 'fake_broken'
                ? '#facc15'
                : '#22c55e';
        vis.indicatorMat.color.set(col);
        vis.indicatorMat.emissive.set(col);
        if (vis.doorPivot) {
          vis.doorPivot.rotation.y = obj.state === 'open' ? -0.95 : 0;
        }
        if (vis.fakeTapeMesh) {
          vis.fakeTapeMesh.visible = obj.state === 'fake_broken';
        }
        vis.group.position.x =
          obj.state === 'locked'
            ? obj.position.x + Math.sin(state.elapsedSec * 45) * 0.03
            : obj.position.x;
      } else if (obj.kind === 'coffee_machine') {
        const col = obj.state === 'ready' ? '#22c55e' : '#64748b';
        vis.indicatorMat.color.set(col);
        vis.indicatorMat.emissive.set(col);
      } else if (obj.kind === 'pro_desk') {
        const col = obj.state === 'cut_offline' ? '#ef4444' : obj.state === 'occupied' ? '#facc15' : '#22c55e';
        vis.indicatorMat.color.set(col);
        vis.indicatorMat.emissive.set(col);
        if (vis.beamMesh) vis.beamMesh.visible = obj.state === 'occupied';
      } else if (obj.kind === 'elevator') {
        const isOpen = obj.state === 'countdown_open' || obj.state === 'fast_closing';
        const col = obj.state === 'fast_closing' ? '#ef4444' : isOpen ? '#22c55e' : '#64748b';
        vis.indicatorMat.color.set(col);
        vis.indicatorMat.emissive.set(col);
        const slideOffset = isOpen ? 0.95 : 0;
        if (vis.doorPivot && vis.doorRightPivot) {
          vis.doorPivot.position.x = -slideOffset;
          vis.doorRightPivot.position.x = slideOffset;
        }
      }
    }

    // Sync world pickups
    const activePickupIds = new Set(state.pickups.map((p) => p.id));
    for (const [id, mesh] of this.pickupMeshes) {
      if (!activePickupIds.has(id)) {
        this.scene.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }
    for (const pickup of state.pickups) {
      let mesh = this.pickupMeshes.get(pickup.id);
      if (!mesh) {
        const def = getItemOrThrow(pickup.itemId);
        mesh = this.loader.getOrCreateModel(pickup.itemId, () => createItemFallbackMesh(def));
        this.scene.add(mesh);
        this.pickupMeshes.set(pickup.id, mesh);
      }
      mesh.position.set(pickup.position.x, 0.35 + Math.sin(state.elapsedSec * 4 + pickup.position.x) * 0.08, pickup.position.z);
      mesh.rotation.y = state.elapsedSec * 1.8;
    }

    // Sync world zones
    const activeZoneIds = new Set(state.zones.map((z) => z.id));
    for (const [id, grp] of this.zoneMeshes) {
      if (!activeZoneIds.has(id)) {
        this.scene.remove(grp);
        this.zoneMeshes.delete(id);
      }
    }
    for (const zone of state.zones) {
      let grp = this.zoneMeshes.get(zone.id);
      if (!grp) {
        grp = new THREE.Group();
        const color =
          zone.kind === 'wet_floor' ? '#facc15' : zone.kind === 'trap_coffee' ? '#92400e' : '#fb923c';
        const disc = new THREE.Mesh(
          new THREE.RingGeometry(zone.radius * 0.72, zone.radius, 28),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = 0.03;
        const prop = new THREE.Mesh(
          zone.kind === 'wet_floor'
            ? new THREE.ConeGeometry(0.2, 0.45, 4)
            : new THREE.CylinderGeometry(0.16, 0.14, 0.32, 10),
          new THREE.MeshStandardMaterial({ color })
        );
        prop.position.y = 0.22;
        grp.add(disc, prop);
        this.scene.add(grp);
        this.zoneMeshes.set(zone.id, grp);
      }
      grp.position.set(zone.position.x, 0, zone.position.z);
    }

    this.renderer.render(this.scene, this.camera);
  }

  projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const vec = new THREE.Vector3(x, y, z).project(this.camera);
    const width = this.renderer.domElement.clientWidth || window.innerWidth;
    const height = this.renderer.domElement.clientHeight || window.innerHeight;
    return {
      x: (vec.x * 0.5 + 0.5) * width,
      y: (-vec.y * 0.5 + 0.5) * height,
      visible: vec.z >= -1 && vec.z <= 1
    };
  }

  resize(): void {
    const parent = this.renderer.domElement.parentElement;
    const width = parent?.clientWidth || window.innerWidth;
    const height = parent?.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
