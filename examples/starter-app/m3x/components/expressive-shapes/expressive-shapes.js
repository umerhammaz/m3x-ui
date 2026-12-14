import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';
import { M3_SPRINGS, solveSpringDisplacement } from '../../core/spring.js';

const COMPONENT_NAME = 'expressive-shapes';
const SVG_NS = 'http://www.w3.org/2000/svg';
const VB = '0 0 100 100';
const K = 0.55228475;
const MORPH_POINTS = 72;
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:(?:text\/html|application\/xhtml\+xml)\b)/i;

let sharedSpinIo = null;
let spinObservedCount = 0;

function getSharedSpinIo() {
  if (sharedSpinIo) return sharedSpinIo;
  if (typeof IntersectionObserver !== 'function') return null;
  sharedSpinIo = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.removeAttribute('data-m3-offscreen');
        } else {
          entry.target.setAttribute('data-m3-offscreen', 'true');
        }
      }
    },
    { rootMargin: '60px' },
  );
  return sharedSpinIo;
}

function observeSpinElement(element, scope) {
  const io = getSharedSpinIo();
  if (!io) return;
  element.setAttribute('data-m3-offscreen', 'true');
  io.observe(element);
  spinObservedCount += 1;
  scope.add(() => {
    io.unobserve(element);
    element.removeAttribute('data-m3-offscreen');
    spinObservedCount = Math.max(0, spinObservedCount - 1);
    if (spinObservedCount === 0 && sharedSpinIo) {
      sharedSpinIo.disconnect();
      sharedSpinIo = null;
    }
  });
}

const f = (n) => Number(n.toFixed(1));
const { cos, sin, hypot, min, max, PI } = Math;

function ovalPath(cx, cy, rx, ry) {
  const kx = f(rx * K);
  const ky = f(ry * K);
  const [x0, x1, y0, y1] = [f(cx - rx), f(cx + rx), f(cy - ry), f(cy + ry)];
  return `M${cx} ${y0}C${f(cx + kx)} ${y0} ${x1} ${f(cy - ky)} ${x1} ${cy}C${x1} ${f(cy + ky)} ${f(cx + kx)} ${y1} ${cx} ${y1}C${f(cx - kx)} ${y1} ${x0} ${f(cy + ky)} ${x0} ${cy}C${x0} ${f(cy - ky)} ${f(cx - kx)} ${y0} ${cx} ${y0}Z`;
}

function roundedPoly(pts, radii) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const [dx1, dy1, dx2, dy2] = [p0[0] - p1[0], p0[1] - p1[1], p2[0] - p1[0], p2[1] - p1[1]];
    const [l1, l2] = [hypot(dx1, dy1) || 1, hypot(dx2, dy2) || 1];
    const r = min(Array.isArray(radii) ? radii[i] : radii, l1 * 0.48, l2 * 0.48);
    d += `${i ? 'L' : 'M'}${f(p1[0] + (dx1 / l1) * r)} ${f(p1[1] + (dy1 / l1) * r)}Q${f(p1[0])} ${f(p1[1])} ${f(p1[0] + (dx2 / l2) * r)} ${f(p1[1] + (dy2 / l2) * r)}`;
  }
  return `${d}Z`;
}

function catmullClosed(pts, tension = 1) {
  const n = pts.length;
  const k = tension / 6;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    d += `C${f(p1[0] + (p2[0] - p0[0]) * k)} ${f(p1[1] + (p2[1] - p0[1]) * k)} ${f(p2[0] - (p3[0] - p1[0]) * k)} ${f(p2[1] - (p3[1] - p1[1]) * k)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
}

function ringPts(count, rFn, rotDeg = -90, ry = 1) {
  return Array.from({ length: count }, (_, i) => {
    const a = ((rotDeg + (360 * i) / count) * PI) / 180;
    const r = rFn(i);
    return [50 + r * cos(a), 50 + r * ry * sin(a)];
  });
}

const pick = (v, i) => (Array.isArray(v) ? v[(i >> 1) % v.length] : v);
const starPoly = (spikes, rOut, rIn, cornerR = 3, rot = -90) =>
  roundedPoly(ringPts(spikes * 2, (i) => (i % 2 ? pick(rIn, i) : pick(rOut, i)), rot), cornerR);
const scallop = (lobes, rOut, rIn, rot = -90, t = 1, ry = 1) =>
  catmullClosed(ringPts(lobes * 2, (i) => (i % 2 ? pick(rIn, i) : pick(rOut, i)), rot, ry), t);
const clover = (petals, rOut, rIn, rot = -45) =>
  catmullClosed(ringPts(petals * 4, (i) => (i % 4 === 0 ? rOut : i % 4 === 2 ? rIn : rOut * 0.94), rot), 1.05);

function pixelRects(rows, step) {
  const n = rows.length;
  const topY = 50 - (n * step) / 2;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const xR = 50 + (rows[i] * step) / 2;
    pts.push([xR, topY + i * step], [xR, topY + (i + 1) * step]);
  }
  for (let i = n - 1; i >= 0; i--) {
    const xL = 50 - (rows[i] * step) / 2;
    pts.push([xL, topY + (i + 1) * step], [xL, topY + i * step]);
  }
  return pts.reduce((acc, [x, y], i) => `${acc}${i ? 'L' : 'M'}${f(x)} ${f(y)}`, '') + 'Z';
}

const mk = (def, path) => Object.freeze({ ...def, viewBox: VB, path });

const SHAPE_DEFS = [
  ['circle', 'Circle', () => ovalPath(50, 50, 46, 46)],
  ['square', 'Square', () => roundedPoly([[6, 6], [94, 6], [94, 94], [6, 94]], 22)],
  ['slanted', 'Slanted', () => roundedPoly([[19, 10], [94, 10], [81, 90], [6, 90]], 16)],
  ['arch', 'Arch', () => 'M10 50C10 27.9 27.9 10 50 10C72.1 10 90 27.9 90 50L90 78Q90 92 76 92L24 92Q10 92 10 78Z'],
  ['semicircle', 'Semicircle', () => 'M6 64C6 39.7 25.7 20 50 20C74.3 20 94 39.7 94 64Q94 78 80 78L20 78Q6 78 6 64Z'],
  ['oval', 'Oval', () => ovalPath(50, 50, 46, 36)],
  ['pill', 'Pill', () => 'M28 26L72 26C85.3 26 96 36.8 96 50C96 63.3 85.3 74 72 74L28 74C14.8 74 4 63.3 4 50C4 36.8 14.8 26 28 26Z'],
  ['triangle', 'Triangle', () => roundedPoly([[50, 12], [91, 84], [9, 84]], 14)],
  ['arrow', 'Arrow', () => roundedPoly([[50, 8], [92, 76], [50, 62], [8, 76]], [12, 12, 6, 12])],
  ['fan', 'Fan', () => 'M10 22Q10 10 22 10L42 10C68.5 10 90 31.5 90 58L90 78Q90 90 78 90L22 90Q10 90 10 78Z'],
  ['diamond', 'Diamond', () => roundedPoly([[50, 4], [96, 50], [50, 96], [4, 50]], 14)],
  ['clam-shell', 'Clam Shell', () => 'M50 14C78 14 96 32 94 52C92 66 78 72 70 81Q64 88 50 88Q36 88 30 81C22 72 8 66 6 52C4 32 22 14 50 14Z'],
  ['pentagon', 'Pentagon', () => roundedPoly(ringPts(5, () => 45), 14)],
  ['gem', 'Gem', () => roundedPoly([[29, 10], [71, 10], [92, 39], [50, 92], [8, 39]], 14)],
  ['sunny', 'Sunny', () => scallop(8, 47, 36, -90, 0.9)],
  ['very-sunny', 'Very Sunny', () => scallop(13, 47, 37, -90, 0.85)],
  ['cookie-4', 'Cookie 4', () => scallop(4, 48, 33, -45, 1.15)],
  ['cookie-6', 'Cookie 6', () => scallop(6, 47, 37, -90, 1.05)],
  ['cookie-7', 'Cookie 7', () => scallop(7, 47, 37, -90, 1.02)],
  ['cookie-9', 'Cookie 9', () => scallop(9, 47, 38, -90, 1)],
  ['cookie-12', 'Cookie 12', () => scallop(12, 47, 39, -90, 0.95)],
  ['clover-4', 'Clover 4', () => clover(4, 46, 22, -45)],
  ['clover-8', 'Clover 8', () => clover(8, 47, 25, -90)],
  ['burst', 'Burst', () => starPoly(12, 48, 34, 3)],
  ['soft-burst', 'Soft Burst', () => scallop(10, 47, 33, -90, 0.92)],
  ['boom', 'Boom', () => starPoly(14, [49, 41, 47, 39, 48, 42, 49, 40, 48, 42, 46, 40, 49, 43], [26, 22, 28, 24], 3, -98)],
  ['soft-boom', 'Soft Boom', () => scallop(14, [48, 39, 46, 38, 47, 40, 48, 38, 47, 41, 45, 39, 48, 41], [31, 27, 33, 28], -98, 0.95)],
  ['flower', 'Flower', () => clover(8, 47, 34, -90)],
  ['puffy', 'Puffy', () => scallop(10, 47, 41, -90, 1.05, 0.84)],
  ['puffy-diamond', 'Puffy Diamond', () => 'M50 6C65 6 94 35 94 50C94 65 65 94 50 94C35 94 6 65 6 50C6 35 35 6 50 6Z'],
  ['ghostish', 'Ghostish', () => 'M50 6C62 6 76 10 82 17C89 24 91 36 92 47C93 58 91 75 88 82C85 89 78 92 72 92C65 92 57 84 50 84C43 84 35 92 28 92C22 92 15 89 12 82C9 75 7 58 8 47C9 36 11 24 18 17C24 10 38 6 50 6Z'],
  ['pixel-circle', 'Pixel Circle', () => pixelRects([4, 8, 10, 10, 12, 12, 12, 12, 10, 10, 8, 4], 7.5)],
  ['pixel-triangle', 'Pixel Triangle', () => pixelRects([2, 2, 4, 4, 6, 6, 8, 8, 10, 10], 8.2)],
  ['bun', 'Bun', () => 'M29 14L71 14C83 14 91 22 91 32C91 41 85 48 79 50C85 52 91 59 91 68C91 78 83 86 71 86L29 86C17 86 9 78 9 68C9 59 15 52 21 50C15 48 9 41 9 32C9 22 17 14 29 14Z'],
  ['heart', 'Heart', () => 'M50 86C46 86 8 59 8 32C8 17 20 8 33 8C42 8 47 13 50 19C53 13 58 8 67 8C80 8 92 17 92 32C92 59 54 86 50 86Z'],
  ['hexagon', 'Hexagon', () => roundedPoly(ringPts(6, () => 46), 12)],
];

const SHAPE_CACHE = new Map();
const shapesObj = {};
for (const [name, label, buildPath] of SHAPE_DEFS) {
  Object.defineProperty(shapesObj, name, {
    enumerable: true,
    configurable: false,
    get() {
      let cached = SHAPE_CACHE.get(name);
      if (!cached) {
        cached = mk({ name, label }, buildPath());
        SHAPE_CACHE.set(name, cached);
      }
      return cached;
    },
  });
}

/**
 * Dictionary of all 35 official Material 3 Expressive SVG shapes
 * (+ `hexagon` compatibility alias) normalized to `0 0 100 100`.
 * Shape path strings are lazily generated on first lookup.
 */
export const M3_SHAPES = Object.freeze(shapesObj);

export const M3_SHAPE_NAMES = Object.freeze(
  SHAPE_DEFS.map(([name]) => name).filter((name) => name !== 'hexagon'),
);

/* ==========================================================================
 * Smooth Uniform-Arc-Length SVG Contour Sampling & Morph Interpolation
 * ========================================================================== */
const CONTOUR_CACHE = new Map();
const TOKEN_RE = /[MLQCZ]|-?(?:\d+\.?\d*|\.\d+)/g;

function samplePathContour(pathStr) {
  const tokens = pathStr.match(TOKEN_RE) || [];
  const raw = [];
  let i = 0;
  let cmd = 'M';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const num = () => Number.parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (/^[A-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z') {
        if (hypot(sx - cx, sy - cy) > 0.01) raw.push([sx, sy]);
        cx = sx;
        cy = sy;
        continue;
      }
    }
    if (cmd === 'M' || cmd === 'L') {
      cx = num();
      cy = num();
      if (cmd === 'M') { sx = cx; sy = cy; cmd = 'L'; }
      raw.push([cx, cy]);
    } else if (cmd === 'Q') {
      const [qx, qy, x, y] = [num(), num(), num(), num()];
      for (let s = 1; s <= 7; s++) {
        const t = s / 7;
        const m = 1 - t;
        raw.push([m * m * cx + 2 * m * t * qx + t * t * x, m * m * cy + 2 * m * t * qy + t * t * y]);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'C') {
      const [x1, y1, x2, y2, x, y] = [num(), num(), num(), num(), num(), num()];
      for (let s = 1; s <= 9; s++) {
        const t = s / 9;
        const m = 1 - t;
        raw.push([
          m ** 3 * cx + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t ** 3 * x,
          m ** 3 * cy + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t ** 3 * y,
        ]);
      }
      cx = x;
      cy = y;
    } else {
      i++;
    }
  }

  if (raw.length < 3) return new Float32Array(MORPH_POINTS * 2);

  let topIdx = 0;
  let bestScore = Infinity;
  for (let p = 0; p < raw.length; p++) {
    const score = raw[p][1] + Math.abs(raw[p][0] - 50) * 0.25;
    if (score < bestScore) { bestScore = score; topIdx = p; }
  }
  const ordered = raw.slice(topIdx).concat(raw.slice(0, topIdx));
  ordered.push(ordered[0]);

  const cum = [0];
  let totalLen = 0;
  for (let p = 1; p < ordered.length; p++) {
    totalLen += hypot(ordered[p][0] - ordered[p - 1][0], ordered[p][1] - ordered[p - 1][1]);
    cum.push(totalLen);
  }
  totalLen = totalLen || 1;

  const out = new Float32Array(MORPH_POINTS * 2);
  let seg = 0;
  for (let k = 0; k < MORPH_POINTS; k++) {
    const target = (k / MORPH_POINTS) * totalLen;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const u = max(0, min(1, (target - cum[seg]) / (cum[seg + 1] - cum[seg] || 1)));
    out[k * 2] = ordered[seg][0] + (ordered[seg + 1][0] - ordered[seg][0]) * u;
    out[k * 2 + 1] = ordered[seg][1] + (ordered[seg + 1][1] - ordered[seg][1]) * u;
  }
  return out;
}

function getContour(shapeName) {
  const def = M3_SHAPES[shapeName] || M3_SHAPES.circle;
  let cached = CONTOUR_CACHE.get(def.name);
  if (!cached) {
    cached = samplePathContour(def.path);
    CONTOUR_CACHE.set(def.name, cached);
  }
  return cached;
}

function contourToPath(c) {
  let d = `M${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  for (let i = 2; i < c.length; i += 2) d += `L${c[i].toFixed(1)} ${c[i + 1].toFixed(1)}`;
  return `${d}Z`;
}

/**
 * Safely constructs an SVG element for any shape in `M3_SHAPES` using `createElementNS`.
 *
 * @param {string} shapeName
 * @param {{
 *   size?: number | string,
 *   className?: string,
 *   label?: string,
 *   src?: string,
 *   fill?: string,
 *   stroke?: string,
 *   strokeWidth?: number,
 *   doc?: Document,
 * }} [options]
 * @returns {SVGSVGElement}
 */
export function createShapeSvg(shapeName, options = {}) {
  const doc = options.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) {
    throw new Error('[m3x/expressive-shapes] createShapeSvg requires a browser document.');
  }

  const def = M3_SHAPES[shapeName] || M3_SHAPES.circle;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', def.viewBox);
  svg.setAttribute('class', options.className ? `m3-shape__svg ${options.className}` : 'm3-shape__svg');

  if (options.size != null) {
    const dim = typeof options.size === 'number' ? `${options.size}px` : String(options.size);
    svg.setAttribute('width', dim);
    svg.setAttribute('height', dim);
  }

  if (options.label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', String(options.label));
    const title = doc.createElementNS(SVG_NS, 'title');
    title.textContent = String(options.label);
    svg.appendChild(title);
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }

  const trimmedSrc = typeof options.src === 'string' ? options.src.trim() : '';
  const safeSrc =
    trimmedSrc && !UNSAFE_URI_RE.test(trimmedSrc.replace(/[\u0000-\u0020]+/g, ''))
      ? trimmedSrc
      : null;

  if (safeSrc) {
    const clipId = uid('m3-shape-clip');
    const defs = doc.createElementNS(SVG_NS, 'defs');
    const clipPath = doc.createElementNS(SVG_NS, 'clipPath');
    clipPath.setAttribute('id', clipId);
    const clipShape = doc.createElementNS(SVG_NS, 'path');
    clipShape.setAttribute('d', def.path);
    clipPath.appendChild(clipShape);
    defs.appendChild(clipPath);
    svg.appendChild(defs);

    const image = doc.createElementNS(SVG_NS, 'image');
    image.setAttribute('href', safeSrc);
    image.setAttribute('width', '100');
    image.setAttribute('height', '100');
    image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    image.setAttribute('clip-path', `url(#${clipId})`);
    svg.appendChild(image);
  } else {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'm3-shape__path');
    path.setAttribute('d', def.path);
    if (options.fill) path.style.fill = String(options.fill);
    if (options.stroke) path.style.stroke = String(options.stroke);
    if (options.strokeWidth != null) path.style.strokeWidth = String(options.strokeWidth);
    svg.appendChild(path);
  }

  return svg;
}

/**
 * Hydrates `.m3-shape` / `[data-m3-shape]` containers with SVG rendering, smooth
 * arc-length contour morphing on hover/focus/click (`data-m3-shape-hover`),
 * and aspect-safe `objectBoundingBox` masking for nested `<img>` elements.
 *
 * @param {HTMLElement} element
 * @param {{ shape?: string }} [options]
 */
export function createExpressiveShapes(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const doc = element.ownerDocument || document;
  const scope = createScope();
  let baseShape = options.shape || element.dataset.m3Shape || 'circle';
  let currentShape = (M3_SHAPES[baseShape] || M3_SHAPES.circle).name;
  let renderedSvg = null;
  let clipSvg = null;
  let clippedImg = null;
  let imgClipPathNode = null;
  let activeContour = null;
  let morphRaf = 0;
  let toggled = false;

  function cancelMorph() {
    if (morphRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(morphRaf);
      morphRaf = 0;
    }
  }

  function syncImgClipTransform() {
    if (!imgClipPathNode || !clippedImg) return;
    const { width: w, height: h } = clippedImg.getBoundingClientRect();
    if (w > 0 && h > 0 && Math.abs(w - h) > 1) {
      imgClipPathNode.setAttribute(
        'transform',
        w > h
          ? `translate(${((1 - h / w) / 2).toFixed(4)},0) scale(${((0.01 * h) / w).toFixed(6)},0.01)`
          : `translate(0,${((1 - w / h) / 2).toFixed(4)}) scale(0.01,${((0.01 * w) / h).toFixed(6)})`,
      );
    } else {
      imgClipPathNode.setAttribute('transform', 'scale(0.01)');
    }
  }

  function morphToPath(pathNode, fromShapeName, targetDef) {
    cancelMorph();
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      activeContour = null;
      pathNode.setAttribute('d', targetDef.path);
      return;
    }

    const fromContour = activeContour ? Float32Array.from(activeContour) : getContour(fromShapeName);
    const toContour = getContour(targetDef.name);
    const work = new Float32Array(fromContour.length);
    const isStandard = element.closest?.('[data-m3-motion]')?.getAttribute('data-m3-motion') === 'standard';
    const springCfg = isStandard ? M3_SPRINGS.standardFastSpatial : M3_SPRINGS.expressiveFastSpatial;
    const maxSec = isStandard ? 0.25 : 0.48;
    const minSettleSec = isStandard ? 0.14 : 0.3;
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const step = (nowTs) => {
      const elapsedSec = max(0, ((typeof nowTs === 'number' ? nowTs : Date.now()) - startTs) / 1000);
      const k = solveSpringDisplacement(elapsedSec, springCfg);
      if (elapsedSec >= maxSec || (elapsedSec >= minSettleSec && Math.abs(k - 1) < 0.003)) {
        morphRaf = 0;
        activeContour = null;
        pathNode.setAttribute('d', targetDef.path);
        return;
      }
      for (let i = 0; i < work.length; i++) work[i] = fromContour[i] + (toContour[i] - fromContour[i]) * k;
      activeContour = work;
      pathNode.setAttribute('d', contourToPath(work));
      morphRaf = requestAnimationFrame(step);
    };

    morphRaf = requestAnimationFrame(step);
  }

  function renderShape(shapeName, { animateSwap = false } = {}) {
    const def = M3_SHAPES[shapeName] || M3_SHAPES.circle;
    const prevShape = currentShape;
    const changed = def.name !== prevShape;
    currentShape = def.name;
    if (element.dataset.m3Shape !== def.name) element.dataset.m3Shape = def.name;

    const childImg = element.querySelector(':scope > img');
    if (childImg) {
      renderedSvg?.remove();
      renderedSvg = null;
      if (!clipSvg) {
        clipSvg = doc.createElementNS(SVG_NS, 'svg');
        clipSvg.setAttribute('class', 'm3-shape__clip-defs');
        clipSvg.setAttribute('width', '0');
        clipSvg.setAttribute('height', '0');
        clipSvg.setAttribute('aria-hidden', 'true');
        const defs = doc.createElementNS(SVG_NS, 'defs');
        const clipPath = doc.createElementNS(SVG_NS, 'clipPath');
        const clipId = uid('m3-shape-img-clip');
        clipPath.setAttribute('id', clipId);
        clipPath.setAttribute('clipPathUnits', 'objectBoundingBox');
        imgClipPathNode = doc.createElementNS(SVG_NS, 'path');
        imgClipPathNode.setAttribute('d', def.path);
        clipPath.appendChild(imgClipPathNode);
        defs.appendChild(clipPath);
        clipSvg.appendChild(defs);
        element.appendChild(clipSvg);
        clippedImg = childImg;
        clippedImg.style.clipPath = `url(#${clipId})`;
        syncImgClipTransform();
        if (typeof ResizeObserver === 'function') {
          const ro = new ResizeObserver(syncImgClipTransform);
          ro.observe(clippedImg);
          scope.add(() => ro.disconnect());
        }
      } else if (imgClipPathNode) {
        if (animateSwap && changed) morphToPath(imgClipPathNode, prevShape, def);
        else { cancelMorph(); activeContour = null; imgClipPathNode.setAttribute('d', def.path); }
      }
      return;
    }

    const existingPath = renderedSvg
      ? element.dataset.m3Src
        ? renderedSvg.querySelector('clipPath path')
        : renderedSvg.querySelector('.m3-shape__path')
      : null;

    if (renderedSvg && existingPath) {
      if (animateSwap && changed) morphToPath(existingPath, prevShape, def);
      else { cancelMorph(); activeContour = null; existingPath.setAttribute('d', def.path); }
      return;
    }

    renderedSvg?.remove();
    const hostHasLabel = element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby');
    renderedSvg = createShapeSvg(def.name, {
      doc,
      label: hostHasLabel ? '' : element.dataset.m3Label || '',
      src: element.dataset.m3Src || '',
    });
    element.appendChild(renderedSvg);
  }

  renderShape(currentShape);
  baseShape = currentShape;

  if (element.classList.contains('m3-shape--spin')) {
    observeSpinElement(element, scope);
  }

  const hoverShape = element.dataset.m3ShapeHover;
  if (hoverShape && Object.hasOwn(M3_SHAPES, hoverShape)) {
    const enterHover = () => renderShape(hoverShape, { animateSwap: true });
    scope.on(element, 'pointerenter', enterHover);
    scope.on(element, 'pointerleave', () => {
      if (element.matches?.(':focus-within') || (doc?.activeElement && element.contains(doc.activeElement))) return;
      renderShape(toggled ? hoverShape : baseShape, { animateSwap: true });
    });
    scope.on(element, 'focusin', enterHover);
    scope.on(element, 'focusout', (event) => {
      if (element.matches?.(':hover') || (event.relatedTarget && element.contains(event.relatedTarget))) return;
      renderShape(toggled ? hoverShape : baseShape, { animateSwap: true });
    });

    if (element.tagName === 'BUTTON') {
      scope.on(element, 'click', () => {
        toggled = !toggled;
        element.setAttribute('aria-pressed', String(toggled));
        renderShape(toggled ? hoverShape : baseShape, { animateSwap: true });
      });
    }
  }

  scope.add(() => {
    cancelMorph();
    activeContour = null;
    renderedSvg?.remove();
    clipSvg?.remove();
    if (clippedImg) clippedImg.style.removeProperty('clip-path');
    renderedSvg = null;
    clipSvg = null;
    clippedImg = null;
    imgClipPathNode = null;
  });

  const instance = {
    element,
    getShape: () => currentShape,
    setShape: (nextShape) => {
      toggled = false;
      if (element.tagName === 'BUTTON' || element.hasAttribute('aria-pressed')) {
        element.setAttribute('aria-pressed', 'false');
      }
      renderShape(nextShape, { animateSwap: true });
      baseShape = currentShape;
    },
    destroy() {
      scope.cleanup();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Auto-renders all `[data-m3-shape]` and `.m3-shape` containers within `root`.
 * @param {ParentNode} [root=document]
 */
export function initExpressiveShapes(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const selector = '[data-m3-shape], .m3-shape';
  const targets = [];
  if (root.nodeType === 1 && root.matches?.(selector)) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll(selector));
  return targets.map((node) => createExpressiveShapes(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initExpressiveShapes, '[data-m3-shape], .m3-shape');
