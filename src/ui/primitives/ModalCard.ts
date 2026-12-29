export interface ModalButtonConfig {
  label: string;
  variant?: 'primary' | 'secondary';
  onClick: () => void;
}

export class ModalCard {
  readonly backdrop: HTMLElement;

  constructor(
    title: string,
    subtitle: string,
    bodyContent: HTMLElement,
    buttons: ModalButtonConfig[]
  ) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'modal-backdrop';

    const card = document.createElement('div');
    card.className = 'modal-card';

    const header = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.className = 'modal-title';
    h2.textContent = title;
    const p = document.createElement('p');
    p.className = 'modal-subtitle';
    p.textContent = subtitle;
    header.append(h2, p);

    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.justifyContent = 'flex-end';
    footer.style.gap = '10px';

    for (const cfg of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cfg.variant === 'secondary' ? 'btn-small' : 'btn-primary';
      btn.textContent = cfg.label;
      btn.addEventListener('click', cfg.onClick);
      footer.appendChild(btn);
    }

    card.append(header, bodyContent, footer);
    this.backdrop.appendChild(card);
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.backdrop);
  }

  close(): void {
    this.backdrop.remove();
  }
}
