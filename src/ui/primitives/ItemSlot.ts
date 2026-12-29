import type { ItemDefinition } from '../../core/types.ts';

export class ItemSlot {
  readonly el: HTMLButtonElement;
  private readonly hotkeyEl: HTMLElement;
  private readonly iconHost: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly cdEl: HTMLElement;
  private lastItemId: string | null = '__init__';

  constructor(hotkeyLabel: string, onActivate: () => void) {
    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.className = 'item-slot empty hud-interactive';
    this.el.addEventListener('click', onActivate);

    this.hotkeyEl = document.createElement('span');
    this.hotkeyEl.className = 'slot-hotkey';
    this.hotkeyEl.textContent = hotkeyLabel;

    this.iconHost = document.createElement('div');
    this.nameEl = document.createElement('span');
    this.nameEl.className = 'slot-name';
    this.cdEl = document.createElement('div');
    this.cdEl.className = 'slot-cd';
    this.cdEl.style.display = 'none';

    this.el.append(this.hotkeyEl, this.iconHost, this.nameEl, this.cdEl);
  }

  update(item: ItemDefinition | null, cooldownSec: number): void {
    const nextId = item?.id ?? null;
    if (nextId !== this.lastItemId) {
      this.lastItemId = nextId;
      this.iconHost.innerHTML = '';

      if (!item) {
        this.el.className = 'item-slot empty hud-interactive';
        this.el.removeAttribute('data-rarity');
        this.el.title = '空道具槽';
        this.nameEl.textContent = '空';
      } else {
        this.el.className = 'item-slot hud-interactive';
        this.el.dataset.rarity = item.rarity;
        this.el.title = `${item.name}：${item.summary}`;
        this.nameEl.textContent = item.name;

        const img = document.createElement('img');
        img.className = 'slot-icon';
        img.alt = item.name;
        img.src = `/assets/${item.iconPath}`;
        img.onerror = () => {
          this.iconHost.innerHTML = '';
          const mono = document.createElement('div');
          mono.className = 'slot-monogram';
          mono.style.backgroundColor = item.fallbackColor;
          mono.textContent = item.name.slice(0, 2);
          this.iconHost.appendChild(mono);
        };
        this.iconHost.appendChild(img);
      }
    }

    if (item && cooldownSec > 0) {
      this.cdEl.style.display = 'flex';
      this.cdEl.textContent = `${cooldownSec.toFixed(1)}s`;
    } else {
      this.cdEl.style.display = 'none';
    }
  }
}
