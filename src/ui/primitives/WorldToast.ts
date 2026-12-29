export interface WorldToastProjector {
  (x: number, y: number, z: number): { x: number; y: number; visible: boolean };
}

interface ActiveToast {
  el: HTMLElement;
  worldX: number;
  worldY: number;
  worldZ: number;
  expiresAtMs: number;
}

export class WorldToastLayer {
  readonly el: HTMLElement;
  private readonly toasts: ActiveToast[] = [];

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'toast-layer';
  }

  spawn(text: string, color: string, worldX: number, worldY: number, worldZ: number): void {
    const el = document.createElement('div');
    el.className = 'world-toast';
    el.style.color = color;
    el.textContent = text;
    this.el.appendChild(el);

    this.toasts.push({
      el,
      worldX,
      worldY,
      worldZ,
      expiresAtMs: performance.now() + 1450
    });
  }

  update(project: WorldToastProjector): void {
    const now = performance.now();
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i]!;
      if (now >= t.expiresAtMs) {
        t.el.remove();
        this.toasts.splice(i, 1);
        continue;
      }
      const screen = project(t.worldX, t.worldY, t.worldZ);
      t.el.style.display = screen.visible ? 'block' : 'none';
      if (screen.visible) {
        t.el.style.left = `${screen.x}px`;
        t.el.style.top = `${screen.y}px`;
      }
    }
  }

  clear(): void {
    for (const t of this.toasts) t.el.remove();
    this.toasts.length = 0;
  }
}
