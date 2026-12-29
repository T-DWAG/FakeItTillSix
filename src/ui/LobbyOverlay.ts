import type { RoleDefinition, RoleId } from '../core/types.ts';
import { MODIFIERS_CATALOG, ROLES } from '../data/registry.ts';
import { PAL } from '../pixel/palette.ts';
import { getHdPixelImage, getRoleHdUrl, preloadPixelAtlas } from '../pixel/pixelAtlas.ts';
import { getDecorSprite } from '../pixel/pixelTiles.ts';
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
  private readonly dioramaCanvas: HTMLCanvasElement;
  private rafId = 0;
  private selectedRole: RoleId = 'intern';
  private readonly selectedMods = new Set<string>();
  private mvpOnlyItems = false;

  private readonly railEls = new Map<RoleId, HTMLButtonElement>();
  private readonly heroImgEl: HTMLImageElement;
  private readonly heroBarkEl: HTMLElement;
  private readonly calloutTopEl: HTMLElement;
  private readonly calloutBotEl: HTMLElement;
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

    const stage = document.createElement('div');
    stage.className = 'lobby-stage';

    // Crisp 16/32-bit Pixel Breakroom Diorama Canvas (640x360 pixel stage)
    this.dioramaCanvas = document.createElement('canvas');
    this.dioramaCanvas.className = 'lobby-bg-canvas pixel-art';
    this.dioramaCanvas.width = 640;
    this.dioramaCanvas.height = 360;
    stage.appendChild(this.dioramaCanvas);

    // Top Header
    const header = document.createElement('div');
    header.className = 'lobby-header';

    const topLeft = document.createElement('div');
    topLeft.className = 'lobby-brand';
    topLeft.innerHTML = `
      <div class="comic-logo-stack">
        <span class="comic-logo-line">FAKE IT TILL SIX</span>
      </div>
      <div class="lobby-sub-pill">16-BIT 像素摸鱼版 · 《演到六点！》</div>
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

    // 3-Column Pixel CS:GO Showcase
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

    // 2. Center Pixel Standing Hero Showcase + Crisp Stepped Pixel Brackets
    const centerStage = document.createElement('div');
    centerStage.className = 'csgo-hero-stage';
    centerStage.innerHTML = `
      <svg class="csgo-hero-arcs" viewBox="0 0 360 360" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="44" y="34" width="272" height="292" fill="none" stroke="rgba(250, 204, 21, 0.28)" stroke-width="3" stroke-dasharray="10 8"/>
        <path d="M 190 22 H 338 V 180" fill="none" stroke="#facc15" stroke-width="4"/>
        <path d="M 180 338 H 338 V 220" fill="none" stroke="#6ec4e8" stroke-width="4" stroke-dasharray="8 6"/>
        <line x1="16" y1="120" x2="106" y2="120" stroke="#181425" stroke-width="3" stroke-dasharray="6 4"/>
        <rect x="104" y="116" width="8" height="8" fill="#facc15" stroke="#181425" stroke-width="2"/>
        <line x1="16" y1="254" x2="106" y2="254" stroke="#181425" stroke-width="3" stroke-dasharray="6 4"/>
        <rect x="104" y="250" width="8" height="8" fill="#6ec4e8" stroke="#181425" stroke-width="2"/>
      </svg>
      <div class="csgo-pedestal-ring"></div>
      <div class="csgo-hero-shadow"></div>
    `;

    this.heroBarkEl = document.createElement('div');
    this.heroBarkEl.className = 'csgo-hero-bark';

    this.calloutTopEl = document.createElement('div');
    this.calloutTopEl.className = 'csgo-callout csgo-callout-top';

    this.calloutBotEl = document.createElement('div');
    this.calloutBotEl.className = 'csgo-callout csgo-callout-bot';

    this.heroImgEl = document.createElement('img');
    this.heroImgEl.className = 'csgo-hero-img pixel-art';

    centerStage.append(this.heroBarkEl, this.calloutTopEl, this.calloutBotEl, this.heroImgEl);

    // 3. Right Wrap-Around Pixel Dossier Card
    const rightDossier = document.createElement('div');
    rightDossier.className = 'csgo-dossier-panel';

    this.dossierBodyEl = document.createElement('div');
    this.dossierBodyEl.className = 'csgo-dossier-body';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'lobby-play-btn';
    playBtn.innerHTML = '<span>打卡上班！</span><small>PLAY · 17:57 -> 18:00</small>';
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
    stage.append(header, showcaseGrid);
    this.backdropEl.appendChild(stage);
    this.syncSelection();
    this.parent.appendChild(this.backdropEl);

    this.startDioramaLoop();
  }

  private startDioramaLoop(): void {
    const start = performance.now();
    const tick = (now: number) => {
      if (!this.backdropEl.isConnected) return;
      const elapsedSec = Math.max(0, (now - start) / 1000);
      const bobStep = Math.floor(elapsedSec * 2.2) & 1;

      this.heroImgEl.style.transform = `translateY(${bobStep === 1 ? -4 : 0}px)`;
      this.drawPixelBreakroom(elapsedSec);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawPixelBreakroom(elapsedSec: number): void {
    const ctx = this.dioramaCanvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const w = 640;
    const h = 360;

    // Outer deep void + cutaway frame
    ctx.fillStyle = PAL.V;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = PAL.K;
    ctx.fillRect(24, 24, w - 48, h - 48);

    // Cream drywall back wall + trim
    ctx.fillStyle = PAL.C1;
    ctx.fillRect(30, 34, w - 60, 102);
    ctx.fillStyle = PAL.C2;
    ctx.fillRect(30, 114, w - 60, 22);
    ctx.fillStyle = PAL.O2;
    ctx.fillRect(30, 136, w - 60, 8);
    ctx.fillStyle = 'rgba(18, 16, 29, 0.22)';
    ctx.fillRect(30, 144, w - 60, 6);

    // Warm sunlit wood floorboards
    for (let y = 144; y < h - 30; y += 16) {
      for (let x = 30; x < w - 30; x += 48) {
        ctx.fillStyle = (((x / 48) | 0) + ((y / 16) | 0)) % 2 === 0 ? PAL.O1 : PAL.C2;
        ctx.fillRect(x, y, 47, 15);
      }
    }

    // Center hero warm spotlight pool on floorboards
    ctx.fillStyle = 'rgba(254, 240, 138, 0.34)';
    ctx.fillRect(210, 178, 196, 126);

    // Wall punch-clock & lockers on left
    ctx.fillStyle = PAL.K;
    ctx.fillRect(46, 56, 52, 80);
    ctx.fillStyle = PAL.S2;
    ctx.fillRect(50, 60, 20, 72);
    ctx.fillRect(74, 60, 20, 72);

    // Corkboard with memos in center wall
    ctx.fillStyle = PAL.K;
    ctx.fillRect(226, 50, 84, 52);
    ctx.fillStyle = PAL.O2;
    ctx.fillRect(230, 54, 76, 44);
    ctx.fillStyle = PAL.Y1;
    ctx.fillRect(236, 60, 14, 14);
    ctx.fillStyle = PAL.B1;
    ctx.fillRect(258, 64, 14, 12);
    ctx.fillStyle = PAL.R1;
    ctx.fillRect(278, 58, 16, 14);

    // Stamp decor sprites cleanly scaled 2x
    const clock = getDecorSprite('clock');
    if (clock) ctx.drawImage(clock, 326, 58, clock.width * 3, clock.height * 3);
    const ext = getDecorSprite('extinguisher');
    if (ext) ctx.drawImage(ext, 164, 96, ext.width * 3, ext.height * 3);

    // Stamp rich HD Pixel Props along back counter & right breakroom zone
    const stampHd = (key: Parameters<typeof getHdPixelImage>[0], cx: number, bottomY: number, hPx: number) => {
      const img = getHdPixelImage(key);
      if (!img) return;
      const wPx = Math.round((img.naturalWidth / img.naturalHeight) * hPx);
      ctx.drawImage(img, Math.round(cx - wPx / 2), Math.round(bottomY - hPx), wPx, hPx);
    };
    stampHd('prop_whiteboard', 196, 152, 68);
    stampHd('prop_cooler', 378, 152, 72);
    stampHd('prop_coffee', 442, 156, 68);
    stampHd('prop_fridge', 524, 158, 80);
    stampHd('prop_sofa', 476, 266, 70);

    // Animated tiny steam pixel above coffee machine
    const blink = Math.floor(elapsedSec * 3) & 1;
    ctx.fillStyle = PAL.W;
    ctx.fillRect(436, 80 - blink * 4, 4, 4);
    ctx.fillRect(446, 76 - (1 - blink) * 4, 4, 4);
  }

  private syncSelection(): void {
    for (const [roleId, el] of this.railEls.entries()) {
      el.dataset.selected = String(roleId === this.selectedRole);
    }

    const role = ROLES.find((r) => r.id === this.selectedRole) ?? ROLES[0]!;
    this.heroImgEl.classList.remove('hero-enter');
    void this.heroImgEl.offsetWidth;
    this.heroImgEl.src = getRoleHdUrl(role.id);
    this.heroImgEl.alt = role.name;
    this.heroImgEl.classList.add('hero-enter');

    this.heroBarkEl.textContent = ROLE_BARK[role.id];
    this.calloutTopEl.innerHTML = `<span class="callout-k">定位</span><strong>${role.title}</strong>`;
    this.calloutBotEl.innerHTML = `<span class="callout-k">初始防具</span><strong>${
      role.startingMasks > 0 ? `假笑面具 ×${role.startingMasks}` : '无面具(裸奔)'
    }</strong>`;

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
          <span class="dossier-badge">${role.title}</span>
        </div>
        <div class="dossier-tagline">${ROLE_TAGLINE[role.id]}</div>
      </div>

      <div class="dossier-section-label">AGENT STATS</div>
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
    cancelAnimationFrame(this.rafId);
    this.backdropEl.remove();
  }
}
