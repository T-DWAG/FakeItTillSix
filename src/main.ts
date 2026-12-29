import './ui/styles.css';
import { GameSimulation } from './core/gameState.ts';
import { WorldRenderer } from './scene/WorldRenderer.ts';
import { HudOverlay, type StartConfig } from './ui/HudOverlay.ts';
import { LobbyOverlay } from './ui/LobbyOverlay.ts';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root')!;

let sim = new GameSimulation();
const renderer = new WorldRenderer(canvas, sim.state);
let matchActive = false;
let awardsShown = false;
let activeLobby: LobbyOverlay | null = null;

const triggerShake = () => renderer.triggerShake(0.28);

const hud = new HudOverlay(hudRoot, {
  onUseSlot: (slotIndex) => {
    if (!matchActive) return;
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex });
  },
  onDropFirstSlot: () => {
    if (!matchActive) return;
    sim.dispatch({ type: 'DROP_ITEM', actorId: 'player', slotIndex: 0 });
  },
  onInteractClick: () => {
    if (!matchActive) return;
    sim.dispatch({ type: 'INTERACT', actorId: 'player' });
  },
  onRestartClick: () => {
    matchActive = false;
    openLobby();
  },
  onTriggerScreenShake: triggerShake,
});

function openLobby(): void {
  activeLobby?.close();
  activeLobby = new LobbyOverlay(hudRoot, startNewMatch);
}

function startNewMatch(cfg: StartConfig): void {
  activeLobby = null;
  sim = new GameSimulation({
    playerRoleId: cfg.roleId,
    activeModifiers: cfg.modifiers,
    mvpOnlyItems: cfg.mvpOnlyItems,
  });
  renderer.resetMatch(sim.state);
  renderer.bindSimulation(sim);
  hud.bindSimulation(sim, triggerShake);
  matchActive = true;
  awardsShown = false;
}

openLobby();

// Keyboard Input
const pressedKeys = new Set<string>();

function syncMoveDirection(): void {
  if (!matchActive) return;
  let dx = 0;
  let dz = 0;
  if (pressedKeys.has('w') || pressedKeys.has('arrowup')) dz -= 1;
  if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) dz += 1;
  if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) dx -= 1;
  if (pressedKeys.has('d') || pressedKeys.has('arrowright')) dx += 1;
  sim.dispatch({ type: 'MOVE', actorId: 'player', dir: { x: dx, z: dz } });
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'tab') {
    e.preventDefault();
    hud.toggleColleaguesDrawer();
    return;
  }
  if (!matchActive) return;

  if (key === 'e' || key === ' ') {
    e.preventDefault();
    sim.dispatch({ type: 'INTERACT', actorId: 'player' });
    return;
  }
  if (key === '1' || key === '2' || key === '3') {
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex: Number(key) - 1 });
    return;
  }
  if (key === 'g') {
    sim.dispatch({ type: 'DROP_ITEM', actorId: 'player', slotIndex: 0 });
    return;
  }

  pressedKeys.add(key);
  syncMoveDirection();
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (pressedKeys.delete(key)) {
    syncMoveDirection();
  }
});

// Main Frame Loop
let lastTime = performance.now();
function frame(now: number): void {
  const delta = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (matchActive) {
    sim.step(delta);
    if (sim.state.ended && !awardsShown) {
      awardsShown = true;
      matchActive = false;
      const escapedIds = sim.state.actors.filter((a) => a.escaped).map((a) => a.id);
      hud.openAwardsModal(escapedIds, sim.state.awards, openLobby);
    }
  }

  renderer.sync(sim.state, delta);
  hud.update(sim, delta, (x, y, z) => renderer.projectToScreen(x, y, z));
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
