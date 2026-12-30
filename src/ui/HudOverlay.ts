import { OFFICE_BOUNDS, distance } from '../core/mapLayout.ts';
import type { GameSimulation } from '../core/gameState.ts';
import type { ActorState, MatchState, SceneObjectState } from '../core/stateTypes.ts';
import { TILE_COLS, TILE_ROWS, getTileAt, isSolidTile } from '../core/tileCollision.ts';
import type { AwardResult, GameEvent, RoleId } from '../core/types.ts';
import {
  getHallucinationOrThrow,
  getItemOrThrow,
  getModifierOrThrow,
} from '../data/registry.ts';
import { PAL } from '../pixel/palette.ts';
import { getInteractPixelDataUrl } from '../pixel/pixelSprites.ts';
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
  private readonly stopwatchDigitalEl: HTMLElement;
  private readonly heatBarFillEl: HTMLElement;
  private readonly phasePillEl: HTMLElement;
  private readonly kpiPillEl: HTMLElement;
  private readonly tokenPillEl: HTMLElement;
  private readonly modPillsEl: HTMLElement;
  private readonly alertStripEl: HTMLElement;
  private readonly colleaguesCardEl: HTMLElement;
  private readonly colleaguesEl: HTMLElement;
  private readonly minimapCtx: CanvasRenderingContext2D | null;
  private readonly shieldBadgesEl: HTMLElement;
  private readonly interactPromptEl: HTMLElement;

  private readonly slots: ItemSlot[];
  private readonly toasts = new WorldToastLayer();

  private alertTimer = 0;
  private alertText = '';
  private colleaguesExpanded = false;
  private unsubBus: (() => void) | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.root.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'hud-top';

    const topLeftStack = document.createElement('div');
    topLeftStack.className = 'top-left-stack';

    const stopwatchRow = document.createElement('div');
    stopwatchRow.className = 'oni-stopwatch-row';

    const stopwatchWrap = document.createElement('div');
    stopwatchWrap.className = 'stopwatch-wrap';
    stopwatchWrap.innerHTML = `
      <svg class="stopwatch-svg" viewBox="0 0 24 24" shape-rendering="crispEdges">
        <rect x="9" y="1" width="6" height="3" fill="#ef4444" stroke="#181425" stroke-width="1.2"/>
        <rect x="3" y="4" width="18" height="18" fill="#94a3b8" stroke="#181425" stroke-width="1.5"/>
        <rect x="5" y="6" width="14" height="14" fill="#fffcf5" stroke="#181425" stroke-width="1"/>
      </svg>
    `;
    this.stopwatchDigitalEl = document.createElement('div');
    this.stopwatchDigitalEl.className = 'stopwatch-digital';
    this.stopwatchDigitalEl.textContent = '17:57';
    stopwatchWrap.appendChild(this.stopwatchDigitalEl);

    const titleHeatCol = document.createElement('div');
    titleHeatCol.className = 'title-heat-col';
    titleHeatCol.innerHTML = `
      <div class="comic-logo-stack">
        <span class="comic-logo-line">FAKE IT</span>
        <span class="comic-logo-line">TILL SIX</span>
      </div>
    `;

    const heatTrack = document.createElement('div');
    heatTrack.className = 'ref-heat-track';
    this.heatBarFillEl = document.createElement('div');
    this.heatBarFillEl.className = 'ref-heat-fill';
    this.heatBarFillEl.style.width = '10%';
    heatTrack.appendChild(this.heatBarFillEl);

    titleHeatCol.appendChild(heatTrack);
    stopwatchRow.append(stopwatchWrap, titleHeatCol);

    const miniStats = document.createElement('div');
    miniStats.className = 'mini-stats-strip';

    this.phasePillEl = document.createElement('span');
    this.phasePillEl.className = 'mini-pill';
    this.phasePillEl.textContent = '摸鱼期';

    this.kpiPillEl = document.createElement('span');
    this.kpiPillEl.className = 'mini-pill';
    this.kpiPillEl.textContent = 'KPI 0%';

    this.tokenPillEl = document.createElement('span');
    this.tokenPillEl.className = 'mini-pill';
    this.tokenPillEl.textContent = 'Token 2000';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'btn-small hud-interactive';
    restartBtn.textContent = '换人/重开';
    restartBtn.addEventListener('click', callbacks.onRestartClick);

    miniStats.append(this.phasePillEl, this.kpiPillEl, this.tokenPillEl, restartBtn);

    this.modPillsEl = document.createElement('div');
    this.modPillsEl.className = 'mod-pills';

    this.alertStripEl = document.createElement('div');
    this.alertStripEl.className = 'oni-alert-strip';

    topLeftStack.append(stopwatchRow, miniStats, this.modPillsEl, this.alertStripEl);

    // Top-Right Pixel Tactical Minimap + [Tab] Colleague Panel
    const topRightCluster = document.createElement('div');
    topRightCluster.className = 'top-right-cluster';

    const minimapWrap = document.createElement('div');
    minimapWrap.className = 'minimap-wrap';

    const minimapFrame = document.createElement('div');
    minimapFrame.className = 'minimap-ring';
    const mmCanvas = document.createElement('canvas');
    mmCanvas.className = 'minimap-canvas pixel-art';
    mmCanvas.width = TILE_COLS * 4; // 160
    mmCanvas.height = TILE_ROWS * 4; // 84
    this.minimapCtx = mmCanvas.getContext('2d');
    minimapFrame.appendChild(mmCanvas);

    const tabCap = document.createElement('button');
    tabCap.type = 'button';
    tabCap.className = 'tab-keycap hud-interactive';
    tabCap.textContent = 'Tab';
    tabCap.title = '展开/收起同事状态';
    tabCap.addEventListener('click', () => this.toggleColleaguesDrawer());
    minimapWrap.append(minimapFrame, tabCap);

    this.colleaguesCardEl = document.createElement('div');
    this.colleaguesCardEl.className = 'hud-card colleagues-panel collapsed';
    const colTitle = document.createElement('div');
    colTitle.style.fontSize = '11.5px';
    colTitle.style.fontWeight = '900';
    colTitle.textContent = '极品 AI 同事状态';
    this.colleaguesEl = document.createElement('div');
    this.colleaguesEl.style.display = 'flex';
    this.colleaguesEl.style.flexDirection = 'column';
    this.colleaguesEl.style.gap = '6px';
    this.colleaguesCardEl.append(colTitle, this.colleaguesEl);

    topRightCluster.append(minimapWrap, this.colleaguesCardEl);
    topRow.append(topLeftStack, topRightCluster);

    // Bottom Row
    const bottomRow = document.createElement('div');
    bottomRow.className = 'hud-bottom';

    this.shieldBadgesEl = document.createElement('div');
    this.shieldBadgesEl.className = 'shield-badges';

    const actionCluster = document.createElement('div');
    actionCluster.className = 'action-cluster';

    this.interactPromptEl = document.createElement('div');
    this.interactPromptEl.className = 'interact-prompt hidden';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'circular-actions-row';

    const dropBtn = document.createElement('button');
    dropBtn.type = 'button';
    dropBtn.className = 'drop-pill-btn hud-interactive';
    dropBtn.textContent = 'G 丢';
    dropBtn.title = '丢弃第 1 格道具 (G)';
    dropBtn.addEventListener('click', callbacks.onDropFirstSlot);

    this.slots = [
      new ItemSlot('1', () => callbacks.onUseSlot(0)),
      new ItemSlot('2', () => callbacks.onUseSlot(1)),
      new ItemSlot('3', () => callbacks.onUseSlot(2)),
    ];

    const interactBtn = document.createElement('button');
    interactBtn.type = 'button';
    interactBtn.className = 'action-circle-btn hud-interactive';
    interactBtn.innerHTML = `<img class="pixel-art" src="${getInteractPixelDataUrl(4)}" alt="交互" /><span class="slot-hotkey">E</span>`;
    interactBtn.title = '交互工位 / 厕所 / 咖啡机 / 电梯 (E / Space)';
    interactBtn.addEventListener('click', callbacks.onInteractClick);

    actionsRow.append(dropBtn, ...this.slots.map((s) => s.el), interactBtn);
    actionCluster.append(this.interactPromptEl, actionsRow);

    bottomRow.append(this.shieldBadgesEl, actionCluster);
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
    } else if (state.blackoutTimerSec > 0) {
      this.alertStripEl.textContent = `⚡ 全楼跳闸停电！摸黑中 (${state.blackoutTimerSec.toFixed(1)}s)`;
      this.alertStripEl.classList.add('visible');
    } else if (bossAlert) {
      this.alertStripEl.textContent = '👀 警告：老板正在朝你巡检！';
      this.alertStripEl.classList.add('visible');
    } else {
      this.alertStripEl.classList.remove('visible');
    }

    const totalSecondsFromFive = 17 * 3600 + 57 * 60 + Math.floor(state.elapsedSec);
    const hh = String(Math.floor(totalSecondsFromFive / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSecondsFromFive % 3600) / 60)).padStart(2, '0');
    this.stopwatchDigitalEl.textContent = `${hh}:${mm}`;

    this.phasePillEl.className = state.phase === 3 ? 'mini-pill phase-3' : 'mini-pill';
    this.phasePillEl.textContent =
      state.phase === 1 ? '摸鱼期' : state.phase === 2 ? '降本增效' : '18:00 绝杀!';
    this.tokenPillEl.textContent = `Token ${Math.round(state.sharedTokenPool)}`;

    const player = state.actors.find((a) => a.isPlayer);
    if (player) {
      document.body.classList.toggle('overheat', player.heat >= 75 && !player.escaped);
      this.heatBarFillEl.style.width = `${Math.max(4, Math.min(100, player.heat))}%`;
      this.kpiPillEl.textContent = `KPI ${Math.round(player.kpi)}%`;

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

    if (this.colleaguesExpanded) {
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
    }

    this.drawMinimap(state);
    this.toasts.update(project);
  }

  private drawMinimap(state: MatchState): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const cell = 4;

    for (let tz = 0; tz < TILE_ROWS; tz++) {
      for (let tx = 0; tx < TILE_COLS; tx++) {
        const k = getTileAt(tx, tz);
        ctx.fillStyle = isSolidTile(tx, tz)
          ? PAL.K
          : k === 'bath_floor'
            ? PAL.B1
            : k === 'parquet_pantry' || k === 'woven_rug'
              ? PAL.Y1
              : k === 'server_floor'
                ? PAL.T3
                : k === 'walnut_boss'
                  ? PAL.O2
                  : k === 'carpet_meeting'
                    ? PAL.S3
                    : k === 'marble_lobby' || k === 'hazard_stripe'
                      ? PAL.S1
                      : PAL.C1;
        ctx.fillRect(tx * cell, tz * cell, cell, cell);
      }
    }

    const toMm = (wx: number, wz: number) => ({
      x: Math.round((wx - OFFICE_BOUNDS.minX) * cell),
      y: Math.round((wz - OFFICE_BOUNDS.minZ) * cell),
    });

    const elev = state.sceneObjects.find((o) => o.kind === 'elevator');
    if (elev) {
      const ep = toMm(elev.position.x, elev.position.z);
      ctx.fillStyle =
        elev.state === 'countdown_open' || elev.state === 'fast_closing' ? PAL.G2 : PAL.S2;
      ctx.fillRect(ep.x - 3, ep.y - 3, 6, 6);
    }

    for (const a of state.actors) {
      if (a.escaped) continue;
      const ap = toMm(a.position.x, a.position.z);
      ctx.fillStyle = a.isPlayer ? PAL.B3 : a.isCrazy ? PAL.R2 : PAL.Y2;
      ctx.fillRect(ap.x - 2, ap.y - 2, a.isPlayer ? 6 : 4, a.isPlayer ? 6 : 4);
    }

    const bp = toMm(state.boss.position.x, state.boss.position.z);
    ctx.fillStyle = PAL.R2;
    ctx.fillRect(bp.x - 3, bp.y - 3, 6, 6);
  }

  private updateInteractPrompt(player: ActorState, objects: SceneObjectState[]): void {
    if (player.escaped) {
      this.interactPromptEl.textContent = '已挤进电梯！坐等同事社死结算…';
      this.interactPromptEl.classList.remove('hidden');
      return;
    }
    const near = objects
      .filter((o) => distance(player.position, o.position) <= o.radius)
      .sort((a, b) => distance(player.position, a.position) - distance(player.position, b.position))[0];
    if (!near) {
      this.interactPromptEl.classList.add('hidden');
      return;
    }

    let text = `[E] 交互 ${near.label}`;
    if (near.kind === 'toilet_stall') {
      if (near.state === 'locked') text = `${near.label}已被反锁！`;
      else if (near.state === 'fake_broken') text = '门上贴着「维修中」…（[E] 再试探）';
      else if (near.state === 'occupied') text = '有人正在里面带薪摸鱼！';
      else text = `[E] 钻进 ${near.label}（高速降红温）`;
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
          ? '网线被剪断了！（可去电闸抢修）'
          : '[E] 霸占 Pro 黄金工位（狂推 KPI + 降压）';
    } else if (near.kind === 'coffee_machine') {
      text = near.state === 'ready' ? '[E] 来杯冰美式（红温 -25）' : '咖啡机冷却中…';
    } else if (near.kind === 'water_cooler') {
      text = near.state === 'ready' ? '[E] 饮水机吃瓜（降红温 -18 + 绊晕主管）' : '饮水机换桶冷却中…';
    } else if (near.kind === 'printer') {
      text = near.state === 'ready' ? '[E] 打印狂冲（KPI +12% + 纸张爆飞降压）' : '打印机卡纸散热中…';
    } else if (near.kind === 'power_breaker') {
      text = near.state === 'ready' ? '[E] 拉响总电闸（+350 Token 池 + 停电摸黑）' : '电闸稳压冷却中…';
    } else if (near.kind === 'meeting_board') {
      text = near.state === 'ready' ? '[E] 白板画大饼（周围同事 KPI +10% 降压 -15）' : '大饼白板冷却中…';
    } else if (near.kind === 'boss_desk') {
      text = near.state === 'ready' ? '[E] 偷摸老板大班台（KPI +18% + 摸道具 · 易引仇恨）' : '老板大班台冷却中…';
    } else if (near.kind === 'conference_table') {
      text = near.state === 'ready' ? '[E] 拉人开紧急会（定身周围同事 + KPI +14%）' : '会议室刚散会…';
    } else if (near.kind === 'fridge') {
      text = near.state === 'ready' ? '[E] 翻找复古冰箱（-22 红温 + 摸冷饮奶茶）' : '冰箱补货中…';
    } else if (near.kind === 'microwave') {
      text = near.state === 'ready' ? '[E] 微波炉叮螺蛳粉（清老板仇恨 + 熏晕同事）' : '微波炉散味中…';
    } else if (near.kind === 'sofa') {
      text =
        near.occupantId === player.id
          ? '沙发躺平摸鱼中…（移动离开）'
          : near.state === 'occupied'
            ? '沙发已经躺了人啦！'
            : '[E] 躺上沙发摸鱼打盹（持续降红温）';
    } else if (near.kind === 'trash_bin') {
      text = near.state === 'ready' ? '[E] 废纸篓翻废稿（随机摸道具或 KPI +8%）' : '废纸篓被翻空了…';
    } else if (near.kind === 'fire_extinguisher') {
      text = near.state === 'ready' ? '[E] 拎起灭火器狂喷（物理降温 -25 + 喷倒老板!）' : '灭火器充压中…';
    }

    this.interactPromptEl.textContent = text;
    this.interactPromptEl.classList.remove('hidden');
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
          label: '返回大厅选人',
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
