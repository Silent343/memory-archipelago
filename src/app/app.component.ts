import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { MemoryStore } from './core/services/memory.store';
import { glowOf } from './core/models/memory.model';
import { ArchipelagoScene } from './features/archipelago.scene';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe],
  providers: [ArchipelagoScene],
  template: `
    <main>
      <canvas #canvas></canvas>

      <header class="hud">
        <h1>Archipiélago de recuerdos</h1>
        <p>Cada farol es un recuerdo. Los que visitas seguido brillan más fuerte.</p>
        <button class="new" type="button" (click)="composing.set(!composing())">
          {{ composing() ? 'Cancelar' : '+ Nuevo recuerdo' }}
        </button>
      </header>

      @if (composing()) {
        <div class="composer">
          <input #glyphEl placeholder="✦" maxlength="2" class="glyph" />
          <input #titleEl placeholder="Título del recuerdo" class="title" />
          <textarea #noteEl placeholder="¿Qué recuerdas de ese momento?" rows="3"></textarea>
          <button
            type="button"
            (click)="create(titleEl.value, noteEl.value, glyphEl.value); titleEl.value=''; noteEl.value=''; glyphEl.value='';"
          >
            Encender farol
          </button>
        </div>
      }

      @if (hoveredTitle(); as title) {
        <p class="hover-hint">{{ title }} — clic para revisitar</p>
      }

      @if (selected(); as m) {
        <aside class="panel" [style.--hue]="m.hue">
          <div class="glyph-big">{{ m.glyph }}</div>
          <h2>{{ m.title }}</h2>
          @if (m.note) { <p class="note">{{ m.note }}</p> }
          <dl>
            <div><dt>Creado</dt><dd>{{ m.createdAt | date: 'dd MMM yyyy' }}</dd></div>
            <div><dt>Brillo actual</dt><dd>{{ (glow(m) * 100).toFixed(0) }}%</dd></div>
          </dl>
          <button type="button" (click)="scene.focusOn(null)">Cerrar</button>
        </aside>
      }
    </main>
  `,
  styles: `
    main { position: relative; height: 100vh; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; }
    canvas:active { cursor: grabbing; }
    .hud { position: absolute; top: 28px; left: 32px; max-width: 320px; }
    .hud h1 { font-size: 26px; font-weight: 700; }
    .hud > p { margin: 6px 0 14px; font-size: 13px; line-height: 1.5; color: rgba(230, 236, 255, 0.6); }
    .new {
      padding: 10px 18px; border-radius: 999px; border: 1px solid rgba(230, 236, 255, 0.25);
      background: transparent; color: var(--mist); font-weight: 600; cursor: pointer;
    }
    .new:hover { border-color: var(--glow); }
    .composer {
      position: absolute; top: 150px; left: 32px; width: min(320px, calc(100vw - 64px));
      display: flex; flex-direction: column; gap: 10px; padding: 18px;
      background: var(--panel-bg); border: 1px solid rgba(230, 236, 255, 0.14); border-radius: 14px;
    }
    .composer input, .composer textarea {
      padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(230, 236, 255, 0.2);
      background: rgba(6, 10, 22, 0.7); color: var(--mist); font-size: 14px; resize: none;
    }
    .composer .glyph { width: 60px; text-align: center; font-size: 20px; }
    .composer button {
      padding: 10px; border-radius: 10px; border: none; background: var(--glow);
      color: var(--ink); font-weight: 700; cursor: pointer;
    }
    .hover-hint {
      position: absolute; bottom: 28px; left: 50%; transform: translateX(-50%);
      font-family: var(--font-mono); font-size: 13px; padding: 8px 16px; border-radius: 999px;
      background: var(--panel-bg); border: 1px solid rgba(230, 236, 255, 0.15); pointer-events: none;
    }
    .panel {
      position: absolute; top: 24px; right: 24px; width: min(320px, calc(100vw - 48px));
      padding: 24px; border-radius: 14px; text-align: center;
      background: var(--panel-bg); backdrop-filter: blur(12px);
      border: 1px solid hsl(var(--hue), 60%, 55%);
      box-shadow: 0 0 40px hsla(var(--hue), 70%, 55%, 0.25);
      animation: rise 0.4s ease;
    }
    @keyframes rise { from { transform: translateY(16px); opacity: 0; } to { transform: none; opacity: 1; } }
    .glyph-big { font-size: 48px; margin-bottom: 8px; }
    .panel h2 { font-size: 22px; font-weight: 700; }
    .note { margin: 10px 0 18px; font-size: 14px; line-height: 1.55; color: rgba(230, 236, 255, 0.8); }
    .panel dl { text-align: left; margin-bottom: 18px; }
    .panel dl div { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid rgba(230, 236, 255, 0.08); font-size: 13px; }
    .panel dt { color: rgba(230, 236, 255, 0.55); }
    .panel button {
      width: 100%; padding: 10px; border-radius: 10px; border: 1px solid rgba(230, 236, 255, 0.25);
      background: transparent; color: var(--mist); font-weight: 600; cursor: pointer;
    }
  `,
})
export class AppComponent implements OnDestroy {
  readonly store = inject(MemoryStore);
  readonly scene = inject(ArchipelagoScene);
  readonly composing = signal(false);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private ready = false;

  constructor() {
    void this.store.load();

    afterNextRender(() => {
      this.scene.init(this.canvasRef().nativeElement);
      this.ready = true;
      this.scene.sync(this.store.memories());
    });

    // El mar se re-sincroniza cada vez que cambian los recuerdos
    effect(() => {
      const memories = this.store.memories();
      if (this.ready) this.scene.sync(memories);
    });

    // Al seleccionar un farol, se marca como visitado (sube su brillo)
    effect(() => {
      const id = this.scene.selectedId();
      if (id) void this.store.visit(id);
    });
  }

  readonly selected = computed(() => {
    const id = this.scene.selectedId();
    return this.store.memories().find((m) => m.id === id) ?? null;
  });

  readonly hoveredTitle = computed(() => {
    const id = this.scene.hoveredId();
    if (!id || id === this.scene.selectedId()) return null;
    return this.store.memories().find((m) => m.id === id)?.title ?? null;
  });

  glow(m: Parameters<typeof glowOf>[0]): number {
    return glowOf(m);
  }

  create(title: string, note: string, glyph: string): void {
    if (!title.trim() && !note.trim()) return;
    void this.store.add({ title, note, glyph });
    this.composing.set(false);
  }

  ngOnDestroy(): void {
    this.scene.dispose();
  }
}
