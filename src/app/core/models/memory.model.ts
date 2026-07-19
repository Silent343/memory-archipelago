export interface Memory {
  readonly id: string;
  readonly title: string;
  readonly note: string;
  /** Emoji o inicial que flota sobre el farol. */
  readonly glyph: string;
  readonly createdAt: number;
  /** Última vez que se abrió/visitó este recuerdo (epoch ms). */
  lastVisitedAt: number;
  /** Posición fija en el mar, asignada al crear. */
  readonly x: number;
  readonly z: number;
  readonly hue: number;
}

/** Días tras los cuales un farol no visitado queda casi apagado. */
export const FADE_HORIZON_DAYS = 21;

/**
 * Brillo ∈ [0.15, 1]. Decae con los días desde la última visita.
 * Nunca llega a 0: un recuerdo se atenúa, no desaparece (permanencia).
 */
export function glowOf(memory: Memory, now = Date.now()): number {
  const days = (now - memory.lastVisitedAt) / 86_400_000;
  const decayed = 1 - days / FADE_HORIZON_DAYS;
  return Math.max(0.15, Math.min(1, decayed));
}
