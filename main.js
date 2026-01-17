// Simple seedable PRNG (mulberry32)
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str) {
  if (!str) return Math.floor(Math.random() * 1e9);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Lissitzky-accurate palettes
// Structure: [black, cream/white, gray1, gray2, gray3, accent (rare)]
const palettes = [
  ['#0a0a0a', '#f4f0e5', '#8c8578', '#5c5850', '#b8b0a0', '#9e2a1f'],
  ['#111111', '#f8f5ed', '#6b6860', '#3d3a35', '#a8a498', '#b33d2a'],
  ['#0c0c0c', '#efe9dc', '#7a7568', '#4a4540', '#c4baa8', '#8b3022'],
  ['#0e0e0e', '#faf7f0', '#58554e', '#888078', '#d0c8b8', '#a83428'],
];

const artboard = document.getElementById('artboard');
const seedInput = document.getElementById('seedInput');
const swatches = document.getElementById('swatches');
const shapeCountInput = document.getElementById('shapeCount');
const scaleInput = document.getElementById('scaleRange');
const depthInput = document.getElementById('depthRange');
const paletteSelect = document.getElementById('paletteSelect');
const customPaletteInput = document.getElementById('customPalette');
const coloredEdgesInput = document.getElementById('coloredEdges');

function randomChoice(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function createSVG(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined) el.setAttribute(k, v);
  }
  return el;
}

function shadeColor(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + factor));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + factor));
  const b = Math.max(0, Math.min(255, (num & 0xff) + factor));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// 3D extruded rectangle with optional colored edges
function extrudeRect({ x, y, w, h, depth, angleDeg, fill, edgeColor1, edgeColor2, shadowId }) {
  const ang = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(ang) * depth;
  const dy = Math.sin(ang) * depth;
  const dark = edgeColor1 || shadeColor(fill, -32);
  const side = edgeColor2 || shadeColor(fill, -58);

  const group = createSVG('g', { filter: shadowId ? `url(#${shadowId})` : undefined });

  // top face
  group.appendChild(createSVG('rect', { x, y, width: w, height: h, fill }));

  // right face
  group.appendChild(
    createSVG('polygon', {
      points: [x + w, y, x + w + dx, y + dy, x + w + dx, y + h + dy, x + w, y + h].join(' '),
      fill: dark,
    })
  );

  // bottom face (extrusion front)
  group.appendChild(
    createSVG('polygon', {
      points: [x, y + h, x + dx, y + h + dy, x + w + dx, y + h + dy, x + w, y + h].join(' '),
      fill: side,
    })
  );

  return group;
}

// Wedge / trapezoid
function drawWedge({ x, y, baseW, topW, h, rotation, fill, shadowId }) {
  const halfBase = baseW / 2;
  const halfTop = topW / 2;
  const pts = [x - halfTop, y, x + halfTop, y, x + halfBase, y + h, x - halfBase, y + h].join(' ');
  return createSVG('polygon', {
    points: pts,
    fill,
    transform: `rotate(${rotation}, ${x}, ${y + h / 2})`,
    filter: shadowId ? `url(#${shadowId})` : undefined,
  });
}

// Arc / semi-circle
function drawArc({ cx, cy, r, startAngle, endAngle, fill, shadowId }) {
  const s = (startAngle * Math.PI) / 180;
  const e = (endAngle * Math.PI) / 180;
  const x1 = cx + r * Math.cos(s);
  const y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e);
  const y2 = cy + r * Math.sin(e);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  return createSVG('path', { d, fill, filter: shadowId ? `url(#${shadowId})` : undefined });
}

// L-beam
function drawLBeam({ x, y, legW, legH, armW, armH, fill, rotation, depth, depthAngle, edgeColor1, edgeColor2, shadowId }) {
  const group = createSVG('g', { transform: `rotate(${rotation}, ${x}, ${y})` });
  if (depth > 1) {
    group.appendChild(extrudeRect({ x, y, w: legW, h: legH, depth, angleDeg: depthAngle, fill, edgeColor1, edgeColor2, shadowId }));
    group.appendChild(extrudeRect({ x: x + legW, y, w: armW, h: armH, depth, angleDeg: depthAngle, fill, edgeColor1, edgeColor2, shadowId }));
  } else {
    group.appendChild(createSVG('rect', { x, y, width: legW, height: legH, fill, filter: shadowId ? `url(#${shadowId})` : undefined }));
    group.appendChild(createSVG('rect', { x: x + legW, y, width: armW, height: armH, fill, filter: shadowId ? `url(#${shadowId})` : undefined }));
  }
  return group;
}

// Thin bar / line
function drawBar({ x1, y1, x2, y2, thickness, fill }) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  return createSVG('rect', {
    x: x1,
    y: y1 - thickness / 2,
    width: len,
    height: thickness,
    fill,
    transform: `rotate(${(angle * 180) / Math.PI}, ${x1}, ${y1})`,
  });
}

// Rhombus outline
function drawRhombusOutline({ cx, cy, w, h, strokeWidth, stroke, rotation }) {
  const pts = [cx, cy - h / 2, cx + w / 2, cy, cx, cy + h / 2, cx - w / 2, cy].join(' ');
  return createSVG('polygon', {
    points: pts,
    fill: 'none',
    stroke,
    'stroke-width': strokeWidth,
    transform: `rotate(${rotation}, ${cx}, ${cy})`,
  });
}

function setPaletteSwatches(palette) {
  swatches.innerHTML = '';
  palette.forEach((color) => {
    const d = document.createElement('div');
    d.className = 'swatch';
    d.style.background = color;
    const label = document.createElement('span');
    label.textContent = color.toUpperCase();
    d.appendChild(label);
    swatches.appendChild(d);
  });
}

function parseCustomPalette() {
  const raw = (customPaletteInput.value || '').split(',').map((s) => s.trim()).filter(Boolean);
  const valid = raw.filter((c) => /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(c));
  return valid.length ? valid : null;
}

function selectPalette(rng) {
  const mode = paletteSelect.value;
  if (mode === 'p0') return palettes[0];
  if (mode === 'p1') return palettes[1];
  if (mode === 'p2') return palettes[2];
  if (mode === 'p3') return palettes[3];
  if (mode === 'custom') {
    const custom = parseCustomPalette();
    if (custom) return custom;
  }
  return randomChoice(rng, palettes);
}

function generateComposition(seedStr) {
  const seed = hashSeed(seedStr || seedInput.value);
  const rng = mulberry32(seed);
  const palette = selectPalette(rng);
  setPaletteSwatches(palette);

  const complexity = Number(shapeCountInput.value); // 0-10
  const scale = Number(scaleInput.value) / 100;
  const depthFactor = Number(depthInput.value);
  const useColoredEdges = coloredEdgesInput.checked;

  artboard.innerHTML = '';

  // Defs: subtle shadow
  const defs = createSVG('defs');
  const shadow = createSVG('filter', { id: 'shadow', x: '-20%', y: '-20%', width: '150%', height: '150%' });
  shadow.appendChild(createSVG('feDropShadow', { dx: 8, dy: 8, stdDeviation: 6, 'flood-opacity': 0.12 }));
  defs.appendChild(shadow);
  artboard.appendChild(defs);

  // Background - cream/off-white
  artboard.appendChild(createSVG('rect', { x: 0, y: 0, width: 1200, height: 800, fill: palette[1] }));

  // Color helpers - RESTRAINED color usage
  // Neutrals: palette[0]=black, palette[1]=cream, palette[2-4]=grays
  // Accent: palette[5] - used SPARINGLY
  const neutrals = [palette[0], palette[2], palette[3], palette[4]];
  const accent = palette[5];
  
  // Only use accent color rarely (10-20% chance per decision)
  function pickColor() {
    const roll = rng();
    if (roll < 0.12) return accent; // rare accent
    return randomChoice(rng, neutrals);
  }
  
  // For edge colors - always consume rng for consistency
  // When enabled, includes chance of accent color on edges
  function getEdgeColors() {
    const roll1 = rng();
    const roll2 = rng();
    const c1 = roll1 < 0.2 ? accent : randomChoice(rng, neutrals);
    const c2 = roll2 < 0.2 ? accent : randomChoice(rng, neutrals);
    if (!useColoredEdges) return { edgeColor1: null, edgeColor2: null };
    return { edgeColor1: c1, edgeColor2: c2 };
  }

  const W = 1200, H = 800;
  const MARGIN = 50; // Keep shapes within this margin
  
  // Helper to clamp values within artboard
  function clampX(x, width = 0) {
    return Math.max(MARGIN, Math.min(W - MARGIN - width, x));
  }
  function clampY(y, height = 0) {
    return Math.max(MARGIN, Math.min(H - MARGIN - height, y));
  }
  
  // ============================================================
  // AXONOMETRIC CONSTRUCTION SYSTEM
  // ============================================================
  // Lissitzky used consistent axonometric angles to create 
  // explorable 3D space. We use 30° and 150° (or -30°) as primary axes
  
  const axoAngle1 = 30;  // degrees - primary axis
  const axoAngle2 = -30; // degrees - secondary axis (creates isometric feel)
  const extAngle = 35;   // extrusion direction
  
  // Compositional anchor point - where major elements converge
  const anchorX = W * (0.35 + rng() * 0.3);
  const anchorY = H * (0.4 + rng() * 0.2);
  
  // ============================================================
  // PRIMARY STRUCTURE: Main diagonal beam/plane
  // This is the dominant element that establishes the space
  // ============================================================
  
  const mainBeamW = (350 + rng() * 250) * scale;
  const mainBeamH = (35 + rng() * 45) * scale;
  const mainBeamX = anchorX - mainBeamW * 0.3;
  const mainBeamY = anchorY - mainBeamH / 2;
  const mainBeamAngle = axoAngle1 + (rng() - 0.5) * 10; // slight variation
  const mainBeamDepth = 20 * scale * depthFactor;
  const mainBeamColor = randomChoice(rng, [palette[2], palette[3]]); // always neutral
  const mainBeamEdges = getEdgeColors();
  
  const mainBeamGroup = createSVG('g', {
    transform: `rotate(${mainBeamAngle.toFixed(1)}, ${mainBeamX + mainBeamW/2}, ${mainBeamY + mainBeamH/2})`
  });
  mainBeamGroup.appendChild(extrudeRect({
    x: mainBeamX, y: mainBeamY, w: mainBeamW, h: mainBeamH,
    depth: mainBeamDepth, angleDeg: extAngle, fill: mainBeamColor,
    ...mainBeamEdges, shadowId: 'shadow'
  }));
  artboard.appendChild(mainBeamGroup);

  // ============================================================
  // SECONDARY STRUCTURE: Cross beam (perpendicular axis)
  // Creates the spatial grid / room corner feeling
  // ============================================================
  
  const crossBeamW = (200 + rng() * 180) * scale;
  const crossBeamH = (25 + rng() * 35) * scale;
  // Position to intersect or near the main beam
  const crossBeamX = anchorX + (rng() - 0.5) * 100;
  const crossBeamY = anchorY + (rng() - 0.5) * 80;
  const crossBeamAngle = axoAngle2 + (rng() - 0.5) * 10;
  const crossBeamDepth = 15 * scale * depthFactor;
  const crossBeamColor = randomChoice(rng, [palette[3], palette[4]]);
  const crossBeamEdges = getEdgeColors();
  
  const crossBeamGroup = createSVG('g', {
    transform: `rotate(${crossBeamAngle.toFixed(1)}, ${crossBeamX + crossBeamW/2}, ${crossBeamY + crossBeamH/2})`
  });
  crossBeamGroup.appendChild(extrudeRect({
    x: crossBeamX, y: crossBeamY, w: crossBeamW, h: crossBeamH,
    depth: crossBeamDepth, angleDeg: extAngle, fill: crossBeamColor,
    ...crossBeamEdges, shadowId: 'shadow'
  }));
  artboard.appendChild(crossBeamGroup);

  // ============================================================
  // VERTICAL ELEMENT: Pillar/column rising from intersection
  // Establishes height dimension
  // ============================================================
  
  const pillarW = (20 + rng() * 30) * scale;
  const pillarH = (180 + rng() * 200) * scale;
  const pillarX = anchorX - pillarW/2 + (rng() - 0.5) * 60;
  const pillarY = anchorY - pillarH + rng() * 40;
  const pillarDepth = 18 * scale * depthFactor;
  const pillarColor = randomChoice(rng, [palette[0], palette[3]]);
  const pillarEdges = getEdgeColors();
  
  artboard.appendChild(extrudeRect({
    x: pillarX, y: pillarY, w: pillarW, h: pillarH,
    depth: pillarDepth, angleDeg: extAngle, fill: pillarColor,
    ...pillarEdges, shadowId: 'shadow'
  }));

  // ============================================================
  // FLOATING PLANE: Horizontal platform in space
  // Creates sense of floor/ceiling plane
  // ============================================================
  
  const planeW = (180 + rng() * 160) * scale;
  const planeH = (80 + rng() * 100) * scale;
  let planeX = anchorX + (rng() > 0.5 ? 120 : -280) + rng() * 40;
  let planeY = anchorY + 60 + rng() * 120;
  // Clamp to stay within bounds
  planeX = clampX(planeX, planeW);
  planeY = clampY(planeY, planeH);
  const planeTilt = (rng() - 0.5) * 6; // very slight tilt
  const planeDepth = 12 * scale * depthFactor;
  const planeColor = pickColor(); // may rarely be accent
  const planeEdges = getEdgeColors();
  
  const planeGroup = createSVG('g', {
    transform: `rotate(${planeTilt.toFixed(1)}, ${planeX + planeW/2}, ${planeY + planeH/2})`
  });
  planeGroup.appendChild(extrudeRect({
    x: planeX, y: planeY, w: planeW, h: planeH,
    depth: planeDepth, angleDeg: extAngle, fill: planeColor,
    ...planeEdges, shadowId: 'shadow'
  }));
  artboard.appendChild(planeGroup);

  // ============================================================
  // SPHERE: The iconic Lissitzky sphere/planet
  // Positioned in tension with the geometric structures
  // ============================================================
  
  const sphereR = (50 + rng() * 70) * scale;
  // Position sphere to create spatial tension - offset from anchor
  let sphereX = anchorX + (rng() > 0.5 ? 1 : -1) * (120 + rng() * 150);
  let sphereY = anchorY + (rng() - 0.5) * 200;
  // Clamp to stay within bounds
  sphereX = Math.max(sphereR + MARGIN, Math.min(W - sphereR - MARGIN, sphereX));
  sphereY = Math.max(sphereR + MARGIN, Math.min(H - sphereR - MARGIN, sphereY));
  
  artboard.appendChild(createSVG('circle', {
    cx: sphereX, cy: sphereY, r: sphereR,
    fill: palette[0], filter: 'url(#shadow)'
  }));

  // ============================================================
  // STRUCTURAL LINES: Axonometric guides
  // Thin lines that reinforce the spatial grid
  // ============================================================
  
  // Line extending along primary axis - shorter to stay in bounds
  const line1Len = 200 + rng() * 250;
  const line1X = clampX(anchorX + (rng() - 0.5) * 100, 0);
  const line1Y = clampY(anchorY + (rng() - 0.5) * 80, 0);
  const line1Angle = axoAngle1 * Math.PI / 180;
  artboard.appendChild(drawBar({
    x1: line1X, y1: line1Y,
    x2: Math.min(W - 20, Math.max(20, line1X + Math.cos(line1Angle) * line1Len)),
    y2: Math.min(H - 20, Math.max(20, line1Y + Math.sin(line1Angle) * line1Len)),
    thickness: 3 + rng() * 4, fill: palette[0]
  }));
  
  // Line extending along secondary axis
  const line2Len = 180 + rng() * 220;
  const line2X = clampX(anchorX + (rng() - 0.5) * 100, 0);
  const line2Y = clampY(anchorY + (rng() - 0.5) * 60, 0);
  const line2Angle = axoAngle2 * Math.PI / 180;
  artboard.appendChild(drawBar({
    x1: line2X, y1: line2Y,
    x2: Math.min(W - 20, Math.max(20, line2X + Math.cos(line2Angle) * line2Len)),
    y2: Math.min(H - 20, Math.max(20, line2Y + Math.sin(line2Angle) * line2Len)),
    thickness: 2 + rng() * 3, fill: palette[0]
  }));

  // ============================================================
  // COMPLEXITY LAYERS: Additional elements based on slider
  // ============================================================
  
  // Small connecting beam (complexity >= 2)
  if (complexity >= 2) {
    const smallW = (80 + rng() * 100) * scale;
    const smallH = (15 + rng() * 20) * scale;
    const smallX = pillarX + pillarW + rng() * 30;
    const smallY = pillarY + rng() * pillarH * 0.5;
    const smallAngle = axoAngle1 + (rng() - 0.5) * 15;
    const smallDepth = 8 * scale * depthFactor;
    const smallEdges = getEdgeColors();
    
    const smallGroup = createSVG('g', {
      transform: `rotate(${smallAngle.toFixed(1)}, ${smallX + smallW/2}, ${smallY + smallH/2})`
    });
    smallGroup.appendChild(extrudeRect({
      x: smallX, y: smallY, w: smallW, h: smallH,
      depth: smallDepth, angleDeg: extAngle, 
      fill: randomChoice(rng, [palette[2], palette[4]]),
      ...smallEdges
    }));
    artboard.appendChild(smallGroup);
  } else {
    // Consume rng
    rng(); rng(); rng(); rng(); rng(); rng();
    getEdgeColors();
    randomChoice(rng, [palette[2], palette[4]]);
  }

  // L-beam corner structure (complexity >= 4)
  if (complexity >= 4) {
    const legW = (18 + rng() * 25) * scale;
    const legH = (80 + rng() * 100) * scale;
    const armW = (60 + rng() * 70) * scale;
    const armH = (18 + rng() * 25) * scale;
    
    // Randomize which corner/area the L-beam appears in
    const cornerChoice = rng();
    let lx, ly;
    if (cornerChoice < 0.25) {
      // Top-right
      lx = clampX(W - 350 + rng() * 150, legW + armW);
      ly = clampY(80 + rng() * 150, legH);
    } else if (cornerChoice < 0.5) {
      // Top-left
      lx = clampX(80 + rng() * 150, legW + armW);
      ly = clampY(80 + rng() * 150, legH);
    } else if (cornerChoice < 0.75) {
      // Bottom-right
      lx = clampX(W - 350 + rng() * 150, legW + armW);
      ly = clampY(H - 300 + rng() * 100, legH);
    } else {
      // Near center/anchor
      lx = clampX(anchorX + (rng() - 0.5) * 300, legW + armW);
      ly = clampY(anchorY + (rng() - 0.5) * 200, legH);
    }
    
    const lColor = randomChoice(rng, [palette[2], palette[3]]);
    // More varied rotation - can be any of the axo angles or inverted
    const rotChoice = rng();
    let lRot;
    if (rotChoice < 0.25) {
      lRot = axoAngle1 + (rng() - 0.5) * 20;
    } else if (rotChoice < 0.5) {
      lRot = axoAngle2 + (rng() - 0.5) * 20;
    } else if (rotChoice < 0.75) {
      lRot = -axoAngle1 + (rng() - 0.5) * 20;
    } else {
      lRot = 90 + axoAngle2 + (rng() - 0.5) * 20;
    }
    const lDepth = depthFactor > 0.1 ? (10 + rng() * 15) * scale * depthFactor : 0;
    const lEdges = getEdgeColors();
    
    artboard.appendChild(drawLBeam({
      x: lx, y: ly, legW, legH, armW, armH,
      fill: lColor, rotation: lRot, depth: lDepth,
      depthAngle: extAngle, ...lEdges, shadowId: 'shadow'
    }));
  } else {
    // Consume same amount of rng calls for consistency
    rng(); rng(); rng(); rng(); rng(); rng(); rng(); rng(); rng(); rng(); rng(); rng();
    randomChoice(rng, [palette[2], palette[3]]);
    getEdgeColors();
  }

  // Secondary smaller sphere (complexity >= 5)
  if (complexity >= 5) {
    const sphere2R = (20 + rng() * 35) * scale;
    let sphere2X = anchorX + (rng() - 0.5) * 300;
    let sphere2Y = anchorY + (rng() - 0.5) * 280;
    sphere2X = Math.max(sphere2R + MARGIN, Math.min(W - sphere2R - MARGIN, sphere2X));
    sphere2Y = Math.max(sphere2R + MARGIN, Math.min(H - sphere2R - MARGIN, sphere2Y));
    artboard.appendChild(createSVG('circle', {
      cx: sphere2X, cy: sphere2Y, r: sphere2R,
      fill: palette[3], filter: 'url(#shadow)'
    }));
  } else {
    rng(); rng(); rng();
  }

  // Wedge pointing into space (complexity >= 6)
  if (complexity >= 6) {
    const wedgeBaseW = (50 + rng() * 70) * scale;
    const wedgeTopW = (12 + rng() * 25) * scale;
    const wedgeH = (60 + rng() * 80) * scale;
    const wedgeX = clampX(100 + rng() * 180, wedgeBaseW);
    const wedgeY = clampY(H - 220 + rng() * 80, wedgeH);
    const wedgeAngle = axoAngle1 - 90 + (rng() - 0.5) * 20;
    const wedgeColor = pickColor();
    
    artboard.appendChild(drawWedge({
      x: wedgeX, y: wedgeY, baseW: wedgeBaseW, topW: wedgeTopW,
      h: wedgeH, rotation: wedgeAngle, fill: wedgeColor, shadowId: 'shadow'
    }));
  } else {
    rng(); rng(); rng(); rng(); rng(); rng();
    pickColor();
  }

  // Fine detail lines (complexity >= 7)
  if (complexity >= 7) {
    const detailCount = 2 + Math.floor(rng() * 2);
    const detailBaseX = 80 + rng() * 300;
    const detailBaseY = 100 + rng() * 200;
    for (let i = 0; i < detailCount; i++) {
      const offset = i * (12 + rng() * 8);
      const len = 120 + rng() * 180;
      const x1 = detailBaseX;
      const y1 = detailBaseY + offset;
      artboard.appendChild(drawBar({
        x1, y1,
        x2: x1 + Math.cos(axoAngle1 * Math.PI / 180) * len,
        y2: y1 + Math.sin(axoAngle1 * Math.PI / 180) * len,
        thickness: 2, fill: palette[0]
      }));
    }
  } else {
    rng();
    for (let i = 0; i < 4; i++) { rng(); rng(); rng(); }
  }

  // Rhombus outline / window frame (complexity >= 8)
  if (complexity >= 8) {
    const rhombW = (60 + rng() * 80) * scale;
    const rhombH = (80 + rng() * 100) * scale;
    let rhombCx = sphereX + (rng() - 0.5) * 150;
    let rhombCy = sphereY + (rng() - 0.5) * 150;
    rhombCx = Math.max(rhombW/2 + MARGIN, Math.min(W - rhombW/2 - MARGIN, rhombCx));
    rhombCy = Math.max(rhombH/2 + MARGIN, Math.min(H - rhombH/2 - MARGIN, rhombCy));
    const rhombRot = axoAngle1 + (rng() - 0.5) * 30;
    
    artboard.appendChild(drawRhombusOutline({
      cx: rhombCx, cy: rhombCy, w: rhombW, h: rhombH,
      strokeWidth: 2 + rng() * 2,
      stroke: palette[0], rotation: rhombRot
    }));
  } else {
    rng(); rng(); rng(); rng(); rng(); rng();
  }

  // Small accent block - single, rare color pop (complexity >= 3)
  if (complexity >= 3) {
    const accentW = (12 + rng() * 30) * scale;
    const accentH = (8 + rng() * 22) * scale;
    let accentX = anchorX + (rng() - 0.5) * 400;
    let accentY = anchorY + (rng() - 0.5) * 320;
    accentX = clampX(accentX, accentW);
    accentY = clampY(accentY, accentH);
    const accentRot = axoAngle1 + rng() * 60;
    // 30% chance of actual accent color, otherwise neutral
    const accentColor = rng() < 0.3 ? accent : palette[0];
    
    artboard.appendChild(createSVG('rect', {
      x: accentX - accentW/2, y: accentY - accentH/2,
      width: accentW, height: accentH,
      fill: accentColor,
      transform: `rotate(${accentRot.toFixed(1)}, ${accentX}, ${accentY})`
    }));
  } else {
    rng(); rng(); rng(); rng(); rng(); rng();
  }

  // Arc segment (complexity >= 9)
  if (complexity >= 9) {
    const arcR = (40 + rng() * 60) * scale;
    let arcCx = W - 180 + rng() * 80;
    let arcCy = H - 180 + rng() * 80;
    arcCx = Math.max(arcR + MARGIN, Math.min(W - arcR - MARGIN, arcCx));
    arcCy = Math.max(arcR + MARGIN, Math.min(H - arcR - MARGIN, arcCy));
    const arcStart = rng() * 360;
    const arcSpan = 60 + rng() * 90;
    
    artboard.appendChild(drawArc({
      cx: arcCx, cy: arcCy, r: arcR,
      startAngle: arcStart, endAngle: arcStart + arcSpan,
      fill: randomChoice(rng, [palette[2], palette[3]]), shadowId: 'shadow'
    }));
  } else {
    rng(); rng(); rng(); rng(); rng();
    randomChoice(rng, [palette[2], palette[3]]);
  }
}

function downloadSVG() {
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(artboard);
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const seedText = seedInput.value ? seedInput.value.replace(/\s+/g, '-') : 'proun';
  a.download = `${seedText || 'proun'}-lissitzky.svg`;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function randomSeedString() {
  return Math.random().toString(36).slice(2, 8);
}

let currentSeed = '';

function ensureSeed() {
  if (!seedInput.value.trim()) {
    currentSeed = randomSeedString();
    seedInput.value = currentSeed;
  } else {
    currentSeed = seedInput.value.trim();
  }
  return currentSeed;
}

function wireControls() {
  document.getElementById('regen').addEventListener('click', () => {
    currentSeed = randomSeedString();
    seedInput.value = currentSeed;
    generateComposition(currentSeed);
  });
  document.getElementById('download').addEventListener('click', downloadSVG);
  shapeCountInput.addEventListener('input', () => generateComposition(ensureSeed()));
  scaleInput.addEventListener('input', () => generateComposition(ensureSeed()));
  depthInput.addEventListener('input', () => generateComposition(ensureSeed()));
  paletteSelect.addEventListener('change', () => generateComposition(ensureSeed()));
  customPaletteInput.addEventListener('change', () => {
    paletteSelect.value = 'custom';
    generateComposition(ensureSeed());
  });
  coloredEdgesInput.addEventListener('change', () => generateComposition(ensureSeed()));
}

function init() {
  wireControls();
  currentSeed = randomSeedString();
  seedInput.value = currentSeed;
  generateComposition(currentSeed);
}

init();
