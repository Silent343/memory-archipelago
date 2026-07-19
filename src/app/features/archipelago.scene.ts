import { Injectable, NgZone, inject, signal } from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Memory, glowOf } from '../core/models/memory.model';

interface Lantern {
  group: THREE.Group;
  light: THREE.PointLight;
  flame: THREE.Mesh;
  memory: Memory;
  bobPhase: number;
}

/** Dueño único del mar de faroles. */
@Injectable()
export class ArchipelagoScene {
  private readonly zone = inject(NgZone);

  readonly hoveredId = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private frameId = 0;

  private lanterns = new Map<string, Lantern>();
  private water!: THREE.Mesh;

  private readonly onResize = () => this.resize();
  private readonly onPointerMove = (e: PointerEvent) => this.trackPointer(e);
  private readonly onClick = () => this.pick();

  init(canvas: HTMLCanvasElement): void {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a16);
    this.scene.fog = new THREE.FogExp2(0x060a16, 0.028);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    this.camera.position.set(0, 9, 16);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 46;
    this.controls.target.set(0, 1, 0);

    this.buildEnvironment();

    this.resize();
    window.addEventListener('resize', this.onResize);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('click', this.onClick);
    this.zone.runOutsideAngular(() => this.animate());
  }

  sync(memories: readonly Memory[]): void {
    const seen = new Set<string>();
    for (const m of memories) {
      seen.add(m.id);
      if (!this.lanterns.has(m.id)) this.buildLantern(m);
      else this.lanterns.get(m.id)!.memory = m;
    }
    // Quitar faroles que ya no existen
    for (const [id, lantern] of this.lanterns) {
      if (!seen.has(id)) {
        this.scene.remove(lantern.group);
        this.lanterns.delete(id);
      }
    }
  }

  focusOn(id: string | null): void {
    this.selectedId.set(id);
    const lantern = id ? this.lanterns.get(id) : null;
    if (!lantern) return;
    const target = lantern.group.position.clone().setY(1.5);
    const start = this.controls.target.clone();
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min((now - t0) / 650, 1);
      const e = 1 - Math.pow(1 - k, 3);
      this.controls.target.lerpVectors(start, target, e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.onResize);
    const c = this.renderer?.domElement;
    c?.removeEventListener('pointermove', this.onPointerMove);
    c?.removeEventListener('click', this.onClick);
    this.controls?.dispose();
    this.scene?.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    this.renderer?.dispose();
  }

  // ── Entorno ──────────────────────────────────────────────────────

  private buildEnvironment(): void {
    this.scene.add(new THREE.HemisphereLight(0x2a3a6a, 0x05060f, 0.5));
    const moon = new THREE.DirectionalLight(0x9fb4ff, 0.35);
    moon.position.set(8, 20, -12);
    this.scene.add(moon);

    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200, 60, 60),
      new THREE.MeshStandardMaterial({
        color: 0x0a1430,
        roughness: 0.35,
        metalness: 0.6,
        transparent: true,
        opacity: 0.94,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.scene.add(this.water);

    // Estrellas
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      const r = 70 + Math.random() * 50;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.5;
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) + 6;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(
      new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdce4ff, size: 0.3 })),
    );
  }

  private buildLantern(memory: Memory): void {
    const group = new THREE.Group();
    group.position.set(memory.x, 0, memory.z);
    group.userData['id'] = memory.id;

    const color = new THREE.Color().setHSL(memory.hue / 360, 0.7, 0.6);

    // Boya de madera
    const buoy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.45, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2f2a, flatShading: true }),
    );
    buoy.position.y = 0.25;
    group.add(buoy);

    // Poste
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a2320 }),
    );
    post.position.y = 1.05;
    group.add(post);

    // Farol (vidrio emisivo)
    const glass = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1,
        transparent: true,
        opacity: 0.9,
      }),
    );
    glass.position.y = 1.7;
    glass.name = 'flame';
    group.add(glass);

    // Luz puntual: la intensidad = el brillo del recuerdo
    const light = new THREE.PointLight(color, 1, 8, 2);
    light.position.set(0, 1.7, 0);
    group.add(light);

    // Halo de selección en el agua
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.85, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    halo.name = 'halo';
    group.add(halo);

    group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.userData['id'] = memory.id;
    });

    this.lanterns.set(memory.id, {
      group,
      light,
      flame: glass,
      memory,
      bobPhase: Math.random() * Math.PI * 2,
    });
    this.scene.add(group);
  }

  // ── Interacción ──────────────────────────────────────────────────

  private trackPointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      [...this.lanterns.values()].map((l) => l.group),
      true,
    );
    const id = (hits[0]?.object.userData['id'] as string | undefined) ?? null;
    if (id !== this.hoveredId()) {
      this.zone.run(() => this.hoveredId.set(id));
      this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    }
  }

  private pick(): void {
    this.zone.run(() => this.focusOn(this.hoveredId()));
  }

  // ── Loop ──────────────────────────────────────────────────────────

  private animate = (): void => {
    this.frameId = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();

    for (const [id, l] of this.lanterns) {
      const glow = glowOf(l.memory);
      // Balanceo en el agua
      l.group.position.y = Math.sin(t * 0.9 + l.bobPhase) * 0.12;
      l.group.rotation.z = Math.sin(t * 0.7 + l.bobPhase) * 0.04;

      // Brillo objetivo con un latido sutil
      const flicker = 0.9 + Math.sin(t * 3 + l.bobPhase) * 0.1;
      const target = glow * flicker;
      l.light.intensity = THREE.MathUtils.lerp(l.light.intensity, target * 3, 0.1);
      const mat = l.flame.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, target, 0.1);

      const active = id === this.hoveredId() || id === this.selectedId();
      const halo = l.group.getObjectByName('halo') as THREE.Mesh;
      const hmat = halo.material as THREE.MeshBasicMaterial;
      hmat.opacity = THREE.MathUtils.lerp(hmat.opacity, active ? 0.8 : 0, 0.12);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private resize(): void {
    const canvas = this.renderer.domElement;
    const { clientWidth: w, clientHeight: h } = canvas.parentElement ?? canvas;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
