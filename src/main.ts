import './ui/styles.css';
import { GameSimulation } from './core/gameState.ts';
import { WorldRenderer } from './scene/WorldRenderer.ts';
import { HudOverlay, type StartConfig } from './ui/HudOverlay.ts';

const gameRoot = document.getElementById('game-root')!;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root')!;

let sim = new GameSimulation();
const renderer = new WorldRenderer(canvas, sim.state);
let matchActive = false;
let awardsShown = false;

const keysDown = new Set<string>();

const triggerShake = () => {
  renderer.triggerShake(0.25);
  gameRoot.classList.remove('shake');
  void gameRoot.offsetWidth;
  gameRoot.classList.add('shake');
};

const hud = new HudOverlay(hudRoot, {
  onUseSlot: (slotIndex) => {
    if (!matchActive) return;
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex });
  },
  onDropFirstSlot: () => {
    if (!matchActive) return;
    sim.dispatch({ type: 'DROP_ITEM', actorId: 'player', slotIndex: 0 });
  },
  onRestartClick: () => openRoleSetup(),
  onTriggerScreenShake: triggerShake
});

function startNewMatch(cfg: StartConfig): void {
  sim = new GameSimulation({
    playerRoleId: cfg.roleId,
    activeModifiers: cfg.modifiers,
    mvpOnlyItems: cfg.mvpOnlyItems
  });
  renderer.resetMatch(sim.state);
  hud.bindSimulation(sim, triggerShake);
  matchActive = true;
  awardsShown = false;
}

function openRoleSetup(): void {
  matchActive = false;
  document.body.classList.remove('overheat');
  hud.openStartModal((cfg) => startNewMatch(cfg));
}

window.addEventListener('resize', () => renderer.resize());

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  keysDown.add(key);

  if (!matchActive || sim.state.ended) return;

  if (key === 'e' || key === ' ') {
    ev.preventDefault();
    sim.dispatch({ type: 'INTERACT', actorId: 'player' });
  } else if (key === '1') {
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex: 0 });
  } else if (key === '2') {
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex: 1 });
  } else if (key === '3') {
    sim.dispatch({ type: 'USE_ITEM', actorId: 'player', slotIndex: 2 });
  } else if (key === 'g') {
    sim.dispatch({ type: 'DROP_ITEM', actorId: 'player', slotIndex: 0 });
  }
});

window.addEventListener('keyup', (ev) => {
  keysDown.delete(ev.key.toLowerCase());
});

let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;

function frame(now: number): void {
  const delta = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (matchActive) {
    let dx = 0;
    let dz = 0;
    if (keysDown.has('w') || keysDown.has('arrowup')) dz -= 1;
    if (keysDown.has('s') || keysDown.has('arrowdown')) dz += 1;
    if (keysDown.has('a') || keysDown.has('arrowleft')) dx -= 1;
    if (keysDown.has('d') || keysDown.has('arrowright')) dx += 1;
    sim.dispatch({ type: 'MOVE', actorId: 'player', dir: { x: dx, z: dz } });

    accumulator += delta;
    while (accumulator >= FIXED_DT) {
      sim.step(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    if (sim.state.ended && !awardsShown) {
      awardsShown = true;
      matchActive = false;
      const escapedIds = sim.state.actors.filter((a) => a.escaped).map((a) => a.id);
      hud.openAwardsModal(escapedIds, sim.state.awards, openRoleSetup);
    }
  }

  renderer.sync(sim.state, delta);
  hud.update(sim, delta, (x, y, z) => renderer.projectToScreen(x, y, z));
  requestAnimationFrame(frame);
}

openRoleSetup();
requestAnimationFrame(frame);
