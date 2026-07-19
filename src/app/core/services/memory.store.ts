import { Injectable, signal } from '@angular/core';
import { Memory } from '../models/memory.model';

/** Acceso al storage persistente de artifacts (si existe). */
interface ArtifactStorage {
  get(key: string, shared?: boolean): Promise<{ value: string } | null>;
  set(key: string, value: string, shared?: boolean): Promise<unknown>;
}
declare global {
  interface Window {
    storage?: ArtifactStorage;
  }
}

const STORAGE_KEY = 'archipelago:memories';

/**
 * Fuente de verdad de los recuerdos. Persiste en window.storage cuando está
 * disponible (artifacts), con fallback en memoria para desarrollo local.
 */
@Injectable({ providedIn: 'root' })
export class MemoryStore {
  readonly memories = signal<Memory[]>([]);
  readonly loaded = signal(false);

  async load(): Promise<void> {
    try {
      const raw = await window.storage?.get(STORAGE_KEY, true);
      if (raw?.value) {
        this.memories.set(JSON.parse(raw.value) as Memory[]);
      }
    } catch {
      // sin storage o vacío: arrancamos limpio
    }
    if (!this.memories().length) this.memories.set(this.seed());
    this.loaded.set(true);
  }

  async add(input: Pick<Memory, 'title' | 'note' | 'glyph'>): Promise<void> {
    const now = Date.now();
    const angle = Math.random() * Math.PI * 2;
    const radius = 4 + Math.sqrt(this.memories().length) * 3.2;
    const memory: Memory = {
      id: crypto.randomUUID(),
      title: input.title.trim() || 'Sin título',
      note: input.note.trim(),
      glyph: input.glyph.trim().slice(0, 2) || '✦',
      createdAt: now,
      lastVisitedAt: now,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      hue: Math.floor(Math.random() * 360),
    };
    this.memories.update((list) => [...list, memory]);
    await this.persist();
  }

  async visit(id: string): Promise<void> {
    this.memories.update((list) =>
      list.map((m) => (m.id === id ? { ...m, lastVisitedAt: Date.now() } : m)),
    );
    await this.persist();
  }

  private async persist(): Promise<void> {
    try {
      await window.storage?.set(STORAGE_KEY, JSON.stringify(this.memories()), true);
    } catch {
      // fallback en memoria: el signal ya tiene el estado
    }
  }

  private seed(): Memory[] {
    const now = Date.now();
    const day = 86_400_000;
    const base = [
      { title: 'Primer deploy', note: 'La primera vez que algo mío vivió en internet.', glyph: '🚀', ago: 1 },
      { title: 'Viaje con Andrea', note: 'Ese fin de semana que no planeamos nada.', glyph: '🌅', ago: 6 },
      { title: 'Bug imposible', note: 'Tres días. Era un typo.', glyph: '🐛', ago: 14 },
      { title: 'Café de las 2am', note: 'Cuando el código por fin compiló.', glyph: '☕', ago: 25 },
    ];
    return base.map((b, i) => {
      const angle = (i / base.length) * Math.PI * 2;
      const radius = 4 + Math.sqrt(i) * 3.2;
      return {
        id: crypto.randomUUID(),
        title: b.title,
        note: b.note,
        glyph: b.glyph,
        createdAt: now - b.ago * day,
        lastVisitedAt: now - b.ago * day,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        hue: (i * 70) % 360,
      };
    });
  }
}
