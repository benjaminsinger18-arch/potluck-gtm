import {
  ACESFilmicToneMapping, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage,
  ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, RepeatWrapping, RingGeometry, Scene, ShaderMaterial, ShadowMaterial, Shape, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import type { Grade, Metal } from "@/lib/coins";
import { pictureOf } from "@/lib/pictures";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Group A is gold, B silver, everything else copper. */
export type { Metal } from "@/lib/coins";
export interface PotCoin { id: string; metal: Metal; /** 1 is worth the most: brighter and bigger. */ grade?: Grade; /** Coins with a name carry their company's logo, or a drawing of what it does. */ name?: string; type?: string }
export interface PotHandle { hover: (clientX: number, clientY: number) => string | null; leave: () => void; /** Puts a logo on a coin. */ strike: (id: string, icon: string | null) => void; resize: () => void; dispose: () => void }

const METAL: Record<Metal, string> = { gold: "#e2a63c", silver: "#b9c0c2", copper: "#a8623f" };
const SHADE: Record<Metal, Record<Grade, string>> = { gold: { 1: "#f0a41c", 2: "#dcae58", 3: "#c4ab7c" }, silver: { 1: "#d9e0e3", 2: "#a9b1b4", 3: "#838b8e" }, copper: { 1: "#c4683a", 2: "#9a5835", 3: "#70493a" } }, GRADE_SIZE: Record<Grade, number> = { 1: 1.14, 2: 1, 3: 0.88 };
const CELL_FACE = 0.74; // how much of a coin's width the picture takes
const RAINBOW = ["#e5484d", "#f5933a", "#f5c542", "#2fa86a", "#3b82d6", "#7c5cd6"];
const COIN_R = 0.24, COIN_H = 0.046, RIM_Y = 0.62, RIM_R = 1.05, FLOOR_Y = -1.12;
/** More coins than this and they only hide each other. */
export const MAX_COINS = 420;

/** Repeatable "random", so the same list always lands the same way. */
const rand = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Few coins are drawn bigger, so what's on them can be read. */
const coinScale = (coins: PotCoin[]) => (coins.some((c) => c.name) ? Math.max(1, Math.min(1.55, 1.7 - coins.filter((c) => c.metal !== "copper").length / 110)) : 1);

interface Spot { pos: Vector3; tilt: [number, number, number]; delay: number }

/** In the pot: a heap, best coins on top. On the floor: a loose ring around it. */
/** Up close, the best coins stand in rows and face you: three on top, then four, five, five. */
const ROWS = [{ n: 3, y: 1.06, z: -0.42 }, { n: 4, y: 0.73, z: -0.1 }, { n: 5, y: 0.4, z: 0.22 }, { n: 5, y: 0.09, z: 0.54 }];
function standing(n: number, inside: number, i: number): Spot | null {
  // A short list fills the front rows, so it never floats over an empty pot.
  const total = ROWS.reduce((x, r) => x + r.n, 0); let k = n + Math.max(0, total - inside);
  let first = 0; while (first < ROWS.length - 1 && total - inside >= ROWS.slice(0, first + 1).reduce((x, r) => x + r.n, 0)) first++;
  for (const [j, r] of ROWS.entries()) {
    if (k < r.n) {
      const gone = j === first ? Math.max(0, total - inside) - ROWS.slice(0, first).reduce((x, q) => x + q.n, 0) : 0, have = r.n - Math.max(0, gone), at = k - Math.max(0, gone);
      const x = (at - (have - 1) / 2) * 0.415;
      return { pos: new Vector3(x, RIM_Y + r.y, r.z - Math.abs(x) * 0.16 + (at % 2) * 0.05), tilt: [1.1 + (rand(i, 2) - 0.5) * 0.12, (rand(i, 3) - 0.5) * 0.2, -x * 0.14], delay: 0 };
    }
    k -= r.n;
  }
  return null;
}

/** Up close, copper coins lie in short straight rows on both sides, best ones nearest the pot. None in front, so none are cut off. */
const SIDE_ROWS = [0.72, 0.14, -0.44], sideCols = (n: number) => Math.ceil(Math.ceil(n / 2) / SIDE_ROWS.length), sideX = (col: number) => 1.82 + col * 0.56;

function place(coins: PotCoin[], close = false): Spot[] {
  // A coin with a company on it keeps its picture upright, give or take.
  const turn = (i: number, k: number) => (coins[i]!.name ? (rand(i, k) - 0.5) * 0.9 : rand(i, k) * 6.3);
  const inside = coins.filter((c) => c.metal !== "copper").length, outside = coins.length - inside;
  const size = coinScale(coins), spread = Math.min(1, Math.sqrt((inside * size * size) / 34)), tall = Math.min(0.78, 0.1 + inside * size * 0.0085), face = coins.some((c) => c.name) ? 0.34 : 0;
  let a = 0, b = 0;
  return coins.map((c, i) => {
    if (c.metal !== "copper") {
      const stand = close ? standing(a, inside, i) : null; if (stand) { a++; return stand; }
      const n = a++, r = (RIM_R - COIN_R * 0.55) * spread * Math.sqrt((n + 0.4) / Math.max(1, inside)), t = n * GOLDEN;
      const slope = r / RIM_R;
      const y = RIM_Y - (close ? 0.2 : 0.06) + tall * (1 - slope * slope) * (close ? 0.15 : 1) + rand(i, 1) * 0.05 + (face && !close ? (1 - n / inside) * Math.min(0.34, inside * 0.03) : 0);
      // Lean outward with the slope of the heap, plus some mess.
      const lean = 0.2 + slope * 0.62 + (rand(i, 2) - 0.5) * 0.42;
      return { pos: new Vector3(Math.cos(t) * r, y, Math.sin(t) * r), tilt: [Math.sin(t) * lean * (face ? 0.7 : 1) + face, turn(i, 3), -Math.cos(t) * lean], delay: 0.35 + (1 - n / Math.max(1, inside)) * 0.9 + rand(i, 4) * 0.12 };
    }
    if (close) {
      const n = b++, at = Math.floor(n / 2);
      return { pos: new Vector3((n % 2 ? 1 : -1) * sideX(Math.floor(at / SIDE_ROWS.length)), FLOOR_Y + 0.1, SIDE_ROWS[at % SIDE_ROWS.length]!), tilt: [0.35, 0, 0], delay: 0 };
    }
    const n = b++, t = n * GOLDEN + 0.6, k = Math.sqrt((n + 0.5) / Math.max(1, outside));
    const r = 1.25 + k * Math.min(1.45, 0.5 + outside * 0.018), layer = rand(i, 5) > 0.8 ? 1 : 0;
    return { pos: new Vector3(Math.cos(t) * r * 1.16, FLOOR_Y + COIN_H / 2 + layer * COIN_H, Math.sin(t) * r * 0.8), tilt: [layer * (rand(i, 6) - 0.5) * 0.35, turn(i, 7), layer * (rand(i, 8) - 0.5) * 0.35], delay: rand(i, 9) * 0.7 };
  });
}

/** A coin with a raised edge. The faces are mapped flat, so the stamp sits on them; the edge reads the grooves at the rim of the picture. */
function coinGeometry(): BufferGeometry {
  const r = COIN_R, h = COIN_H / 2;
  const p: [number, number][] = [[0, -h * 0.6], [r * 0.86, -h * 0.6], [r * 0.89, -h], [r * 0.97, -h], [r, -h * 0.7], [r, h * 0.7], [r * 0.97, h], [r * 0.89, h], [r * 0.86, h * 0.6], [0, h * 0.6]];
  const g = new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), 40), at = g.getAttribute("position"), uv: number[] = [];
  for (let i = 0; i < at.count; i++) uv.push(0.5 + at.getX(i) / (2 * r), 0.5 + at.getZ(i) / (2 * r));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}

/** The stamp on a coin: a ring of beads and a shamrock, as light and dark heights. */
function stamp(plain = false): CanvasTexture {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d")!; g.fillStyle = "#777"; g.fillRect(0, 0, n, n); g.translate(n / 2, n / 2);
  g.fillStyle = "#ddd";
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 99, Math.sin(a) * 99, 3.6, 0, 7); g.fill(); }
  if (plain) return new CanvasTexture(c);
  g.filter = "blur(1.5px)"; g.fillStyle = "#fff";
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 3; for (const s of [-1, 1]) { g.beginPath(); g.arc(Math.cos(a) * 36 - Math.sin(a) * 15 * s, Math.sin(a) * 36 + Math.cos(a) * 15 * s, 21, 0, 7); g.fill(); } g.beginPath(); g.arc(Math.cos(a) * 18, Math.sin(a) * 18, 15, 0, 7); g.fill(); }
  g.strokeStyle = "#fff"; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(4, 40, 20, 66); g.stroke();
  return new CanvasTexture(c);
}

/**
 * A picture for every coin, all on one sheet: the company's logo on white enamel, or a drawing cut into the metal.
 * Each coin reads its own square of the sheet. Where the picture is see-through the metal shows.
 */
function faces(list: PotCoin[], disc: BufferGeometry, metal: MeshStandardMaterial) {
  const side = Math.ceil(Math.sqrt(list.length)), px = Math.min(128, Math.floor(2048 / side)), c = document.createElement("canvas"); c.width = c.height = side * px;
  const g = c.getContext("2d")!, at = new Map(list.map((x, i) => [x.id, i])), has = new Map<string, string>(), map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const square = (i: number) => [(i % side) * px, Math.floor(i / side) * px] as const;
  const draw = (i: number) => {
    const [x, y] = square(i); g.clearRect(x, y, px, px);
    const k = (px * 0.78) / 24;
    g.save(); g.translate(x + (px - 24 * k) / 2, y + (px - 24 * k) / 2); g.scale(k, k);
    g.strokeStyle = "rgb(30 16 4 / .85)"; g.lineWidth = 2.1; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(pictureOf(list[i]!.name ?? "", list[i]!.type)));
    g.restore();
  };
  list.forEach((_, i) => draw(i));
  const cells = new Float32Array(list.length * 2); list.forEach((_, i) => { cells[i * 2] = i % side; cells[i * 2 + 1] = Math.floor(i / side); });
  disc.setAttribute("cell", new InstancedBufferAttribute(cells, 2));
  metal.onBeforeCompile = (s) => {
    s.uniforms.sheet = { value: map }; s.uniforms.side = { value: side };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 cell; varying vec2 vCell; varying vec3 vCoin;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCell = cell; vCoin = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D sheet; uniform float side; varying vec2 vCell; varying vec3 vCoin;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 f = vec2(vCoin.x * sign(vCoin.y), vCoin.z) / ${(COIN_R * 2 * CELL_FACE).toFixed(4)} + 0.5;
        vec2 inCell = clamp(f, 0.01, 0.99); vec4 art = texture2D(sheet, vec2((vCell.x + inCell.x) / side, 1.0 - (vCell.y + inCell.y) / side));
        art.a *= step(0.0, f.x) * step(f.x, 1.0) * step(0.0, f.y) * step(f.y, 1.0);`)
      // After the coin's own metal color, or the logo would come out gold.
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, art.rgb * 0.62, art.a);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - art.a; ")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, art.a);");
  };
  return {
    map,
    strike(id: string, icon: string | null, then: () => void) {
      const i = at.get(id); if (i === undefined || !icon || has.get(id) === icon) return;
      has.set(id, icon);
      const img = new Image(); img.src = icon;
      img.decode().then(() => {
        const [x, y] = square(i), r = px / 2, w = px * 0.62; g.clearRect(x, y, px, px);
        g.fillStyle = "#fff"; g.beginPath(); g.arc(x + r, y + r, r - 1, 0, 7); g.fill();
        g.save(); g.beginPath(); g.arc(x + r, y + r, r * 0.92, 0, 7); g.clip(); g.drawImage(img, x + r - w / 2, y + r - w / 2, w, w); g.restore();
        map.needsUpdate = true; then();
      }).catch(() => { /* keeps its drawing */ });
    },
  };
}

/** Fine grain for cast iron. */
function grain(): CanvasTexture {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d")!, d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 110 + rand(i, 21) * 60; d.data.set([v, v, v, 255], i * 4); }
  g.putImageData(d, 0, 0); g.filter = "blur(1.2px)"; g.drawImage(c, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(6, 3);
  return t;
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
  return new ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 16 });
}

/** The rainbow as light, not as a thing: colors melt into each other, the edges are soft and both ends fade out. `grow` draws it from left to right. */
const bow = (inner: number, outer: number) => new ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { grow: { value: 0 }, inner: { value: inner }, outer: { value: outer }, c: { value: RAINBOW.map((x) => new Color(x)) } },
  vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform float grow, inner, outer; uniform vec3 c[6]; varying vec2 p;
    void main() {
      float r = clamp((outer - length(p)) / (outer - inner), 0.0, 1.0), k = clamp((r - 0.1) / 0.8, 0.0, 1.0) * 5.0;
      vec3 col = c[0];
      for (int i = 0; i < 5; i++) col = mix(col, c[i + 1], smoothstep(0.0, 1.0, k - float(i)));
      float t = 1.0 - atan(p.y, p.x) / 3.14159265;
      float a = smoothstep(0.0, 0.16, r) * smoothstep(1.0, 0.8, r) * smoothstep(0.0, 0.42, p.y / outer) * smoothstep(t - 0.12, t + 0.02, grow * 1.14 - 0.02);
      gl_FragColor = vec4(col, a * 0.72);
      #include <colorspace_fragment>
    }`,
});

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
 * It only draws while coins fall or a coin is picked out: an idle dashboard costs nothing.
 * The pot itself never follows the pointer. Only in the opened pot (`close`) does the coin under it lift.
 */
export function mountPot(canvas: HTMLCanvasElement, coins: PotCoin[], { still = false, rainbow = false, close = false }: { still?: boolean; rainbow?: boolean; close?: boolean } = {}): PotHandle {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  // Some browsers say yes and then draw it on the processor, which freezes the page for seconds.
  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info"), by = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(by)) { renderer.dispose(); renderer.forceContextLoss(); throw new Error("No graphics card"); }
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(22, 1, 0.1, 60);
  const pmrem = new PMREMGenerator(renderer), room = new RoomEnvironment(), env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture; scene.environmentIntensity = 0.6;
  const key = new DirectionalLight("#ffe9c4", 3.4); key.position.set(3.2, 6.5, 4.2); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 }); scene.add(key);
  const rim = new DirectionalLight("#bfe6d2", 1.6); rim.position.set(-5, 3, -4); scene.add(rim);

  const trash: { dispose: () => void }[] = [env, pmrem, room, renderer];
  const keep = <T extends { dispose: () => void }>(x: T): T => { trash.push(x); return x; };
  const world = new Group(); scene.add(world);

  // The pot: one turned profile, outside then in, smoothed. Cast iron, with a thin brass lip.
  const outline: [number, number][] = [[0.001, -1.0], [0.5, -0.99], [0.93, -0.82], [1.22, -0.45], [1.32, -0.04], [1.27, 0.3], [1.14, 0.52], [1.13, 0.62], [1.24, 0.7], [1.26, 0.74], [1.22, 0.76], [1.13, 0.73], [1.09, 0.62], [1.1, 0.45], [1.2, 0.1]];
  const smooth = new CatmullRomCurve3(outline.map(([x, y]) => new Vector3(x, y, 0)), false, "centripetal").getPoints(110);
  const rough = keep(grain()), iron = keep(new MeshStandardMaterial({ color: "#17271f", metalness: 0.55, roughness: 0.52, bumpMap: rough, bumpScale: 0.5, side: DoubleSide }));
  const solid = (g: BufferGeometry, m: MeshStandardMaterial, casts = true) => { const x = new Mesh(keep(g), m); x.castShadow = casts; x.receiveShadow = true; world.add(x); return x; };
  solid(new LatheGeometry(smooth.map((v) => new Vector2(Math.max(0, v.x), v.y)), 96), iron);
  const dark = keep(new MeshBasicMaterial({ color: "#1c1206" }));
  const inside = new Mesh(keep(new CircleGeometry(1.1, 48)), dark); inside.rotation.x = -Math.PI / 2; inside.position.y = RIM_Y - 0.16; world.add(inside);
  for (const a of [0.55, 2.6, 4.7]) solid(new CylinderGeometry(0.13, 0.07, 0.34, 24), iron).position.set(Math.cos(a) * 0.74, -0.95, Math.sin(a) * 0.74);
  const brass = keep(new MeshStandardMaterial({ color: "#dba84a", metalness: 0.85, roughness: 0.38 }));
  const lip = solid(new TorusGeometry(1.235, 0.026, 12, 120), brass); lip.rotation.x = Math.PI / 2; lip.position.y = 0.735;
  for (const s of [-1, 1]) {
    const h = solid(new TorusGeometry(0.19, 0.022, 12, 48), brass); h.position.set(s * 1.33, 0.16, 0.12); h.rotation.y = 0.5 * s;
    solid(new CylinderGeometry(0.05, 0.06, 0.09, 20), brass).position.set(s * 1.27, 0.34, 0.12);
  }
  const leaf = solid(shamrock(), brass); leaf.position.set(0, -0.1, 1.312); leaf.rotation.x = 0.06; leaf.scale.setScalar(0.72);

  const shade = keep(softShadow()), shadowMat = keep(new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
  const shadow = new Mesh(keep(new PlaneGeometry(4.6, 3.2)), shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = FLOOR_Y - 0.006; world.add(shadow);
  const floor = new Mesh(keep(new PlaneGeometry(9, 7)), keep(new ShadowMaterial({ opacity: 0.1, depthWrite: false }))); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y - 0.004; floor.receiveShadow = true; world.add(floor);

  const light = rainbow ? keep(bow(2.0, 3.3)) : null;
  if (light) { const m = new Mesh(keep(new RingGeometry(2.0, 3.3, 128, 1, 0, Math.PI)), light); m.position.set(0, FLOOR_Y, -1.5); world.add(m); }

  const list = coins.slice(0, MAX_COINS), named = list.some((c) => c.name), spots = place(list, close);
  const metal = keep(new MeshStandardMaterial({ metalness: 1, roughness: 0.27, bumpMap: keep(stamp(named)), bumpScale: 2.2 }));
  const disc = keep(coinGeometry()), art = named ? faces(list, disc, metal) : null; if (art) keep(art.map);
  const mesh = new InstancedMesh(disc, metal, Math.max(1, list.length));
  mesh.count = list.length; mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; world.add(mesh);
  const tint = new Color();
  list.forEach((c, i) => mesh.setColorAt(i, tint.set(c.grade ? SHADE[c.metal][c.grade] : METAL[c.metal]).multiplyScalar(c.grade ? 0.95 + rand(i, 11) * 0.08 : 0.86 + rand(i, 11) * 0.2)));

  const o = new Object3D(), scale = close ? 0.96 : coinScale(list);
  let hot = -1;
  const pose = (i: number, t: number) => {
    const s = spots[i]!, k = Math.max(0, Math.min(1, (t - s.delay) / 0.75)), e = bounce(k), up = i === hot ? 0.16 : 0;
    o.position.set(s.pos.x, s.pos.y + (1 - e) * 3.6 + up, s.pos.z);
    o.rotation.set(s.tilt[0] + (1 - e) * 5, s.tilt[1], s.tilt[2] + (1 - e) * 3);
    o.scale.setScalar(k > 0 ? (i === hot ? 1.18 : 1) * scale * GRADE_SIZE[list[i]!.grade ?? 2] : 0.0001);
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  };
  const END = 2.4;
  let clock = still ? END : 0;
  const layAll = () => { for (let i = 0; i < list.length; i++) pose(i, clock); mesh.instanceMatrix.needsUpdate = true; };
  layAll();

  let raf = 0, last = 0, slow = 0, dead = false;
  const frame = (now: number) => {
    raf = 0; if (dead) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
    // A weak computer: skip to the end instead of a slideshow.
    if (dt >= 0.1 && ++slow > 3) { clock = END - 0.001; }
    const falling = clock < END;
    if (falling) { clock = Math.min(END, clock + dt); layAll(); mesh.computeBoundingSphere(); }
    if (light) light.uniforms.grow!.value = Math.min(1, clock * 0.6);
    renderer.render(scene, camera);
    if (falling) kick(); else last = 0;
  };
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the wider of the coins and the pot, whatever shape the box is.
    const beside = list.filter((c) => c.metal === "copper").length, wide = close ? Math.max(beside ? 0 : 3.6, beside ? 2 * (sideX(sideCols(beside) - 1) + 0.4) : 0) : rainbow ? 6.9 : list.some((c) => c.metal === "copper") ? 6.9 : 3.6, high = close ? 3.75 : rainbow ? 4.7 : 4.3, f = Math.tan((camera.fov * Math.PI) / 360) * 2;
    const dist = Math.max(high / f, wide / f / camera.aspect);
    camera.position.set(0, dist * 0.36 + 0.3, dist * 0.94); camera.lookAt(0, close ? 0.22 : rainbow ? 0.55 : -0.12, 0); camera.updateProjectionMatrix();
    kick();
  };
  resize();

  const ray = new Raycaster(), at = new Vector2();
  const setHot = (i: number) => {
    if (!close || i === hot) return;
    const was = hot; hot = i;
    for (const j of [was, i]) if (j >= 0) pose(j, clock);
    mesh.instanceMatrix.needsUpdate = true; kick();
  };
  return {
    hover(x, y) {
      const b = canvas.getBoundingClientRect(); at.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
      if (clock < END) return null;
      ray.setFromCamera(at, camera);
      // The hovered coin sits higher; test against its resting place too or it flickers at the edge.
      const hit = ray.intersectObject(mesh)[0]; setHot(hit?.instanceId ?? -1);
      return hit?.instanceId === undefined ? null : list[hit.instanceId]!.id;
    },
    leave() { setHot(-1); },
    strike(id, icon) { art?.strike(id, icon, kick); },
    resize,
    dispose() { dead = true; cancelAnimationFrame(raf); mesh.dispose(); for (const t of trash.reverse()) t.dispose(); renderer.forceContextLoss(); },
  };
}
