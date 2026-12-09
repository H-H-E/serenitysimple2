import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const KIT_PATH = 'C:/Users/Windows/.gemini/config/skills/anatomy/kit/iso-kit.mjs';
const K = await import(pathToFileURL(KIT_PATH).href);

const OUT_DIR = path.join(ROOT, 'assets', 'story');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Depth-sorted collector helper so every primitive renders in strict painter's order.
function makeScene(projection) {
  const items = [];
  return {
    add(cx, cy, cz, svg, orderBias = 0) {
      if (!svg) return;
      items.push({ depth: K.depthOf([cx, cy, cz], projection) + orderBias * 0.001, svg });
    },
    render() {
      return [...items].sort((a, b) => a.depth - b.depth).map((it) => it.svg).join('');
    },
  };
}

// ============================================================================
// FIGURE 02: Diesel 15 m3 vs Serenity 1 m3 Target + 77% Fuel Gauge
// ============================================================================
function buildImpactFigureSvg() {
  const W = 680;
  const H = 340;
  const pts = K.boxCorners({ x: -182, y: -78, w: 364, d: 156 }, 0, 142);
  const P = K.fitProjection(pts, W, H, { pad: 20, headroom: 10, azimuth: 42, elevation: 30 });
  const floor = [];
  const scene = makeScene(P);

  // Main bench base slab & plinths render first as floor substrate
  const basePlan = { x: -176, y: -74, w: 352, d: 148, r: 8 };
  const baseSolid = K.slabOf(basePlan, 0, 7, P, 8, 1.4);
  const benchTicks = K.topTicks(-155, 155, 10, 5, 67, 7, [3.2, 6.2], P, 'x');
  const benchLabel = [
    K.lineOnTop([-150, -64], [-110, -64], 7, P),
    K.lineOnTop([-150, -59], [-126, -59], 7, P),
    K.lineOnTop([95, -64], [150, -64], 7, P),
  ].join('');
  const cornerScrews = K.dotsSvg(
    K.pointsAt(
      K.corners(basePlan, 8).map(([x, y]) => [x, y, 7]),
      P
    ),
    { size: 0.9, tone: 'mid' }
  );
  floor.push(
    K.solidSvg(baseSolid, {
      tone: 'mid',
      crease: 'lo',
      halo: true,
      inner:
        K.lineSvg(benchTicks.minor, { tone: 'faint' }) +
        K.lineSvg(benchTicks.major, { tone: 'lo' }) +
        K.lineSvg(benchLabel, { tone: 'faint' }) +
        cornerScrews,
    })
  );

  // LEFT PLINTH: Diesel 15 m3 generator skid base plinth
  const dieselBase = { x: -160, y: -46, w: 122, d: 88, r: 4 };
  floor.push(K.solidSvg(K.slabOf(dieselBase, 7, 6, P, 6, 1), { tone: 'mid', crease: 'lo' }));

  // CENTER INSTRUMENT PEDESTAL & RIGHT SOFC PLINTH on top of base slab
  const gaugePedestal = { x: -24, y: 12, w: 48, d: 44, r: 6 };
  floor.push(K.solidSvg(K.slabOf(gaugePedestal, 7, 7, P, 6, 1), { tone: 'mid', crease: 'lo' }));
  const serenityPlinth = { x: 56, y: -32, w: 72, d: 64, r: 4 };
  floor.push(K.solidSvg(K.slabOf(serenityPlinth, 7, 5, P, 6, 1), { tone: 'mid', crease: 'lo' }));

  // 4 rubber vibration isolator mounts
  for (const [mx, my] of [
    [-152, -38],
    [-46, -38],
    [-152, 34],
    [-46, 34],
  ]) {
    scene.add(mx, my, 14, K.solidSvg(K.cylinder(mx, my, 4.5, 13, 4, P, 18, 0.5), { tone: 'lo', crease: 'faint' }));
  }

  // Side diesel fuel drum + supply jumper line
  scene.add(
    -156,
    -12,
    30,
    K.solidSvg(K.cylinder(-156, -12, 13, 13, 44, P, 24, 0.9), {
      tone: 'mid',
      crease: 'lo',
      inner:
        K.lineSvg(K.sideArc(-156, -12, 13, 28, P, 18), { tone: 'lo' }) +
        K.lineSvg(K.sideArc(-156, -12, 13, 42, P, 18), { tone: 'lo' }),
    })
  );
  scene.add(
    -142,
    -12,
    46,
    K.wireSvg(K.iso([-143, -12, 46], P), K.iso([-132, -12, 46], P), {
      via: [K.iso([-137, -12, 50], P)],
      tone: 'gas',
      ends: 'both',
      size: 1.4,
    })
  );

  // Main bulky Diesel Canopy Enclosure
  const canopyPlan = { x: -134, y: -40, w: 92, d: 76, r: 3 };
  const canopySolid = K.slabOf(canopyPlan, 17, 64, P, 6, 1.5);
  const louverLines = K.sideTicks(-126, -54, 5, 2, 36, 68, [26, 26], P, 'x');
  const dieselDoors = [
    K.segment([-104, 36, 23], [-104, 36, 75], P),
    K.segment([-74, 36, 23], [-74, 36, 75], P),
    K.segment([-42, -30, 26], [-42, 26, 26], P),
    K.segment([-42, -30, 68], [-42, 26, 68], P),
  ].join('');
  const roofAccess = K.planOutline({ x: -116, y: -24, w: 54, d: 44, r: 2 }, 81, P, 4);
  const canopyBolts = K.dotsSvg(
    K.pointsAt(
      K.corners(canopyPlan, 5).map(([x, y]) => [x, y, 81]),
      P
    ),
    { size: 0.9, tone: 'mid' }
  );

  scene.add(
    -88,
    -2,
    50,
    K.solidSvg(canopySolid, {
      tone: 'hi',
      crease: 'mid',
      inner:
        K.lineSvg(louverLines.minor + louverLines.major, { tone: 'lo' }) +
        K.lineSvg(dieselDoors, { tone: 'lo' }) +
        K.lineSvg(roofAccess, { tone: 'lo' }) +
        canopyBolts,
    })
  );

  // Diesel roof silencer drum + exhaust chimney + animated plume rings
  scene.add(
    -76,
    -12,
    88,
    K.solidSvg(K.cylinder(-76, -12, 11, 81, 14, P, 24, 0.8), { tone: 'hi', crease: 'lo' })
  );
  scene.add(
    -76,
    -12,
    112,
    K.solidSvg(K.cylinder(-76, -12, 5.2, 95, 34, P, 20, 0.4), {
      tone: 'hi',
      crease: 'lo',
      inner: K.lineSvg(K.sideArc(-76, -12, 5.2, 114, P, 16), { tone: 'lo' }),
    })
  );
  scene.add(
    -76,
    -12,
    133,
    K.solidSvg(K.cylinder(-76, -12, 7.2, 130, 3, P, 20, 0.4), { tone: 'hi', crease: 'mid' })
  );

  const [plumeX, plumeY] = K.iso([-76, -12, 138], P);
  const plumeGroup = `<g id="fig2-plume" class="fig2-plume" transform="translate(${plumeX.toFixed(1)} ${plumeY.toFixed(1)})" opacity="0.42"><circle cx="0" cy="-10" r="3.5" class="iso-plume-dot"/><circle cx="7" cy="-21" r="4.8" class="iso-plume-dot"/><circle cx="15" cy="-32" r="5.5" class="iso-plume-dot"/></g>`;

  // CENTER INSTRUMENT: Fuel-Draw Ratio Dial Gauge
  scene.add(
    0,
    34,
    20,
    K.solidSvg(K.cylinder(0, 34, 19.5, 14, 9, P, 32, 1.0), {
      tone: 'hi',
      crease: 'mid',
      inner:
        K.lineSvg(K.knurl(0, 34, 19.5, 14.8, 22, 24, P, 0.6), { tone: 'faint' }) +
        K.lineSvg(K.ring(0, 34, 15.5, 23, P, 32), { tone: 'lo' }),
    })
  );
  const dialTicks = K.radialTicks(0, 34, 15, 24, 4, 23, [1.8, 3.6], P, -Math.PI * 0.75, Math.PI * 1.5);
  scene.add(0, 34, 23.2, K.lineSvg(dialTicks.minor, { tone: 'lo' }) + K.lineSvg(dialTicks.major, { tone: 'hi' }));

  const needlePivot = K.iso([0, 34, 23.5], P);
  const needleTip = K.iso([11.5, 34, 23.5], P);
  const needleTail = K.iso([-4, 34, 23.5], P);
  const needleGroup = `<g id="fig2-needle" data-pivot="${needlePivot[0].toFixed(2)},${needlePivot[1].toFixed(2)}" transform="rotate(-118 ${needlePivot[0].toFixed(2)} ${needlePivot[1].toFixed(2)})">${K.lineSvg(K.pathOf([needleTail, needleTip]), { tone: 'gas', free: true })}<circle cx="${needlePivot[0].toFixed(1)}" cy="${needlePivot[1].toFixed(1)}" r="2.6" class="iso-pivot-dot"/></g>`;

  // RIGHT PLINTH: Compact 1 m3 Serenity MS-SOFC Target Unit
  const serenityCore = { x: 64, y: -24, w: 56, d: 48, r: 3 };
  const coreSeam = [
    K.segment([64, 24, 28], [120, 24, 28], P),
    K.segment([64, 24, 38], [120, 24, 38], P),
    K.segment([120, -16, 20], [120, 16, 20], P),
  ].join('');
  scene.add(
    92,
    0,
    26,
    K.solidSvg(K.slabOf(serenityCore, 12, 36, P, 6, 1.8), {
      tone: 'lit',
      crease: 'mid',
      lit: true,
      inner:
        K.lineSvg(coreSeam, { tone: 'lo' }) +
        K.dotsSvg(
          K.pointsAt(
            K.corners(serenityCore, 4.5).map(([x, y]) => [x, y, 48]),
            P
          ),
          { size: 0.9, tone: 'hi' }
        ),
    })
  );

  // Serenity gas intake collar & clean fuel feed wire
  scene.add(64, 0, 28, K.solidSvg(K.cylinder(60, 0, 5.2, 18, 12, P, 18, 0.5), { tone: 'hi', crease: 'lo' }));
  scene.add(
    30,
    18,
    28,
    K.wireSvg(K.iso([14, 18, 18], P), K.iso([60, 0, 28], P), {
      via: [K.iso([40, 18, 18], P), K.iso([40, 0, 18], P)],
      tone: 'gas',
      flow: true,
      ends: 'both',
      size: 1.5,
    })
  );

  // Serenity top power beacon + output power bus
  scene.add(
    92,
    0,
    51,
    K.solidSvg(K.cylinder(92, 0, 6.2, 48, 5, P, 22, 0.6), { tone: 'lit', lit: true, crease: 'mid' })
  );
  scene.add(
    134,
    0,
    24,
    K.wireSvg(K.iso([120, 0, 28], P), K.iso([156, 0, 12], P), {
      via: [K.iso([140, 0, 28], P), K.iso([140, 0, 12], P)],
      tone: 'power',
      flow: true,
      ends: 'both',
      size: 1.5,
    })
  );

  // Isometric plane captions anchored cleanly onto the bench faces
  const dieselTitle = K.faceTextSvg(K.topMatrix([-156, -54], 7, P, 'x'), 'DIESEL · 15 m3', { size: 6.5, tone: 'hi' });
  const gaugeTitle = K.faceTextSvg(K.topMatrix([-20, 60], 7, P, 'x'), '-77% FUEL', { size: 5.8, tone: 'mid' });
  const serenityTitle = K.faceTextSvg(K.topMatrix([58, -42], 7, P, 'x'), 'SOFC · 1 m3', { size: 6.5, tone: 'hi' });

  return K.figureSvg({
    width: W,
    height: H,
    label: 'Isometric scale and fuel-draw comparison between a 15 cubic metre diesel generator skid and a 1 cubic metre Serenity MS-SOFC target enclosure.',
    body: floor.join('') + dieselTitle + gaugeTitle + serenityTitle + scene.render() + needleGroup + plumeGroup,
  });
}

// ============================================================================
// FIGURE 03: Platform Scale Progression Bench (100 W -> 1 kW -> 100 kW+)
// ============================================================================
function buildScaleFigureSvg() {
  const W = 720;
  const H = 330;
  const pts = K.boxCorners({ x: -202, y: -62, w: 404, d: 124 }, 0, 118);
  const P = K.fitProjection(pts, W, H, { pad: 20, headroom: 10, azimuth: 42, elevation: 29 });

  const base = [];
  const benchPlan = { x: -196, y: -56, w: 392, d: 112, r: 8 };
  const ruler = K.topTicks(-176, 176, 8, 5, 49, 7, [3, 5.5], P, 'x');
  const railScrews = K.dotsSvg(
    K.pointsAt(
      K.corners(benchPlan, 8).map(([x, y]) => [x, y, 7]),
      P
    ),
    { size: 0.9, tone: 'mid' }
  );
  base.push(
    K.solidSvg(K.slabOf(benchPlan, 0, 7, P, 8, 1.4), {
      tone: 'mid',
      crease: 'lo',
      halo: true,
      inner: K.lineSvg(ruler.minor, { tone: 'faint' }) + K.lineSvg(ruler.major, { tone: 'lo' }) + railScrews,
    })
  );

  // Common site gas busbar behind all three platforms
  base.push(
    K.wireSvg(K.iso([-175, -36, 14], P), K.iso([168, -36, 14], P), {
      via: [K.iso([-85, -36, 14], P), K.iso([35, -36, 14], P)],
      tone: 'gas',
      flow: true,
      ends: 'both',
      size: 1.4,
    })
  );
  // Taps into each unit
  base.push(K.wireSvg(K.iso([-146, -36, 14], P), K.iso([-146, -18, 18], P), { tone: 'gas', ends: 'to', size: 1.2 }));
  base.push(K.wireSvg(K.iso([-28, -36, 14], P), K.iso([-28, -24, 22], P), { tone: 'gas', ends: 'to', size: 1.2 }));
  base.push(K.wireSvg(K.iso([118, -36, 14], P), K.iso([118, -30, 30], P), { tone: 'gas', ends: 'to', size: 1.2 }));

  const liftDelta = K.axisVector(P, [0, 0, 22]);
  const liftStr = `${liftDelta[0].toFixed(2)},${liftDelta[1].toFixed(2)}`;

  // --- STATION 1: 100 W Field Unit ---
  const u1Scene = makeScene(P);
  u1Scene.add(-146, 0, 9, K.solidSvg(K.slabOf({ x: -168, y: -20, w: 44, d: 40, r: 3 }, 7, 4, P, 4, 0.8), { tone: 'mid', crease: 'lo' }));
  // Glowing internal cell core (revealed when lid lifts)
  u1Scene.add(-146, 0, 22, K.solidSvg(K.slabOf({ x: -158, y: -12, w: 24, d: 24, r: 2 }, 15, 16, P, 4, 0.6), { tone: 'lit', lit: true, crease: 'mid' }));
  // Outer housing walls
  u1Scene.add(
    -146,
    0,
    24,
    K.solidSvg(K.slabOf({ x: -164, y: -16, w: 36, d: 32, r: 2 }, 11, 24, P, 4, 1), {
      tone: 'hi',
      crease: 'lo',
      inner: K.lineSvg(K.segment([-158, 16, 20], [-134, 16, 20], P), { tone: 'lo' }),
    })
  );
  // Liftable top lid for 100 W unit
  const u1Lid = `<g class="scale-lid">${K.solidSvg(
    K.slabOf({ x: -166, y: -18, w: 40, d: 36, r: 2.5 }, 35, 5, P, 4, 0.9),
    {
      tone: 'lit',
      crease: 'mid',
      inner: K.dotsSvg(K.pointsAt(K.corners({ x: -166, y: -18, w: 40, d: 36 }, 4).map(([x, y]) => [x, y, 40]), P), { size: 0.8, tone: 'mid' }),
    }
  )}${K.solidSvg(K.cylinder(-146, 0, 3.5, 40, 3, P, 16, 0.3), { tone: 'lit', lit: true, crease: 'mid' })}</g>`;
  const label100w = K.faceTextSvg(K.topMatrix([-168, 29], 7, P, 'x'), '01 · 100 W', { size: 6.0, tone: 'hi' });

  // --- STATION 2: 1 kW Portable Charging Station ---
  const u2Scene = makeScene(P);
  u2Scene.add(-28, 0, 9, K.solidSvg(K.slabOf({ x: -64, y: -26, w: 72, d: 52, r: 4 }, 7, 5, P, 6, 1), { tone: 'mid', crease: 'lo' }));
  // Interior dual stacks
  u2Scene.add(-38, 0, 28, K.solidSvg(K.slabOf({ x: -52, y: -14, w: 20, d: 28, r: 2 }, 18, 22, P, 4, 0.6), { tone: 'lit', lit: true, crease: 'mid' }));
  u2Scene.add(-14, 0, 28, K.solidSvg(K.slabOf({ x: -24, y: -14, w: 20, d: 28, r: 2 }, 18, 22, P, 4, 0.6), { tone: 'lit', lit: true, crease: 'mid' }));
  const u2Shell = K.slabOf({ x: -58, y: -22, w: 60, d: 44, r: 3 }, 12, 34, P, 6, 1.4);
  const u2Vents = K.sideTicks(-50, -6, 6, 2, 22, 41, [16, 16], P, 'x');
  u2Scene.add(
    -28,
    0,
    29,
    K.solidSvg(u2Shell, {
      tone: 'hi',
      crease: 'mid',
      inner: K.lineSvg(u2Vents.minor + u2Vents.major, { tone: 'lo' }),
    })
  );
  // Twin DC charging socket ports on front
  u2Scene.add(-40, 23, 22, K.solidSvg(K.cylinder(-40, 22, 3.8, 20, 4, P, 16, 0.3), { tone: 'lit', lit: true, crease: 'mid' }));
  u2Scene.add(-24, 23, 22, K.solidSvg(K.cylinder(-24, 22, 3.8, 20, 4, P, 16, 0.3), { tone: 'lit', lit: true, crease: 'mid' }));
  const u2Lid = `<g class="scale-lid">${K.solidSvg(
    K.slabOf({ x: -60, y: -24, w: 64, d: 48, r: 3 }, 46, 6, P, 6, 1.1),
    {
      tone: 'lit',
      crease: 'mid',
      inner:
        K.lineSvg(K.planOutline({ x: -46, y: -12, w: 36, d: 24, r: 2 }, 52, P, 4), { tone: 'lo' }) +
        K.dotsSvg(K.pointsAt(K.corners({ x: -60, y: -24, w: 64, d: 48 }, 5).map(([x, y]) => [x, y, 52]), P), { size: 0.85, tone: 'mid' }),
    }
  )}</g>`;
  const label1kw = K.faceTextSvg(K.topMatrix([-60, 34], 7, P, 'x'), '02 · 1 kW', { size: 6.0, tone: 'hi' });

  // --- STATION 3: 100 kW+ Modular Platform ---
  const u3Scene = makeScene(P);
  u3Scene.add(118, 0, 9, K.solidSvg(K.slabOf({ x: 64, y: -34, w: 108, d: 68, r: 4 }, 7, 6, P, 6, 1.2), { tone: 'mid', crease: 'lo' }));
  // Stacked modular hot-box tiers
  const mPlan = { x: 70, y: -30, w: 96, d: 60, r: 3 };
  u3Scene.add(118, 0, 24, K.solidSvg(K.slabOf(mPlan, 13, 22, P, 6, 1.0), { tone: 'hi', crease: 'mid', inner: K.lineSvg(K.sideTicks(78, 158, 8, 2, 30, 30, [11, 11], P, 'x').major, { tone: 'lo' }) }));
  u3Scene.add(118, 0, 46, K.solidSvg(K.slabOf(mPlan, 35, 22, P, 6, 1.0), { tone: 'hi', crease: 'mid', inner: K.lineSvg(K.sideTicks(78, 158, 8, 2, 30, 52, [11, 11], P, 'x').major, { tone: 'lo' }) }));
  // Illuminated internal multi-stack core at top tier
  u3Scene.add(118, 0, 68, K.solidSvg(K.slabOf({ x: 80, y: -20, w: 76, d: 40, r: 2 }, 58, 16, P, 4, 0.8), { tone: 'lit', lit: true, crease: 'mid' }));
  u3Scene.add(118, 0, 66, K.solidSvg(K.slabOf(mPlan, 57, 18, P, 6, 1.0), { tone: 'hi', crease: 'mid' }));
  // Liftable top header canopy on 100 kW+ rack
  const u3Lid = `<g class="scale-lid">${K.solidSvg(
    K.slabOf({ x: 68, y: -32, w: 100, d: 64, r: 3.5 }, 75, 7, P, 6, 1.2),
    {
      tone: 'lit',
      crease: 'mid',
      inner:
        K.dotsSvg(K.pointsAt(K.corners({ x: 68, y: -32, w: 100, d: 64 }, 6).map(([x, y]) => [x, y, 82]), P), { size: 0.9, tone: 'mid' }),
    }
  )}${K.solidSvg(K.cylinder(96, -12, 8.5, 82, 12, P, 22, 0.6), { tone: 'hi', crease: 'mid' })}${K.solidSvg(K.cylinder(140, -12, 8.5, 82, 12, P, 22, 0.6), { tone: 'hi', crease: 'mid' })}</g>`;
  const label100kw = K.faceTextSvg(K.topMatrix([74, 41], 7, P, 'x'), '03 · 100 kW+', { size: 6.0, tone: 'hi' });

  const unitsSvg =
    `<g class="scale-unit is-active" id="fig3-unit-100w" data-scale-stage="100w" data-lift="${liftStr}" tabindex="0" role="button" aria-label="Inspect 100 W Field Telemetry Unit">${u1Scene.render()}${u1Lid}</g>` +
    `<g class="scale-unit" id="fig3-unit-1kw" data-scale-stage="1kw" data-lift="${liftStr}" tabindex="0" role="button" aria-label="Inspect 1 kW Portable Charging Station">${u2Scene.render()}${u2Lid}</g>` +
    `<g class="scale-unit" id="fig3-unit-100kw" data-scale-stage="100kw" data-lift="${liftStr}" tabindex="0" role="button" aria-label="Inspect 100 kW Plus Modular Platform">${u3Scene.render()}${u3Lid}</g>`;

  return K.figureSvg({
    width: W,
    height: H,
    label: 'Isometric scale bench comparing the 100 W field unit, 1 kW portable charging station, and 100 kW+ modular industrial platform.',
    body: base.join('') + unitsSvg + label100w + label1kw + label100kw,
  });
}

// ============================================================================
// FIGURE 04 (Band 5 - #lab-band): Scroll-Exploded MS-SOFC Stack Diorama
// ============================================================================
function buildLabBandMarkup() {
  const W = 1600;
  const H = 900;
  const baseUnit = K.fitProjection(
    K.boxCorners({ x: -125, y: -125, w: 250, d: 250 }, -30, 140),
    880,
    720,
    { pad: 36, headroom: 10, azimuth: 45, elevation: 28 }
  );
  // Anchor the isometric stack cleanly on the right 58% of the canvas so left editorial copy never overlaps it.
  const P = {
    origin: [1065, 512],
    scale: baseUnit.scale * 0.92,
    azimuth: 45,
    elevation: 28,
  };

  // --- Plane 1: Back Architectural Blueprint Grid & Subtle Thermal Field ---
  const backLines = [];
  for (let i = -240; i <= 240; i += 40) {
    backLines.push(K.lineOnTop([-240, i], [240, i], -45, P));
    backLines.push(K.lineOnTop([i, -240], [i, 240], -45, P));
  }
  const ring1 = K.ring(0, 0, 195, -45, P, 64);
  const ring2 = K.ring(0, 0, 145, -45, P, 48);
  const sceneSvg = `<svg class="band-layer layer-scene lab-svg" id="lab-scene-svg" data-speed="0.22" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="lab-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#224137" stop-opacity="0.72"/><stop offset="55%" stop-color="#18312c" stop-opacity="0.35"/><stop offset="100%" stop-color="#112522" stop-opacity="0"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="#112522"/>
    <g class="lab-stage-anchor">
      <ellipse cx="1065" cy="512" rx="640" ry="420" fill="url(#lab-glow)"/>
      <g opacity="0.38">${K.lineSvg(backLines.join(''), { tone: 'faint' })}</g>
      <g opacity="0.55">${K.lineSvg(ring1 + ring2, { tone: 'lo', dashed: true })}</g>
    </g>
  </svg>`;

  // --- Plane 2: Exploded 7-Layer Metal-Supported SOFC Cell Stack ---
  const stackPlan = { x: -78, y: -78, w: 156, d: 156, r: 8 };
  const innerPlan = { x: -64, y: -64, w: 128, d: 128, r: 5 };
  const activePlan = { x: -56, y: -56, w: 112, d: 112, r: 4 };
  const dzVec = K.axisVector(P, [0, 0, 28]);

  const layerSpecs = [
    {
      id: 'lab-layer-base',
      ez: -2.4,
      build: () => {
        const s = makeScene(P);
        // Base compression plate & tie-rod anchors
        s.add(0, 0, 0, K.solidSvg(K.slabOf(stackPlan, 0, 14, P, 8, 1.8), {
          tone: 'hi',
          crease: 'mid',
          halo: true,
          inner: K.dotsSvg(K.pointsAt(K.corners(stackPlan, 11).map(([x, y]) => [x, y, 14]), P), { size: 1.5, tone: 'hi' }),
        }));
        // Fuel inlet manifold pipe stub on front-left side
        s.add(-92, 0, 7, K.solidSvg(K.cylinder(-86, 0, 8, 0, 12, P, 20, 0.6), { tone: 'hi', crease: 'lo' }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-substrate',
      ez: -1.5,
      build: () => {
        const s = makeScene(P);
        // Porous ferritic metal support substrate with dense micro-perforation dot grid
        const porousDots = K.dotsSvg(K.dotGrid(-48, -48, 8, 8, 13.7, 26, P), { size: 1.4, tone: 'mid' });
        s.add(0, 0, 22, K.solidSvg(K.slabOf(innerPlan, 18, 8, P, 6, 1.0), {
          tone: 'hi',
          crease: 'mid',
          inner: porousDots,
        }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-anode',
      ez: -0.6,
      build: () => {
        const s = makeScene(P);
        // Anode active catalytic layer (warm gas accent perimeter)
        s.add(0, 0, 32, K.solidSvg(K.slabOf(activePlan, 29, 6, P, 6, 0.8), {
          tone: 'gas',
          crease: 'mid',
          inner: K.lineSvg(K.planOutline(K.insetPlan(activePlan, 8), 35, P, 4), { tone: 'gas' }),
        }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-electrolyte',
      ez: 0.3,
      build: () => {
        const s = makeScene(P);
        // Ultra-thin ceramic electrolyte membrane (lit crisp cream separator)
        s.add(0, 0, 40, K.solidSvg(K.slabOf(activePlan, 38, 4.5, P, 6, 0.6), {
          tone: 'lit',
          lit: true,
          crease: 'hi',
          inner: K.dotsSvg(K.dotGrid(-32, -32, 5, 5, 16, 42.5, P), { size: 1.0, tone: 'hi', pulse: true }),
        }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-cathode',
      ez: 1.2,
      build: () => {
        const s = makeScene(P);
        // Air electrode layer
        s.add(0, 0, 48, K.solidSvg(K.slabOf(activePlan, 46, 6, P, 6, 0.8), {
          tone: 'power',
          crease: 'mid',
          inner: K.lineSvg(K.planOutline(K.insetPlan(activePlan, 8), 52, P, 4), { tone: 'lo' }),
        }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-interconnect',
      ez: 2.1,
      build: () => {
        const s = makeScene(P);
        // Corrugated machined interconnect plate with flow ribs
        const ribs = [];
        for (let ry = -46; ry <= 46; ry += 11.5) {
          ribs.push(K.lineOnTop([-50, ry], [50, ry], 64, P));
        }
        s.add(0, 0, 60, K.solidSvg(K.slabOf(innerPlan, 55, 9, P, 6, 1.0), {
          tone: 'hi',
          crease: 'mid',
          inner: K.lineSvg(ribs.join(''), { tone: 'mid' }),
        }));
        return s.render();
      },
    },
    {
      id: 'lab-layer-cap',
      ez: 3.1,
      build: () => {
        const s = makeScene(P);
        // Top stainless compression plate + glowing busbar electrical output port
        s.add(0, 0, 76, K.solidSvg(K.slabOf(stackPlan, 68, 12, P, 8, 1.8), {
          tone: 'hi',
          crease: 'mid',
          inner:
            K.lineSvg(K.planOutline({ x: -38, y: -38, w: 76, d: 76, r: 4 }, 80, P, 4), { tone: 'lo' }) +
            K.dotsSvg(K.pointsAt(K.corners(stackPlan, 11).map(([x, y]) => [x, y, 80]), P), { size: 1.5, tone: 'hi' }),
        }));
        // Glowing power output terminal turret on top center
        s.add(0, 0, 86, K.solidSvg(K.cylinder(0, 0, 18, 80, 10, P, 28, 1.2), { tone: 'lit', lit: true, crease: 'mid' }));
        s.add(0, 0, 96, K.solidSvg(K.cylinder(0, 0, 8, 90, 6, P, 20, 0.5), { tone: 'power', crease: 'hi' }));
        return s.render();
      },
    },
  ];

  const explodedGroups = layerSpecs
    .map(
      (layer) =>
        `<g class="lab-stack-layer" id="${layer.id}" data-explode-z="${layer.ez}" style="--dx:${(dzVec[0] * layer.ez).toFixed(2)}px;--dy:${(dzVec[1] * layer.ez).toFixed(2)}px">${layer.build()}</g>`
    )
    .join('');

  const midSvg = `<svg class="band-layer layer-mid lab-svg" id="lab-mid-svg" data-speed="0.50" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g class="lab-stage-anchor"><g class="lab-stack-group" id="lab-stack-group">${explodedGroups}</g></g>
  </svg>`;

  // --- Plane 3: Near Precision Alignment Framing & Flow Traces (strictly right side) ---
  const fuelFeed = K.wireSvg(K.iso([-160, 0, -24], P), K.iso([-92, 0, -18], P), {
    via: [K.iso([-120, 0, -24], P)],
    tone: 'gas',
    flow: true,
    ends: 'both',
    size: 2.0,
  });
  const powerOut = K.wireSvg(K.iso([18, 0, 136], P), K.iso([145, 0, 136], P), {
    via: [K.iso([95, 0, 136], P)],
    tone: 'power',
    flow: true,
    ends: 'both',
    size: 2.0,
  });
  const nearSvg = `<svg class="band-layer layer-near lab-svg" id="lab-near-svg" data-speed="0.86" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g class="lab-stage-anchor">${fuelFeed}${powerOut}</g>
  </svg>`;

  return `<section class="parallax-band band-lab" id="lab-band" data-mobile-pan="-45" style="--edge-top:#112522;--edge-bottom:#f2f0e8;" aria-labelledby="band-lab-title">
<div class="parallax-sticky">
<div class="band-canvas" aria-hidden="true">
${sceneSvg}
${midSvg}
${nearSvg}
</div>
<div class="band-copy">
<h2 id="band-lab-title"><span>Metal-supported</span> <span>at the core.</span></h2>
<p class="narrative">Replacing brittle ceramic bulk with a porous metal substrate allows rapid thermal cycling and rugged field durability.</p>
</div>
</div>
</section>`;
}

const fig2Svg = buildImpactFigureSvg();
const fig3Svg = buildScaleFigureSvg();
const labBandHtml = buildLabBandMarkup();

fs.writeFileSync(path.join(OUT_DIR, 'fig2-impact.svg'), fig2Svg);
fs.writeFileSync(path.join(OUT_DIR, 'fig3-scale.svg'), fig3Svg);
fs.writeFileSync(path.join(OUT_DIR, 'lab-band.html'), labBandHtml);

const fig2Card = `<figure class="technical-plate iso-story-plate" id="impact-figure" data-impact-mode="single" tabindex="0" aria-label="Interactive isometric comparison between a 15 cubic metre diesel generator and Serenity's 1 cubic metre SOFC unit. Toggle single-unit and fleet comparison.">
<div class="plate-meta"><span>FIG. 02 / IMPACT COMPARISON</span><span class="plate-readout" id="fig2-readout" data-readout>1 UNIT · 77% FUEL SAVED · 8 t CO₂ / YR</span><span>MODELED BASELINE</span></div>
<div class="plate-controls" role="group" aria-label="Impact comparison controls">
<div class="stage-tabs" role="tablist" aria-label="Comparison scenario">
<button class="stage-label is-active" type="button" role="tab" aria-selected="true" data-impact-btn="single">01 · 1 Unit (8 t/yr)</button>
<button class="stage-label" type="button" role="tab" aria-selected="false" data-impact-btn="fleet">02 · 1,000 Units (8,000 t/yr)</button>
</div>
</div>
<div class="iso-story-figure iso" data-theme="dark">${fig2Svg}</div>
<figcaption><span><i class="status-dot"></i> Diesel 15 m³ skid vs Serenity 1 m³ target</span><span class="plate-hint">SELECT SCENARIO TO COMPARE</span></figcaption>
</figure>`;

const fig3Card = `<figure class="technical-plate iso-story-plate" id="scale-figure" data-scale-active="100w" tabindex="0" aria-label="Interactive isometric progression bench comparing 100 W, 1 kW, and 100 kW plus platform stages. Click units or use Left and Right arrows.">
<div class="plate-meta"><span>FIG. 03 / PLATFORM SCALE</span><span class="plate-readout" id="fig3-readout" data-readout>01 · 100 W · FIELD TELEMETRY PILOT</span><span>ROADMAP STUDY</span></div>
<div class="plate-controls" role="group" aria-label="Scale stage selector">
<div class="stage-tabs" role="tablist" aria-label="Platform scale stage">
<button class="stage-label is-active" type="button" role="tab" aria-selected="true" data-scale-btn="100w">01 · 100 W Pilot</button>
<button class="stage-label" type="button" role="tab" aria-selected="false" data-scale-btn="1kw">02 · 1 kW Station</button>
<button class="stage-label" type="button" role="tab" aria-selected="false" data-scale-btn="100kw">03 · 100 kW+ Modular</button>
</div>
</div>
<div class="iso-story-figure iso" data-theme="light">${fig3Svg}</div>
<figcaption><span><i class="status-dot"></i> Click a bench station or stage tab to open its enclosure</span><span class="plate-hint">LEFT / RIGHT ARROWS · STEP</span></figcaption>
</figure>`;

const indexPath = path.join(ROOT, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

function replaceMarker(src, startTag, endTag, payload) {
  const re = new RegExp(`<!-- ${startTag} -->[\\s\\S]*?<!-- /${endTag} -->`);
  if (!re.test(src)) {
    throw new Error(`Missing marker pair <!-- ${startTag} --> ... <!-- /${endTag} --> in index.html`);
  }
  return src.replace(re, `<!-- ${startTag} -->\n${payload}\n<!-- /${endTag} -->`);
}

if (html.includes('<!-- STORY-FIG-02 -->')) {
  html = replaceMarker(html, 'STORY-FIG-02', 'STORY-FIG-02', fig2Card);
  html = replaceMarker(html, 'STORY-FIG-03', 'STORY-FIG-03', fig3Card);
  html = replaceMarker(html, 'STORY-LAB-BAND', 'STORY-LAB-BAND', labBandHtml);
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('Generated assets/story/{fig2-impact.svg,fig3-scale.svg,lab-band.html} and injected all 3 markers into index.html.');
} else {
  console.log('Generated assets/story/{fig2-impact.svg,fig3-scale.svg,lab-band.html} (add markers to index.html then re-run to inject).');
}
