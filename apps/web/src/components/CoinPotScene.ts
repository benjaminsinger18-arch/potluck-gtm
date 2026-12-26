import {
  AmbientLight, BufferGeometry, CanvasTexture, CircleGeometry, Color, Curve, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage,
  ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Group A is gold, B silver, everything else copper. */
export type Metal = "gold" | "silver" | "copper";
export interface PotCoin { id: string; metal: Metal }
export interface PotHandle { hover: (clientX: number, clientY: number) => string | null; leave: () => void; resize: () => void; dispose: () => void }

const METAL: Record<Metal, string> = { gold: "#ffb31a", silver: "#aebdbb", copper: "#b8602c" };
const RAINBOW = ["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"];
const COIN_R = 0.24, COIN_H = 0.07, RIM_Y = 0.62, RIM_R = 1.16, FLOOR_Y = -1.12;
/** More coins than this and they only hide each other. */
export const MAX_COINS = 420;

/** Repeatable "random", so the same list always lands the same way. */
const rand = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

interface Spot { pos: Vector3; tilt: [number, number, number]; delay: number }

/** In the pot: a heap, best coins on top. On the floor: a loose ring around it. */
function place(coins: PotCoin[]): Spot[] {
  const inside = coins.filter((c) => c.metal !== "copper").length, outside = coins.length - inside;
  const spread = Math.min(1, Math.sqrt(inside / 34)), tall = Math.min(0.78, 0.1 + inside * 0.0085);
  let a = 0, b = 0;
  return coins.map((c, i) => {
    if (c.metal !== "copper") {
      const n = a++, r = (RIM_R - COIN_R * 0.55) * spread * Math.sqrt((n + 0.4) / Math.max(1, inside)), t = n * GOLDEN;
      const slope = r / RIM_R;
      const y = RIM_Y - 0.06 + tall * (1 - slope * slope) + rand(i, 1) * 0.05;
      // Lean outward with the slope of the heap, plus some mess.
      const lean = 0.2 + slope * 0.62 + (rand(i, 2) - 0.5) * 0.55;
      return { pos: new Vector3(Math.cos(t) * r, y, Math.sin(t) * r), tilt: [Math.sin(t) * lean, rand(i, 3) * 6.3, -Math.cos(t) * lean], delay: 0.35 + (1 - n / Math.max(1, inside)) * 0.9 + rand(i, 4) * 0.12 };
    }
    const n = b++, t = n * GOLDEN + 0.6, k = Math.sqrt((n + 0.5) / Math.max(1, outside));
    const r = 1.25 + k * Math.min(1.45, 0.5 + outside * 0.018), layer = rand(i, 5) > 0.8 ? 1 : 0;
    return { pos: new Vector3(Math.cos(t) * r * 1.16, FLOOR_Y + COIN_H / 2 + layer * COIN_H, Math.sin(t) * r * 0.8), tilt: [layer * (rand(i, 6) - 0.5) * 0.35, rand(i, 7) * 6.3, layer * (rand(i, 8) - 0.5) * 0.35], delay: rand(i, 9) * 0.7 };
  });
}

/** A coin with a raised edge and a slight dish, so the light has something to catch. */
function coinGeometry(): BufferGeometry {
  const r = COIN_R, h = COIN_H / 2;
  const p: [number, number][] = [[0, -h * 0.55], [r * 0.78, -h * 0.55], [r * 0.84, -h], [r * 0.96, -h], [r, -h * 0.6], [r, h * 0.6], [r * 0.96, h], [r * 0.84, h], [r * 0.78, h * 0.55], [0, h * 0.55]];
  return new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), 28);
}

function shamrock(): BufferGeometry {
  const s = new Shape();
  // Three heart-shaped leaves around the middle.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3, at = (d: number, w: number): [number, number] => [Math.cos(a) * d - Math.sin(a) * w, Math.sin(a) * d + Math.cos(a) * w];
    if (!i) s.moveTo(0, 0);
    s.bezierCurveTo(...at(0.05, 0.16), ...at(0.2, 0.22), ...at(0.28, 0.12));
    s.bezierCurveTo(...at(0.33, 0.05), ...at(0.28, 0.01), ...at(0.24, 0));
    s.bezierCurveTo(...at(0.28, -0.01), ...at(0.33, -0.05), ...at(0.28, -0.12));
    s.bezierCurveTo(...at(0.2, -0.22), ...at(0.05, -0.16), 0, 0);
  }
  return new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 10 });
}

/** Half a circle, left to right. A tube is drawn along its length, so it can grow from one end. */
class Arc extends Curve<Vector3> {
  constructor(private r: number) { super(); }
  override getPoint(t: number, out = new Vector3()) { const a = Math.PI * (1 - t); return out.set(Math.cos(a) * this.r, Math.sin(a) * this.r, 0); }
}

function softShadow(): CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,.62)"); grad.addColorStop(0.55, "rgba(0,0,0,.28)"); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const bounce = (t: number) => {
  if (t < 0.62) return (t / 0.62) ** 2;
  if (t < 0.86) { const u = (t - 0.74) / 0.12; return 1 - 0.09 * (1 - u * u); }
  const u = (t - 0.93) / 0.07; return 1 - 0.02 * (1 - Math.min(1, u * u));
};

/**
 * Draws the pot. Throws when the browser has no hardware WebGL, so the caller can keep the flat picture.
 * It only draws while coins fall or the pointer moves: an idle dashboard costs nothing.
 */
export function mountPot(canvas: HTMLCanvasElement, coins: PotCoin[], { still = false, rainbow = false }: { still?: boolean; rainbow?: boolean } = {}): PotHandle {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  // Some browsers say yes and then draw it on the processor, which freezes the page for seconds.
  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info"), by = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(by)) { renderer.dispose(); renderer.forceContextLoss(); throw new Error("No graphics card"); }
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const pmrem = new PMREMGenerator(renderer), room = new RoomEnvironment(), env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture; scene.environmentIntensity = 0.75;
  scene.add(new AmbientLight("#fff3d6", 0.35));
  const key = new DirectionalLight("#fff0c8", 2.6); key.position.set(3, 6, 4); scene.add(key);
  const rim = new DirectionalLight("#8fffc0", 1.1); rim.position.set(-5, 2, -3); scene.add(rim);

  const trash: { dispose: () => void }[] = [env, pmrem, room, renderer];
  const keep = <T extends { dispose: () => void }>(x: T): T => { trash.push(x); return x; };
  const world = new Group(); scene.add(world);

  // The pot: one turned profile, outside then in.
  const outline: [number, number][] = [[0, -1.02], [0.55, -1.02], [0.95, -0.86], [1.24, -0.5], [1.36, -0.08], [1.31, 0.28], [1.17, 0.48], [1.2, 0.56], [1.34, 0.6], [1.37, 0.68], [1.33, 0.76], [1.2, 0.77], [1.14, 0.7], [1.12, 0.45], [1.2, 0.1]];
  const glaze = keep(new MeshPhysicalMaterial({ color: "#07502b", roughness: 0.38, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.7, side: DoubleSide }));
  world.add(new Mesh(keep(new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), 72)), glaze));
  const dark = keep(new MeshBasicMaterial({ color: "#5a3c06" }));
  const inside = new Mesh(keep(new CircleGeometry(1.14, 48)), dark); inside.rotation.x = -Math.PI / 2; inside.position.y = RIM_Y - 0.16; world.add(inside);
  const foot = keep(new CylinderGeometry(0.17, 0.11, 0.34, 20));
  for (const a of [0.55, 2.6, 4.7]) { const f = new Mesh(foot, glaze); f.position.set(Math.cos(a) * 0.72, -0.98, Math.sin(a) * 0.72); world.add(f); }
  const goldTrim = keep(new MeshStandardMaterial({ color: METAL.gold, metalness: 1, roughness: 0.28 }));
  const ring = keep(new TorusGeometry(0.21, 0.045, 14, 36));
  for (const s of [-1, 1]) { const h = new Mesh(ring, goldTrim); h.position.set(s * 1.44, 0.2, 0.1); h.rotation.y = 0.35 * s; world.add(h); }
  const leaf = new Mesh(keep(shamrock()), goldTrim); leaf.position.set(0, -0.14, 1.33); leaf.rotation.x = 0.1; leaf.scale.setScalar(1.25); world.add(leaf);

  const shade = keep(softShadow()), shadowMat = keep(new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
  const shadow = new Mesh(keep(new PlaneGeometry(5.4, 4)), shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = FLOOR_Y - 0.005; world.add(shadow);

  const arcs: Mesh[] = [];
  if (rainbow) RAINBOW.forEach((c, i) => {
    const m = new Mesh(keep(new TubeGeometry(new Arc(3.25 - i * 0.2), 90, 0.1, 10)), keep(new MeshStandardMaterial({ color: c, roughness: 0.55 })));
    m.position.set(0, FLOOR_Y, -1.5); arcs.push(m); world.add(m);
  });

  const list = coins.slice(0, MAX_COINS), spots = place(list);
  const metal = keep(new MeshStandardMaterial({ metalness: 1, roughness: 0.3 }));
  const mesh = new InstancedMesh(keep(coinGeometry()), metal, Math.max(1, list.length));
  mesh.count = list.length; mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; world.add(mesh);
  const tint = new Color();
  list.forEach((c, i) => mesh.setColorAt(i, tint.set(METAL[c.metal]).multiplyScalar(0.9 + rand(i, 11) * 0.2)));

  const o = new Object3D();
  let hot = -1;
  const pose = (i: number, t: number) => {
    const s = spots[i]!, k = Math.max(0, Math.min(1, (t - s.delay) / 0.75)), e = bounce(k), up = i === hot ? 0.16 : 0;
    o.position.set(s.pos.x, s.pos.y + (1 - e) * 3.6 + up, s.pos.z);
    o.rotation.set(s.tilt[0] + (1 - e) * 5, s.tilt[1], s.tilt[2] + (1 - e) * 3);
    o.scale.setScalar(k > 0 ? (i === hot ? 1.18 : 1) : 0.0001);
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  };
  const END = 2.4;
  let clock = still ? END : 0;
  const layAll = () => { for (let i = 0; i < list.length; i++) pose(i, clock); mesh.instanceMatrix.needsUpdate = true; };
  layAll();

  let raf = 0, last = 0, slow = 0, wantX = 0, wantY = 0, dead = false;
  const frame = (now: number) => {
    raf = 0; if (dead) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
    // A weak computer: skip to the end instead of a slideshow.
    if (dt >= 0.1 && ++slow > 3) { clock = END - 0.001; still = true; wantX = wantY = 0; }
    const falling = clock < END;
    if (falling) { clock = Math.min(END, clock + dt); layAll(); mesh.computeBoundingSphere(); }
    for (const [i, a] of arcs.entries()) a.geometry.setDrawRange(0, Math.floor((a.geometry.index!.count / 3) * Math.min(1, Math.max(0, clock * 0.9 - i * 0.06))) * 3);
    world.rotation.y += (wantX - world.rotation.y) * 0.12; world.rotation.x += (wantY - world.rotation.x) * 0.12;
    renderer.render(scene, camera);
    if (falling || Math.abs(wantX - world.rotation.y) + Math.abs(wantY - world.rotation.x) > 0.002) kick(); else last = 0;
  };
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the wider of the coins and the pot, whatever shape the box is.
    const wide = rainbow ? 6.9 : list.some((c) => c.metal === "copper") ? 6.9 : 3.6, high = rainbow ? 4.7 : 4.3, f = Math.tan((camera.fov * Math.PI) / 360) * 2;
    const dist = Math.max(high / f, wide / f / camera.aspect);
    camera.position.set(0, dist * 0.36 + 0.3, dist * 0.94); camera.lookAt(0, rainbow ? 0.55 : -0.12, 0); camera.updateProjectionMatrix();
    kick();
  };
  resize();

  const ray = new Raycaster(), at = new Vector2();
  const setHot = (i: number) => {
    if (i === hot) return;
    const was = hot; hot = i;
    for (const j of [was, i]) if (j >= 0) pose(j, clock);
    mesh.instanceMatrix.needsUpdate = true; kick();
  };
  return {
    hover(x, y) {
      const b = canvas.getBoundingClientRect(); at.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
      if (!still) { wantX = at.x * 0.28; wantY = -at.y * 0.06; }
      if (clock < END) { kick(); return null; }
      ray.setFromCamera(at, camera);
      // The hovered coin sits higher; test against its resting place too or it flickers at the edge.
      const hit = ray.intersectObject(mesh)[0]; setHot(hit?.instanceId ?? -1); kick();
      return hit?.instanceId === undefined ? null : list[hit.instanceId]!.id;
    },
    leave() { wantX = wantY = 0; setHot(-1); kick(); },
    resize,
    dispose() { dead = true; cancelAnimationFrame(raf); mesh.dispose(); for (const t of trash.reverse()) t.dispose(); renderer.forceContextLoss(); },
  };
}
