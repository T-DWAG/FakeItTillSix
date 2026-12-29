import type { GameEvent } from './types.ts';

export type EventListener = (event: GameEvent) => void;

export class EventBus {
  private listeners = new Set<EventListener>();
  private history: GameEvent[] = [];
  private readonly maxHistory: number;

  constructor(maxHistory = 120) {
    this.maxHistory = maxHistory;
  }

  on(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: GameEvent): void {
    this.history.push(event);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  getHistory(): readonly GameEvent[] {
    return this.history;
  }

  clearHistory(): void {
    this.history = [];
  }
}
