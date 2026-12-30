import type { RoleDefinition, RoleId } from '../core/types.ts';
import { MODIFIERS_CATALOG, ROLES } from '../data/registry.ts';
import { PAL } from '../pixel/palette.ts';
import { getRoleHdUrl, preloadPixelAtlas } from '../pixel/pixelAtlas.ts';
import type { StartConfig } from './HudOverlay.ts';

const ROLE_BARK: Record<RoleId, string> = {
  intern: '前辈，这个报错能问 AI 吗…',
  veteran: '工位能坐着绝不站着，先撑到六点',
  workaholic: '我还能再改十版方案！！',
  prompter: '别慌，一切皆可 Prompt！',
};

const ROLE_TAGLINE: Record<RoleId, string> = {
  intern: '高移速拾荒新兵 · 跑路抢电梯最快的仔',
  veteran: '职场抗压老油条 · 开局带面具坐享摸鱼',
  workaholic: '移动高压发生器 · 靠近同事狂加红温',
  prompter: 'AI 算力原教旨主义者 · 识破伪装克星',
};

const ROLE_THEME: Record<
  RoleId,
  { accent: string; glow: string; badge: string; emote: string }
> = {
  intern: {
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.36)',
    badge: '脆皮新兵',
    emote: '💦 慌张!',
  },
  veteran: {
    accent: '#facc15',
    glow: 'rgba(250, 204, 21, 0.34)',
    badge: '摸鱼宗师',
    emote: '☕ 稳如老狗',
  },
  workaholic: {
    accent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.40)',
    badge: '高压发动机',
    emote: '💢 卷死你们!',
  },
  prompter: {
    accent: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.36)',
    badge: '赛博术士',
    emote: '⚡ 算力拉满',
  },
};

function computeStatSegments(
  role: RoleDefinition
): Array<{ label: string; score: number; color: string }> {
  const speedScore = Math.max(1, Math.min(5, Math.round((role.moveSpeedMult - 0.8) / 0.1)));
  const kpiScore = Math.max(1, Math.min(5, Math.round(role.handWorkKpiMult * 2.8)));
  const healScore = Math.max(
    1,
    Math.min(5, Math.round((role.toiletHealMult + role.tokenHealMult) * 1.6))
  );
  const tankScore = Math.max(
    1,
    Math.min(5, 2 + role.startingMasks * 2 - (role.bossHeatMult > 1.1 ? 1 : 0))
  );
  return [
    { label: '跑路移速', score: speedScore, color: PAL.B2 },
    { label: '手敲 KPI', score: kpiScore, color: PAL.Y2 },
    { label: '摸鱼回血', score: healScore, color: PAL.G2 },
    { label: '初始抗压', score: tankScore, color: PAL.P2 },
  ];
}

export class LobbyOverlay {
  private readonly backdropEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private selectedRole: RoleId = 'intern';
  private readonly selectedMods = new Set<string>();
  private mvpOnlyItems = false;

  private readonly railEls = new Map<RoleId, HTMLButtonElement>();
  private readonly heroImgEl: HTMLImageElement;
  private readonly heroBarkEl: HTMLElement;
  private readonly heroEmoteEl: HTMLElement;
  private readonly dossierBodyEl: HTMLElement;
  private readonly modPopoverEl: HTMLElement;
  private readonly modBtnEl: HTMLButtonElement;
  private readonly poolBtnEl: HTMLButtonElement;

  constructor(
    private readonly parent: HTMLElement,
    private readonly onStart: (cfg: StartConfig) => void
  ) {
    preloadPixelAtlas();

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'lobby-screen hud-interactive';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'lobby-stage';

    const bgImg = document.createElement('img');
    bgImg.className = 'lobby-bg-img pixel-art';
    bgImg.src = '/assets/pixel/lobby_stage_bg.jpg';
    bgImg.alt = '';

    const vignette = document.createElement('div');
    vignette.className = 'lobby-vignette';

    this.stageEl.append(bgImg, vignette);

    // Top Header
    const header = document.createElement('div');
    header.className = 'lobby-header';

    const topLeft = document.createElement('div');
    topLeft.className = 'lobby-brand';
    topLeft.innerHTML = `
      <div class="comic-logo-stack">
        <span class="comic-logo-line lobby-logo-display">FAKE IT TILL SIX</span>
      </div>
      <div class="lobby-sub-pill">《演到六点！》 · 17:57 极限摸鱼生存赛</div>
    `;

    const topRight = document.createElement('div');
    topRight.className = 'lobby-top-right';

    this.modBtnEl = document.createElement('button');
    this.modBtnEl.type = 'button';
    this.modBtnEl.className = 'lobby-pill-btn';
    this.modBtnEl.textContent = '今日词条 (0)';

    this.poolBtnEl = document.createElement('button');
    this.poolBtnEl.type = 'button';
    this.poolBtnEl.className = 'lobby-pill-btn';
    this.poolBtnEl.textContent = '全 24 道具池';
    this.poolBtnEl.addEventListener('click', () => {
      this.mvpOnlyItems = !this.mvpOnlyItems;
      this.poolBtnEl.textContent = this.mvpOnlyItems ? '仅 MVP 8 道具' : '全 24 道具池';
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
        this.modBtnEl.textContent = `今日词条 (${this.selectedMods.size})`;
      });
      modGrid.appendChild(btn);
    }
    this.modPopoverEl.append(popTitle, modGrid);

    this.modBtnEl.addEventListener('click', () => {
      this.modPopoverEl.classList.toggle('hidden');
    });

    topRight.append(this.modBtnEl, this.poolBtnEl, this.modPopoverEl);
    header.append(topLeft, topRight);

    // 3-Column Polished Pixel Showcase
    const showcaseGrid = document.createElement('div');
    showcaseGrid.className = 'csgo-showcase-grid';

    // 1. Left Vertical Pixel Agent Rail
    const leftRail = document.createElement('div');
    leftRail.className = 'csgo-agent-rail';
    const railHeader = document.createElement('div');
    railHeader.className = 'csgo-rail-header';
    railHeader.textContent = '▶ 打工人名册 · ROSTER';
    leftRail.appendChild(railHeader);

    for (const role of ROLES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'csgo-rail-item';
      card.dataset.selected = String(role.id === this.selectedRole);
      card.innerHTML = `
        <div class="csgo-rail-thumb">
          <img class="pixel-art" src="${getRoleHdUrl(role.id)}" alt="${role.name}" />
        </div>
        <div class="csgo-rail-meta">
          <div class="csgo-rail-name">${role.name}</div>
          <div class="csgo-rail-role">${role.title}</div>
        </div>
      `;
      card.addEventListener('click', () => {
        if (this.selectedRole !== role.id) {
          this.selectedRole = role.id;
          this.syncSelection();
        }
      });
      this.railEls.set(role.id, card);
      leftRail.appendChild(card);
    }

    // 2. Center Grounded Standing Hero Spotlight + Dynamic Comic Aura & Emotes
    const centerStage = document.createElement('div');
    centerStage.className = 'csgo-hero-stage';

    const aura = document.createElement('div');
    aura.className = 'hero-comic-aura';

    const shadow = document.createElement('div');
    shadow.className = 'csgo-hero-shadow';

    this.heroBarkEl = document.createElement('div');
    this.heroBarkEl.className = 'csgo-hero-bark';

    this.heroEmoteEl = document.createElement('div');
    this.heroEmoteEl.className = 'hero-emote-chip';

    this.heroImgEl = document.createElement('img');
    this.heroImgEl.className = 'csgo-hero-img pixel-art';

    centerStage.append(aura, shadow, this.heroEmoteEl, this.heroBarkEl, this.heroImgEl);

    // 3. Right Sleek Pixel Dossier Card
    const rightDossier = document.createElement('div');
    rightDossier.className = 'csgo-dossier-panel';

    this.dossierBodyEl = document.createElement('div');
    this.dossierBodyEl.className = 'csgo-dossier-body';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'lobby-play-btn';
    playBtn.innerHTML = '<span>打卡上班！</span><small>PLAY · 17:57 → 18:00</small>';
    playBtn.addEventListener('click', () => {
      this.close();
      this.onStart({
        roleId: this.selectedRole,
        modifiers: [...this.selectedMods],
        mvpOnlyItems: this.mvpOnlyItems,
      });
    });

    rightDossier.append(this.dossierBodyEl, playBtn);
    showcaseGrid.append(leftRail, centerStage, rightDossier);
    this.stageEl.append(header, showcaseGrid);
    this.backdropEl.appendChild(this.stageEl);
    this.syncSelection();
    this.parent.appendChild(this.backdropEl);
  }

  private syncSelection(): void {
    for (const [roleId, el] of this.railEls.entries()) {
      el.dataset.selected = String(roleId === this.selectedRole);
    }

    const role = ROLES.find((r) => r.id === this.selectedRole) ?? ROLES[0]!;
    const theme = ROLE_THEME[role.id];

    this.stageEl.style.setProperty('--role-accent', theme.accent);
    this.stageEl.style.setProperty('--role-glow', theme.glow);

    this.heroImgEl.classList.remove('hero-enter');
    this.heroEmoteEl.classList.remove('emote-pop');
    void this.heroImgEl.offsetWidth;
    this.heroImgEl.src = getRoleHdUrl(role.id);
    this.heroImgEl.alt = role.name;
    this.heroImgEl.classList.add('hero-enter');

    this.heroBarkEl.textContent = ROLE_BARK[role.id];
    this.heroEmoteEl.textContent = theme.emote;
    this.heroEmoteEl.classList.add('emote-pop');

    const shieldPill =
      role.startingMasks > 0 ? `🎭 假笑面具 ×${role.startingMasks}` : '🦺 无面具 · 裸奔流';

    const stats = computeStatSegments(role);
    const statsHtml = stats
      .map((st) => {
        const blocks = Array.from({ length: 5 }, (_, idx) => {
          const filled = idx < st.score;
          return `<span class="stat-seg ${filled ? 'filled' : ''}" style="${
            filled ? `background:${st.color}` : ''
          }"></span>`;
        }).join('');
        return `
          <div class="csgo-stat-row">
            <span class="csgo-stat-label">${st.label}</span>
            <div class="csgo-stat-segs">${blocks}</div>
          </div>
        `;
      })
      .join('');

    this.dossierBodyEl.innerHTML = `
      <div class="dossier-head">
        <div class="dossier-name-row">
          <span class="dossier-name">${role.name}</span>
          <span class="dossier-badge">${theme.badge}</span>
        </div>
        <div class="dossier-tagline">${ROLE_TAGLINE[role.id]}</div>
        <div class="dossier-armor-pill">${shieldPill}</div>
      </div>

      <div class="dossier-section-label">AGENT STATS · 摸鱼面板</div>
      <div class="csgo-stats-grid">${statsHtml}</div>

      <div class="dossier-trait-card passive">
        <div class="trait-label">+ 核心被动</div>
        <div class="trait-text">${role.passiveDesc}</div>
      </div>

      <div class="dossier-trait-card weakness">
        <div class="trait-label">- 喜剧短板</div>
        <div class="trait-text">${role.weaknessDesc}</div>
      </div>
    `;
  }

  close(): void {
    this.backdropEl.remove();
  }
}
