# Archipiélago de recuerdos 🏮

Cada recuerdo es un farol flotante en un mar nocturno. Los que visitas seguido brillan fuerte; los que abandonas se atenúan (nunca se apagan del todo — permanencia). Angular 21 (zoneless, signals) + Three.js.

## Correr
```bash
npm install
npm start   # http://localhost:4200
```

## Cómo funciona
- **Brillo = recencia de visita**: `glowOf()` en `memory.model.ts` decae con los días desde `lastVisitedAt` (horizonte de 21 días, ajustable). Mínimo 15%: un recuerdo se atenúa, no desaparece.
- **Crear un farol**: botón "+ Nuevo recuerdo" → título, nota y un emoji. Aparece en el mar con posición e color asignados.
- **Revisitar**: al hacer clic en un farol, se marca como visitado (`lastVisitedAt = ahora`) y su luz vuelve a brillar al máximo.
- **Persistencia**: usa `window.storage` (artifacts) con `shared: true`, con fallback en memoria. Los datos son visibles para todos los usuarios del artifact — pensado para grupos.

## Como feature de Lievda
El mismo mecanismo (brillo por recencia) sirve para recuerdos de pareja: cada hito compartido es un farol, y el mar refleja qué tan "presente" mantienen cada memoria.

## Arquitectura
- `core/models` — dominio puro (Memory, glowOf). Testeable sin Angular ni Three.js.
- `core/services/memory.store.ts` — store con signals + persistencia
- `features/archipelago.scene.ts` — dueño único de Three.js, render loop fuera de la zona
