export interface GaugeOptions {
  label: string;
  dangerThresholdRatio?: number;
  warnThresholdRatio?: number;
  invertThresholds?: boolean;
  defaultColor?: string;
}

export class Gauge {
  readonly el: HTMLElement;
  private readonly valueEl: HTMLElement;
  private readonly fillEl: HTMLElement;
  private readonly opts: GaugeOptions;

  constructor(opts: GaugeOptions) {
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = 'gauge-wrap';

    const head = document.createElement('div');
    head.className = 'gauge-head';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = opts.label;
    this.valueEl = document.createElement('strong');
    head.append(labelSpan, this.valueEl);

    const track = document.createElement('div');
    track.className = 'gauge-track';
    this.fillEl = document.createElement('div');
    this.fillEl.className = 'gauge-fill';
    track.appendChild(this.fillEl);

    this.el.append(head, track);
  }

  setValue(value: number, max: number, subtext?: string): void {
    const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
    this.fillEl.style.width = `${Math.round(ratio * 100)}%`;
    this.valueEl.textContent = subtext ?? `${Math.round(value)} / ${Math.round(max)}`;

    const warn = this.opts.warnThresholdRatio ?? 0.5;
    const danger = this.opts.dangerThresholdRatio ?? 0.8;
    const isDanger = this.opts.invertThresholds ? ratio <= danger : ratio >= danger;
    const isWarn = this.opts.invertThresholds ? ratio <= warn : ratio >= warn;

    this.el.classList.toggle('gauge-danger', isDanger);
    if (isDanger) {
      this.fillEl.style.backgroundColor = '#ef4444';
    } else if (isWarn) {
      this.fillEl.style.backgroundColor = '#f59e0b';
    } else {
      this.fillEl.style.backgroundColor = this.opts.defaultColor ?? '#22c55e';
    }
  }
}
