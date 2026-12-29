import type { RoleId } from '../core/types.ts';
import { MODIFIERS_CATALOG, ROLES } from '../data/registry.ts';
import type { StartConfig } from './HudOverlay.ts';

const ROLE_POSITIONS_PCT: Record<RoleId, number> = {
  intern: 27,
  veteran: 42,
  workaholic: 57,
  prompter: 72,
};

const ROLE_BARK: Record<RoleId, string> = {
  intern: '前辈，这个报错能问 AI 吗…',
  veteran: '工位能坐着绝不站着，先撑到六点',
  workaholic: '我还能再改十版方案！！',
  prompter: '别慌，一切皆可 Prompt！',
};

const ROLE_SPRITE_URL: Record<RoleId, string> = {
  intern: '/assets/art/char_intern.png',
  veteran: '/assets/art/char_veteran.png',
  workaholic: '/assets/art/char_workaholic.png',
  prompter: '/assets/art/char_prompter.png',
};

export class LobbyOverlay {
  private readonly backdropEl: HTMLElement;
  private selectedRole: RoleId = 'intern';
  private readonly selectedMods = new Set<string>();
  private mvpOnlyItems = false;

  private readonly characterEls = new Map<RoleId, HTMLButtonElement>();
  private readonly detailCardEl: HTMLElement;
  private readonly modPopoverEl: HTMLElement;
  private readonly modBtnEl: HTMLButtonElement;
  private readonly poolBtnEl: HTMLButtonElement;

  constructor(private readonly parent: HTMLElement, private readonly onStart: (cfg: StartConfig) => void) {
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'lobby-screen hud-interactive';

    const stage = document.createElement('div');
    stage.className = 'lobby-stage';

    const bgImg = document.createElement('img');
    bgImg.className = 'lobby-bg-img';
    bgImg.src = '/assets/art/lobby_bg.png';
    bgImg.alt = 'Fake It Till Six Breakroom Lobby';
    stage.appendChild(bgImg);

    // Top-left comic logo + subtitle
    const topLeft = document.createElement('div');
    topLeft.className = 'lobby-top-left';
    topLeft.innerHTML = `
      <div class="comic-logo-stack">
        <span class="comic-logo-line">FAKE IT</span>
        <span class="comic-logo-line">TILL SIX</span>
      </div>
      <div class="lobby-sub-pill">《演到六点！》· 选个打工人准点下班</div>
    `;

    // Top-right GGD modifier & item-pool pills
    const topRight = document.createElement('div');
    topRight.className = 'lobby-top-right';

    this.modBtnEl = document.createElement('button');
    this.modBtnEl.type = 'button';
    this.modBtnEl.className = 'lobby-pill-btn';
    this.modBtnEl.textContent = '🎲 今日词条 (0)';

    this.poolBtnEl = document.createElement('button');
    this.poolBtnEl.type = 'button';
    this.poolBtnEl.className = 'lobby-pill-btn';
    this.poolBtnEl.textContent = '🎒 全 24 道具池';
    this.poolBtnEl.addEventListener('click', () => {
      this.mvpOnlyItems = !this.mvpOnlyItems;
      this.poolBtnEl.textContent = this.mvpOnlyItems ? '🎒 仅 MVP 8 道具' : '🎒 全 24 道具池';
    });

    this.modPopoverEl = document.createElement('div');
    this.modPopoverEl.className = 'lobby-mod-popover hidden';
    const popTitle = document.createElement('div');
    popTitle.style.fontSize = '12px';
    popTitle.style.fontWeight = '900';
    popTitle.textContent = '勾选今日公司随机词条：';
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
        if (this.selectedMods.has(mod.id)) this.selectedMods.delete(mod.id);
        else this.selectedMods.add(mod.id);
        btn.dataset.selected = String(this.selectedMods.has(mod.id));
        this.modBtnEl.textContent = `🎲 今日词条 (${this.selectedMods.size})`;
      });
      modGrid.appendChild(btn);
    }
    this.modPopoverEl.append(popTitle, modGrid);

    this.modBtnEl.addEventListener('click', () => {
      this.modPopoverEl.classList.toggle('hidden');
    });

    topRight.append(this.modBtnEl, this.poolBtnEl, this.modPopoverEl);

    // 4 Live clickable workers standing on the lounge wood floor
    for (const role of ROLES) {
      const actorBtn = document.createElement('button');
      actorBtn.type = 'button';
      actorBtn.className = 'lobby-actor';
      actorBtn.style.left = `${ROLE_POSITIONS_PCT[role.id]}%`;
      actorBtn.dataset.role = role.id;
      actorBtn.dataset.selected = String(role.id === this.selectedRole);
      actorBtn.innerHTML = `
        <div class="lobby-bark">${ROLE_BARK[role.id]}</div>
        <div class="lobby-spotlight"></div>
        <div class="lobby-oval-shadow"></div>
        <img class="lobby-sprite" src="${ROLE_SPRITE_URL[role.id]}" alt="${role.name}" />
        <div class="lobby-nameplate">${role.name}</div>
      `;
      actorBtn.addEventListener('click', () => {
        this.selectedRole = role.id;
        this.syncSelection();
      });
      this.characterEls.set(role.id, actorBtn);
      stage.appendChild(actorBtn);
    }

    // Bottom info ribbon + big PLAY button
    const bottomBar = document.createElement('div');
    bottomBar.className = 'lobby-bottom-bar';

    this.detailCardEl = document.createElement('div');
    this.detailCardEl.className = 'lobby-detail-card';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'lobby-play-btn';
    playBtn.innerHTML = '<span>打卡上班！</span><small>PLAY · 3 MIN</small>';
    playBtn.addEventListener('click', () => {
      this.close();
      this.onStart({
        roleId: this.selectedRole,
        modifiers: [...this.selectedMods],
        mvpOnlyItems: this.mvpOnlyItems,
      });
    });

    bottomBar.append(this.detailCardEl, playBtn);
    stage.append(topLeft, topRight, bottomBar);
    this.backdropEl.appendChild(stage);
    this.syncSelection();
    this.parent.appendChild(this.backdropEl);
  }

  private syncSelection(): void {
    for (const [roleId, el] of this.characterEls.entries()) {
      el.dataset.selected = String(roleId === this.selectedRole);
    }
    const role = ROLES.find((r) => r.id === this.selectedRole) ?? ROLES[0]!;
    this.detailCardEl.innerHTML = `
      <div class="lobby-detail-head">
        <strong>${role.name}</strong>
        <span class="lobby-title-tag">${role.title}</span>
      </div>
      <div class="lobby-detail-traits">
        <span class="trait-pro">+ ${role.passiveDesc}</span>
        <span class="trait-con">- ${role.weaknessDesc}</span>
      </div>
    `;
  }

  close(): void {
    this.backdropEl.remove();
  }
}
