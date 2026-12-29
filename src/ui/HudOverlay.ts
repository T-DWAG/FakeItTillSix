import { OFFICE_BOUNDS, OFFICE_ZONES, distance } from '../core/mapLayout.ts';
import type { GameSimulation } from '../core/gameState.ts';
import type { ActorState, MatchState, SceneObjectState } from '../core/stateTypes.ts';
import type { AwardResult, GameEvent, RoleId } from '../core/types.ts';
import {
  MODIFIERS_CATALOG,
  ROLES,
  getHallucinationOrThrow,
  getItemOrThrow,
  getModifierOrThrow,
} from '../data/registry.ts';
import { getRolePortraitSvg } from '../scene/comicIcons.ts';
import { Gauge } from './primitives/Gauge.ts';
import { ItemSlot } from './primitives/ItemSlot.ts';
import { ModalCard } from './primitives/ModalCard.ts';
import { WorldToastLayer, type WorldToastProjector } from './primitives/WorldToast.ts';

export interface StartConfig {
  roleId: RoleId;
  modifiers: string[];
  mvpOnlyItems: boolean;
}

export interface HudCallbacks {
  onUseSlot: (slotIndex: number) => void;
  onDropFirstSlot: () => void;
  onInteractClick: () => void;
  onRestartClick: () => void;
  onTriggerScreenShake: () => void;
}

export class HudOverlay {
  private readonly root: HTMLElement;
  private readonly clockDigitalEl: HTMLElement;
  private readonly clockHandEl: SVGLineElement;
  private readonly phaseEl: HTMLElement;
  private readonly modPillsEl: HTMLElement;
  private readonly alertStripEl: HTMLElement;
  private readonly colleaguesCardEl: HTMLElement;
  private readonly colleaguesEl: HTMLElement;
  private readonly minimapCtx: CanvasRenderingContext2D | null;
  private readonly shieldBadgesEl: HTMLElement;
  private readonly interactPromptEl: HTMLElement;

  private readonly poolGauge: Gauge;
  private readonly heatGauge: Gauge;
  private readonly kpiGauge: Gauge;
  private readonly slots: ItemSlot[];
  private readonly toasts = new WorldToastLayer();

  private alertTimer = 0;
  private alertText = '';
  private colleaguesExpanded = true;
  private unsubBus: (() => void) | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.root.innerHTML = '';

    // ---- TOP ROW ----
    const topRow = document.createElement('div');
    topRow.className = 'hud-top';

    // Top-Left: ONI Clock Dial + Status Card + Red Alert Strip
    const topLeftStack = document.createElement('div');
    topLeftStack.className = 'top-left-stack';

    const clockCluster = document.createElement('div');
    clockCluster.className = 'oni-clock-cluster';

    const clockDial = document.createElement('div');
    clockDial.className = 'oni-clock-dial';
    clockDial.innerHTML = `
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="28" fill="#fffbeb" stroke="#181c24" stroke-width="3"/>
        <path d="M32 32 L32 6 A26 26 0 0 1 58 32 Z" fill="#fef08a"/>
        <line x1="32" y1="7" x2="32" y2="12" stroke="#181c24" stroke-width="2.5"/>
        <line x1="57" y1="32" x2="52" y2="32" stroke="#dc2626" stroke-width="3"/>
        <line x1="32" y1="57" x2="32" y2="52" stroke="#181c24" stroke-width="2.5"/>
        <line x1="7" y1="32" x2="12" y2="32" stroke="#181c24" stroke-width="2.5"/>
        <line id="oni-hand" x1="32" y1="32" x2="32" y2="12" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="32" cy="32" r="3.5" fill="#181c24"/>
      </svg>
    `;
    this.clockHandEl = clockDial.querySelector('#oni-hand') as SVGLineElement;
    this.clockDigitalEl = document.createElement('div');
    this.clockDigitalEl.className = 'oni-clock-digital';
    this.clockDigitalEl.textContent = '17:57:00';
    clockDial.appendChild(this.clockDigitalEl);

    const statusBarCard = document.createElement('div');
    statusBarCard.className = 'hud-card top-status-bar';

    const statusHead = document.createElement('div');
    statusHead.className = 'top-status-head';

    this.phaseEl = document.createElement('span');
    this.phaseEl.className = 'phase-pill';
    this.phaseEl.textContent = '摸鱼期';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'btn-small hud-interactive';
    restartBtn.textContent = '重开一局';
    restartBtn.addEventListener('click', callbacks.onRestartClick);

    statusHead.append(this.phaseEl, restartBtn);

    this.poolGauge = new Gauge({
      label: '公司共享 Token 池',
      warnThresholdRatio: 0.4,
      dangerThresholdRatio: 0.2,
      invertThresholds: true,
      defaultColor: '#22c55e',
    });

    this.modPillsEl = document.createElement('div');
    this.modPillsEl.className = 'mod-pills';

    statusBarCard.append(statusHead, this.poolGauge.el, this.modPillsEl);
    clockCluster.append(clockDial, statusBarCard);

    this.alertStripEl = document.createElement('div');
    this.alertStripEl.className = 'oni-alert-strip';
    this.alertStripEl.textContent = '⚠️ 429 RATE LIMIT — 共享 Token 已耗尽！';

    topLeftStack.append(clockCluster, this.alertStripEl);

    // Top-Right: GGD Round Minimap + [Tab] Colleague Panel
    const topRightCluster = document.createElement('div');
    topRightCluster.className = 'top-right-cluster';

    const minimapWrap = document.createElement('div');
    minimapWrap.className = 'minimap-wrap';

    const minimapRing = document.createElement('div');
    minimapRing.className = 'minimap-ring';
    const mmCanvas = document.createElement('canvas');
    mmCanvas.className = 'minimap-canvas';
    mmCanvas.width = 160;
    mmCanvas.height = 160;
    this.minimapCtx = mmCanvas.getContext('2d');
    minimapRing.appendChild(mmCanvas);

    const tabCap = document.createElement('button');
    tabCap.type = 'button';
    tabCap.className = 'tab-keycap hud-interactive';
    tabCap.textContent = 'Tab 同事面板';
    tabCap.addEventListener('click', () => this.toggleColleaguesDrawer());
    minimapWrap.append(minimapRing, tabCap);

    this.colleaguesCardEl = document.createElement('div');
    this.colleaguesCardEl.className = 'hud-card colleagues-panel';
    const colTitle = document.createElement('div');
    colTitle.style.fontSize = '12px';
    colTitle.style.fontWeight = '900';
    colTitle.textContent = '极品 AI 同事';
    this.colleaguesEl = document.createElement('div');
    this.colleaguesEl.style.display = 'flex';
    this.colleaguesEl.style.flexDirection = 'column';
    this.colleaguesEl.style.gap = '6px';
    this.colleaguesCardEl.append(colTitle, this.colleaguesEl);

    topRightCluster.append(minimapWrap, this.colleaguesCardEl);
    topRow.append(topLeftStack, topRightCluster);

    // ---- BOTTOM ROW ----
    const bottomRow = document.createElement('div');
    bottomRow.className = 'hud-bottom';

    const playerCard = document.createElement('div');
    playerCard.className = 'hud-card player-stats-card';
    this.heatGauge = new Gauge({
      label: '红温破防值',
      warnThresholdRatio: 0.55,
      dangerThresholdRatio: 0.8,
      defaultColor: '#22c55e',
    });
    this.kpiGauge = new Gauge({
      label: '今日 KPI 进度',
      warnThresholdRatio: 1.1,
      dangerThresholdRatio: 1.1,
      defaultColor: '#38bdf8',
    });
    this.shieldBadgesEl = document.createElement('div');
    this.shieldBadgesEl.className = 'shield-badges';
    playerCard.append(this.heatGauge.el, this.kpiGauge.el, this.shieldBadgesEl);

    // Bottom-Right GGD Circular Action Buttons + Tan Keycaps
    const actionCluster = document.createElement('div');
    actionCluster.className = 'action-cluster';

    this.interactPromptEl = document.createElement('div');
    this.interactPromptEl.className = 'interact-prompt hidden';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'circular-actions-row';

    this.slots = [
      new ItemSlot('1', () => callbacks.onUseSlot(0)),
      new ItemSlot('2', () => callbacks.onUseSlot(1)),
      new ItemSlot('3', () => callbacks.onUseSlot(2)),
    ];

    const interactBtn = document.createElement('button');
    interactBtn.type = 'button';
    interactBtn.className = 'action-circle-btn hud-interactive';
    interactBtn.innerHTML = '<span>交互</span><span class="slot-hotkey">E</span>';
    interactBtn.title = '交互工位 / 厕所 / 咖啡机 / 电梯 (E / Space)';
    interactBtn.addEventListener('click', callbacks.onInteractClick);

    const dropBtn = document.createElement('button');
    dropBtn.type = 'button';
    dropBtn.className = 'action-circle-btn drop-btn hud-interactive';
    dropBtn.innerHTML = '<span>丢弃</span><span class="slot-hotkey">G</span>';
    dropBtn.title = '丢弃第 1 格道具 (G)';
    dropBtn.addEventListener('click', callbacks.onDropFirstSlot);

    actionsRow.append(dropBtn, ...this.slots.map((s) => s.el), interactBtn);
    actionCluster.append(this.interactPromptEl, actionsRow);

    bottomRow.append(playerCard, actionCluster);
    this.root.append(this.toasts.el, topRow, bottomRow);
  }

  toggleColleaguesDrawer(): void {
    this.colleaguesExpanded = !this.colleaguesExpanded;
    this.colleaguesCardEl.classList.toggle('collapsed', !this.colleaguesExpanded);
  }

  bindSimulation(sim: GameSimulation, onShake: () => void): void {
    if (this.unsubBus) this.unsubBus();
    this.toasts.clear();
    this.modPillsEl.innerHTML = '';

    for (const modId of sim.state.activeModifiers) {
      const mod = getModifierOrThrow(modId);
      const pill = document.createElement('span');
      pill.className = 'mod-pill';
      pill.textContent = `词条: ${mod.name}`;
      pill.title = mod.description;
      this.modPillsEl.appendChild(pill);
    }

    this.unsubBus = sim.bus.on((ev) => this.handleEvent(sim, ev, onShake));
  }

  private handleEvent(sim: GameSimulation, ev: GameEvent, onShake: () => void): void {
    const actorPos = (id?: string) => {
      const a = sim.state.actors.find((x) => x.id === id);
      return a ? a.position : { x: 0, z: 0 };
    };

    switch (ev.type) {
      case 'ERROR_429': {
        const p = actorPos(ev.actorId);
        this.toasts.spawn('429 限流!!', '#ef4444', p.x, 1.85, p.z);
        if (ev.actorId === 'player') {
          this.alertTimer = 2.5;
          this.alertText = '🚨 429 Rate Limit! 共享 Token 池已被耗尽！';
          onShake();
        }
        break;
      }
      case 'MASK_BROKEN': {
        const p = actorPos(ev.actorId);
        this.toasts.spawn('啪! 假笑面具碎裂!', '#fbbf24', p.x, 1.9, p.z);
        onShake();
        break;
      }
      case 'SABOTAGE_REFLECTED': {
        const p = actorPos(ev.defenderId);
        this.toasts.spawn('反伤黑锅 100% 弹回!', '#22c55e', p.x, 2.0, p.z);
        onShake();
        break;
      }
      case 'CRAZY_TRIGGERED': {
        const p = actorPos(ev.actorId);
        this.toasts.spawn('老子不干了!! 掀桌暴走!', '#ef4444', p.x, 2.1, p.z);
        this.alertTimer = 2.2;
        this.alertText = '🔥 有人当众破防发疯！小心波及！';
        onShake();
        break;
      }
      case 'CRAZY_CALMED': {
        const p = actorPos(ev.actorId);
        this.toasts.spawn('喝口奶茶冷静一下', '#f472b6', p.x, 1.9, p.z);
        break;
      }
      case 'HALLUCINATION': {
        const p = actorPos(ev.actorId);
        const def = getHallucinationOrThrow(ev.kind);
        this.toasts.spawn(def.toastText, '#f59e0b', p.x, 2.0, p.z);
        break;
      }
      case 'BOSS_SLIPPED': {
        this.toasts.spawn('老板平地摔保龄球!!', '#facc15', ev.position.x, 1.8, ev.position.z);
        onShake();
        break;
      }
      case 'ELEVATOR_OPEN': {
        const elev = sim.state.sceneObjects.find((o) => o.kind === 'elevator');
        if (elev) {
          this.toasts.spawn('18:00 电梯开门！冲啊！', '#22c55e', elev.position.x, 2.5, elev.position.z);
        }
        this.alertTimer = 3.0;
        this.alertText = '🟢 18:00 电梯门开了！限乘 3 人快冲！';
        break;
      }
      case 'ITEM_USED': {
        const item = getItemOrThrow(ev.itemId);
        const p = actorPos(ev.targetId ?? ev.actorId);
        const col = item.category === 'sabotage' ? '#fb7185' : '#0284c7';
        this.toasts.spawn(item.name, col, p.x, 1.65, p.z);
        break;
      }
      default:
        break;
    }
  }

  update(sim: GameSimulation, dt: number, project: WorldToastProjector): void {
    const state = sim.state;

    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - dt);
    }
    const bossAlert = state.boss.enragedTimerSec > 0 || state.boss.aggroTargetId === 'player';
    if (this.alertTimer > 0) {
      this.alertStripEl.textContent = this.alertText;
      this.alertStripEl.classList.add('visible');
    } else if (bossAlert) {
      this.alertStripEl.textContent = '👀 警告：老板正在朝你巡检！';
      this.alertStripEl.classList.add('visible');
    } else {
      this.alertStripEl.classList.remove('visible');
    }

    // ONI Analog + Digital Clock (17:57:00 -> 18:00:00)
    const totalSecondsFromFive = 17 * 3600 + 57 * 60 + Math.floor(state.elapsedSec);
    const hh = String(Math.floor(totalSecondsFromFive / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSecondsFromFive % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSecondsFromFive % 60).padStart(2, '0');
    this.clockDigitalEl.textContent = `${hh}:${mm}:${ss}`;

    const ratio = Math.min(1, state.elapsedSec / Math.max(1, state.matchDurationSec));
    const handAngleDeg = ratio * 90; // 12 o'clock (-90deg) -> 3 o'clock (0deg)
    const rad = ((handAngleDeg - 90) * Math.PI) / 180;
    this.clockHandEl.setAttribute('x2', (32 + Math.cos(rad) * 20).toFixed(1));
    this.clockHandEl.setAttribute('y2', (32 + Math.sin(rad) * 20).toFixed(1));

    this.phaseEl.dataset.phase = String(state.phase);
    this.phaseEl.textContent =
      state.phase === 1 ? '摸鱼期' : state.phase === 2 ? '降本增效期' : '17:59 电梯绝杀!';

    this.poolGauge.setValue(
      state.sharedTokenPool,
      state.maxSharedTokenPool,
      `${Math.round(state.sharedTokenPool)} Token`
    );

    const player = state.actors.find((a) => a.isPlayer);
    if (player) {
      document.body.classList.toggle('overheat', player.heat >= 75 && !player.escaped);
      this.heatGauge.setValue(player.heat, 100, `${Math.round(player.heat)} / 100`);
      this.kpiGauge.setValue(player.kpi, 100, `${Math.round(player.kpi)}%`);

      const badges: string[] = [];
      badges.push(player.masks > 0 ? `假笑面具 ×${player.masks}` : '裸奔抗压');
      if (player.reflectCharges > 0) badges.push(`反伤黑锅 ×${player.reflectCharges}`);
      if (player.altAccounts > 0) badges.push(`小号 ×${player.altAccounts}`);
      if (player.bossPassCharges > 0) badges.push(`免检牌 ×${player.bossPassCharges}`);
      if (player.ancTimerSec > 0) badges.push(`降噪 ${player.ancTimerSec.toFixed(0)}s`);
      if (player.proUnlimitedTimerSec > 0) badges.push(`Pro ${player.proUnlimitedTimerSec.toFixed(0)}s`);
      this.shieldBadgesEl.innerHTML = badges
        .map((b) => `<span class="shield-chip">${b}</span>`)
        .join('');

      for (let i = 0; i < this.slots.length; i++) {
        const itemId = player.inventory[i];
        const def = itemId ? getItemOrThrow(itemId) : null;
        const cd = itemId ? (player.cooldowns[itemId] ?? 0) : 0;
        this.slots[i]?.update(def, cd);
      }

      this.updateInteractPrompt(player, state.sceneObjects);
    }

    const rivals = state.actors.filter((a) => !a.isPlayer);
    this.colleaguesEl.innerHTML = rivals
      .map((a) => {
        const status = a.escaped
          ? '<span style="color:#15803d">已下班</span>'
          : a.isCrazy
            ? '<span style="color:#dc2626">掀桌暴走!</span>'
            : `<span>面具×${a.masks}</span>`;
        const barCol = a.heat >= 75 ? '#ef4444' : a.heat >= 50 ? '#f59e0b' : '#22c55e';
        return `
          <div class="colleague-row">
            <div class="colleague-head">
              <span>${a.name}</span>
              ${status}
            </div>
            <div class="colleague-mini-track">
              <div class="colleague-mini-fill" style="width:${Math.round(a.heat)}%;background:${barCol}"></div>
            </div>
          </div>
        `;
      })
      .join('');

    this.drawMinimap(state);
    this.toasts.update(project);
  }

  private drawMinimap(state: MatchState): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f1b24';
    ctx.fillRect(0, 0, w, h);

    const worldW = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
    const worldH = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;
    const pad = 16;
    const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldH);
    const ox = w * 0.5;
    const oy = h * 0.5;
    const mapX = (wx: number) => ox + wx * scale;
    const mapY = (wz: number) => oy + wz * scale;

    for (const z of OFFICE_ZONES) {
      const rx = mapX(z.minX);
      const ry = mapY(z.minZ);
      const rw = (z.maxX - z.minX) * scale;
      const rh = (z.maxZ - z.minZ) * scale;
      ctx.fillStyle =
        z.id === 'zone_server'
          ? 'rgba(20, 184, 166, 0.25)'
          : z.id === 'zone_toilet'
            ? 'rgba(56, 189, 248, 0.25)'
            : 'rgba(254, 243, 199, 0.22)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    }

    const elev = state.sceneObjects.find((o) => o.kind === 'elevator');
    if (elev) {
      const ex = mapX(elev.position.x);
      const ey = mapY(elev.position.z);
      ctx.fillStyle =
        elev.state === 'countdown_open' || elev.state === 'fast_closing' ? '#4ade80' : '#94a3b8';
      ctx.fillRect(ex - 5, ey - 5, 10, 10);
    }

    for (const a of state.actors) {
      if (a.escaped) continue;
      ctx.fillStyle = a.isPlayer ? '#38bdf8' : a.isCrazy ? '#ef4444' : '#fde047';
      ctx.strokeStyle = '#181c24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mapX(a.position.x), mapY(a.position.z), a.isPlayer ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mapX(state.boss.position.x), mapY(state.boss.position.z), 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private updateInteractPrompt(player: ActorState, objects: SceneObjectState[]): void {
    if (player.escaped) {
      this.interactPromptEl.textContent = '已挤进电梯！坐等同事社死结算…';
      this.interactPromptEl.classList.remove('hidden');
      return;
    }
    const near = objects.find((o) => distance(player.position, o.position) <= o.radius);
    if (!near) {
      this.interactPromptEl.classList.add('hidden');
      return;
    }

    let text = `[E] 交互 ${near.label}`;
    if (near.kind === 'toilet_stall') {
      if (near.state === 'locked') text = '1 号厕所已被反锁！';
      else if (near.state === 'fake_broken') text = '门上贴着「维修中」…（[E] 再试探）';
      else if (near.state === 'occupied') text = '有人正在里面带薪摸鱼！';
      else text = '[E] 钻进 1 号摸鱼隔间（高速降红温）';
    } else if (near.kind === 'elevator') {
      if (near.state === 'countdown_open' || near.state === 'fast_closing') {
        const count = near.boardedIds?.length ?? 0;
        text = `[E] 冲进电梯下班！(${count}/${near.capacity ?? 3})`;
      } else {
        text = '18:00 才开门，先顶住别破防！';
      }
    } else if (near.kind === 'workstation') {
      text =
        near.occupantId === player.id
          ? '手敲赶工中…（移动离开）'
          : '[E] 坐工位手敲赶工（涨 KPI + 涨红温）';
    } else if (near.kind === 'pro_desk') {
      text =
        near.state === 'cut_offline'
          ? '网线被剪断了！（维修中）'
          : '[E] 霸占 Pro 黄金工位（狂推 KPI + 降压）';
    } else if (near.kind === 'coffee_machine') {
      text = near.state === 'ready' ? '[E] 来杯冰美式（红温 -25）' : '咖啡机冷却中…';
    }

    this.interactPromptEl.textContent = text;
    this.interactPromptEl.classList.remove('hidden');
  }

  openStartModal(onStart: (cfg: StartConfig) => void): void {
    let selectedRole: RoleId = 'intern';
    const selectedMods = new Set<string>();
    let mvpOnlyItems = false;

    const body = document.createElement('div');
    body.style.display = 'flex';
    body.style.flexDirection = 'column';
    body.style.gap = '12px';

    const roleTitle = document.createElement('div');
    roleTitle.style.fontSize = '13px';
    roleTitle.style.fontWeight = '900';
    roleTitle.textContent = '1. 选择你的打工人职业（1 个被动 + 1 个喜剧短板）';

    const roleGrid = document.createElement('div');
    roleGrid.className = 'role-grid';

    const renderRoles = () => {
      roleGrid.innerHTML = '';
      for (const role of ROLES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'role-option';
        btn.dataset.selected = String(role.id === selectedRole);
        btn.innerHTML = `
          <div class="role-portrait">${getRolePortraitSvg(role.id)}</div>
          <div style="display:flex;flex-direction:column;gap:3px">
            <div style="font-weight:900;font-size:14px">${role.name} · <span style="color:#0369a1">${role.title}</span></div>
            <div style="font-size:11px;font-weight:700;color:#15803d">+ ${role.passiveDesc}</div>
            <div style="font-size:11px;font-weight:700;color:#dc2626">- ${role.weaknessDesc}</div>
          </div>
        `;
        btn.addEventListener('click', () => {
          selectedRole = role.id;
          renderRoles();
        });
        roleGrid.appendChild(btn);
      }
    };
    renderRoles();

    const modTitle = document.createElement('div');
    modTitle.style.fontSize = '13px';
    modTitle.style.fontWeight = '900';
    modTitle.textContent = '2. 今日公司随机词条（可选，增加混乱度）';

    const modGrid = document.createElement('div');
    modGrid.className = 'mod-check-grid';
    for (const mod of MODIFIERS_CATALOG.dailyModifiers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mod-toggle';
      btn.dataset.selected = 'false';
      btn.textContent = mod.name;
      btn.title = mod.description;
      btn.addEventListener('click', () => {
        if (selectedMods.has(mod.id)) selectedMods.delete(mod.id);
        else selectedMods.add(mod.id);
        btn.dataset.selected = String(selectedMods.has(mod.id));
      });
      modGrid.appendChild(btn);
    }

    const poolToggleWrap = document.createElement('label');
    poolToggleWrap.style.fontSize = '12px';
    poolToggleWrap.style.fontWeight = '700';
    poolToggleWrap.style.color = '#334155';
    poolToggleWrap.style.display = 'flex';
    poolToggleWrap.style.alignItems = 'center';
    poolToggleWrap.style.gap = '8px';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.addEventListener('change', () => {
      mvpOnlyItems = cb.checked;
    });
    poolToggleWrap.append(
      cb,
      document.createTextNode('仅刷 MVP 8 核心切片道具（默认开启全 24 个道具池）')
    );

    body.append(roleTitle, roleGrid, modTitle, modGrid, poolToggleWrap);

    const modal = new ModalCard(
      'Fake It Till Six — 《演到六点！》',
      '撑过 3 分钟抢进 18:00 下班电梯！捡绿色 Token 补血、戴假笑面具抗压、随时背后甩锅互坑。',
      body,
      [
        {
          label: '打卡上班！（开始 3 分钟生存）',
          onClick: () => {
            modal.close();
            onStart({
              roleId: selectedRole,
              modifiers: [...selectedMods],
              mvpOnlyItems,
            });
          },
        },
      ]
    );
    modal.mount(this.root);
  }

  openAwardsModal(escapedIds: string[], awards: AwardResult[], onRestart: () => void): void {
    const playerEscaped = escapedIds.includes('player');
    const body = document.createElement('div');
    body.className = 'awards-grid';
    body.innerHTML = awards
      .map(
        (a) => `
      <div class="award-card">
        <div style="font-size:11px;color:#b45309;font-weight:900">${a.title}</div>
        <div style="font-size:15px;font-weight:900">${a.winnerName}</div>
        <div style="font-size:12px;color:#475569;font-weight:700">${a.statLabel}</div>
      </div>
    `
      )
      .join('');

    const modal = new ModalCard(
      playerEscaped ? '18:00 丝滑打卡下班！' : '被关在公司加班了…',
      `本局逃脱人数：${escapedIds.length} / 4 人 · 今日社死颁奖台已就位`,
      body,
      [
        {
          label: '再来一局',
          onClick: () => {
            modal.close();
            onRestart();
          },
        },
      ]
    );
    modal.mount(this.root);
  }
}
