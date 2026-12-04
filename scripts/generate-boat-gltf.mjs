#!/usr/bin/env node
// Generates apps/web/public/models/boat.gltf — a mono-hull surface vessel
// for the Setup craft preview when FRAME_CLASS = Boat.
//
// Conventions: forward is -Z, up is +Y, span is X. Max dimension ~4 units.
// Re-run with `node scripts/generate-boat-gltf.mjs` after editing.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, '..', 'apps', 'web', 'public', 'models', 'boat.gltf')

const SEG = 24

// --- Geometry helpers ---

function addBox(positions, normals, indices, cx, cy, cz, hx, hy, hz) {
  const FACES = [
    { n: [1, 0, 0], c: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { n: [-1, 0, 0], c: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]] },
    { n: [0, 1, 0], c: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { n: [0, -1, 0], c: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { n: [0, 0, 1], c: [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]] },
    { n: [0, 0, -1], c: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] }
  ]
  for (const face of FACES) {
    const base = positions.length / 3
    for (const [sx, sy, sz] of face.c) {
      positions.push(cx + sx * hx, cy + sy * hy, cz + sz * hz)
      normals.push(...face.n)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
}

function addCylinderX(positions, normals, indices, rt, rb, halfLen, cx, cy, cz, seg = SEG) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2
    const a1 = ((i + 1) / seg) * Math.PI * 2
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0)
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1)
    const base = positions.length / 3
    positions.push(cx - halfLen, cy + cos0 * rt, cz + sin0 * rt)
    positions.push(cx - halfLen, cy + cos1 * rt, cz + sin1 * rt)
    positions.push(cx + halfLen, cy + cos1 * rb, cz + sin1 * rb)
    positions.push(cx + halfLen, cy + cos0 * rb, cz + sin0 * rb)
    normals.push(0, cos0, sin0, 0, cos1, sin1, 0, cos1, sin1, 0, cos0, sin0)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (const side of [-1, 1]) {
    const r = side === -1 ? rt : rb
    const xPos = cx + side * halfLen
    const nx = side
    const centerIdx = positions.length / 3
    positions.push(xPos, cy, cz)
    normals.push(nx, 0, 0)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      positions.push(xPos, cy + Math.cos(a) * r, cz + Math.sin(a) * r)
      normals.push(nx, 0, 0)
    }
    for (let i = 0; i < seg; i++) {
      const i0 = centerIdx + 1 + i
      const i1 = centerIdx + 1 + ((i + 1) % seg)
      if (side === -1) indices.push(centerIdx, i1, i0)
      else indices.push(centerIdx, i0, i1)
    }
  }
}

function addCylinderY(positions, normals, indices, rt, rb, halfLen, cx, cy, cz, seg = SEG) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2
    const a1 = ((i + 1) / seg) * Math.PI * 2
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0)
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1)
    const base = positions.length / 3
    positions.push(cx + cos0 * rt, cy + halfLen, cz + sin0 * rt)
    positions.push(cx + cos1 * rt, cy + halfLen, cz + sin1 * rt)
    positions.push(cx + cos1 * rb, cy - halfLen, cz + sin1 * rb)
    positions.push(cx + cos0 * rb, cy - halfLen, cz + sin0 * rb)
    normals.push(cos0, 0, sin0, cos1, 0, sin1, cos1, 0, sin1, cos0, 0, sin0)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (const side of [1, -1]) {
    const r = side === 1 ? rt : rb
    const yPos = cy + side * halfLen
    const ny = side
    const centerIdx = positions.length / 3
    positions.push(cx, yPos, cz)
    normals.push(0, ny, 0)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      positions.push(cx + Math.cos(a) * r, yPos, cz + Math.sin(a) * r)
      normals.push(0, ny, 0)
    }
    for (let i = 0; i < seg; i++) {
      const i0 = centerIdx + 1 + i
      const i1 = centerIdx + 1 + ((i + 1) % seg)
      if (side === 1) indices.push(centerIdx, i1, i0)
      else indices.push(centerIdx, i0, i1)
    }
  }
}

function addCylinderZ(positions, normals, indices, rt, rb, halfLen, cx, cy, cz, seg = SEG) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2
    const a1 = ((i + 1) / seg) * Math.PI * 2
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0)
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1)
    const base = positions.length / 3
    positions.push(cx + cos0 * rt, cy + sin0 * rt, cz - halfLen)
    positions.push(cx + cos1 * rt, cy + sin1 * rt, cz - halfLen)
    positions.push(cx + cos1 * rb, cy + sin1 * rb, cz + halfLen)
    positions.push(cx + cos0 * rb, cy + sin0 * rb, cz + halfLen)
    normals.push(cos0, sin0, 0, cos1, sin1, 0, cos1, sin1, 0, cos0, sin0, 0)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (const side of [-1, 1]) {
    const r = side === -1 ? rt : rb
    const zPos = cz + side * halfLen
    const nz = side
    const centerIdx = positions.length / 3
    positions.push(cx, cy, zPos)
    normals.push(0, 0, nz)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      positions.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, zPos)
      normals.push(0, 0, nz)
    }
    for (let i = 0; i < seg; i++) {
      const i0 = centerIdx + 1 + i
      const i1 = centerIdx + 1 + ((i + 1) % seg)
      if (side === -1) indices.push(centerIdx, i0, i1)
      else indices.push(centerIdx, i1, i0)
    }
  }
}

function addHemisphere(positions, normals, indices, r, cx, cy, cz, seg = 12) {
  const rings = Math.ceil(seg / 2)
  const ringVerts = []
  ringVerts.push([cx, cy, cz, 0, -1, 0])
  for (let ring = 1; ring <= rings; ring++) {
    const phi = (ring / rings) * (Math.PI / 2)
    const y = Math.sin(phi) * r
    const rr = Math.cos(phi) * r
    for (let s = 0; s < seg; s++) {
      const theta = (s / seg) * Math.PI * 2
      const x = Math.cos(theta) * rr
      const z = Math.sin(theta) * rr
      const len = Math.sqrt(x * x + y * y + z * z)
      ringVerts.push([cx + x, cy + y, cz + z, x / len, y / len, z / len])
    }
  }
  ringVerts.push([cx, cy + r, cz, 0, 1, 0])
  const baseIdx = positions.length / 3
  for (const [px, py, pz, nx, ny, nz] of ringVerts) {
    positions.push(px, py, pz)
    normals.push(nx, ny, nz)
  }
  for (let s = 0; s < seg; s++) {
    indices.push(baseIdx, baseIdx + 1 + ((s + 1) % seg), baseIdx + 1 + s)
  }
  for (let ring = 0; ring < rings - 1; ring++) {
    const r0 = baseIdx + 1 + ring * seg
    const r1 = r0 + seg
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg
      indices.push(r0 + s, r1 + s1, r1 + s)
      indices.push(r0 + s, r0 + s1, r1 + s1)
    }
  }
  const topIdx = baseIdx + ringVerts.length - 1
  const lastRing = baseIdx + 1 + (rings - 1) * seg
  for (let s = 0; s < seg; s++) {
    indices.push(topIdx, lastRing + s, lastRing + ((s + 1) % seg))
  }
}

// Trapezoidal prism along Z — bottom wider than top (hull cross-section).
function addTrapezoidZ(positions, normals, indices, cx, cy, cz, bottomHW, topHW, hy, hz) {
  const bw = bottomHW, tw = topHW
  const verts = [
    [cx - bw, cy - hy, cz - hz],
    [cx + bw, cy - hy, cz - hz],
    [cx + bw, cy - hy, cz + hz],
    [cx - bw, cy - hy, cz + hz],
    [cx - tw, cy + hy, cz - hz],
    [cx + tw, cy + hy, cz - hz],
    [cx + tw, cy + hy, cz + hz],
    [cx - tw, cy + hy, cz + hz],
  ]
  const slopeX = hy / Math.max(0.001, tw - bw)
  const sideLen = Math.sqrt(1 + slopeX * slopeX)
  const faces = [
    { vi: [0, 1, 2, 3], n: [0, -1, 0] },
    { vi: [4, 7, 6, 5], n: [0, 1, 0] },
    { vi: [0, 4, 5, 1], n: [0, 0, -1] },
    { vi: [2, 6, 7, 3], n: [0, 0, 1] },
    { vi: [0, 3, 7, 4], n: [-1 / sideLen, slopeX / sideLen, 0] },
    { vi: [1, 5, 6, 2], n: [1 / sideLen, slopeX / sideLen, 0] },
  ]
  for (const face of faces) {
    const base = positions.length / 3
    for (const vi of face.vi) {
      positions.push(...verts[vi])
      normals.push(...face.n)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
}

// --- Materials ---
const MATERIALS = [
  {
    name: 'hull',
    pbrMetallicRoughness: {
      baseColorFactor: [0.12, 0.14, 0.18, 1],
      metallicFactor: 0.3,
      roughnessFactor: 0.6
    }
  },
  {
    name: 'deck',
    pbrMetallicRoughness: {
      baseColorFactor: [0.35, 0.37, 0.40, 1],
      metallicFactor: 0.2,
      roughnessFactor: 0.5
    }
  },
  {
    name: 'electronics',
    pbrMetallicRoughness: {
      baseColorFactor: [0.08, 0.10, 0.14, 1],
      metallicFactor: 0.3,
      roughnessFactor: 0.4
    }
  },
  {
    name: 'accent',
    pbrMetallicRoughness: {
      baseColorFactor: [0.38, 0.85, 0.98, 1],
      metallicFactor: 0.12,
      roughnessFactor: 0.35
    }
  },
  {
    name: 'trim',
    pbrMetallicRoughness: {
      baseColorFactor: [0.85, 0.87, 0.90, 1],
      metallicFactor: 0.1,
      roughnessFactor: 0.4
    }
  }
]

// --- Build geometry ---

function buildPrimitive() {
  return { positions: [], normals: [], indices: [] }
}

const hull = buildPrimitive()
const deck = buildPrimitive()
const electronics = buildPrimitive()
const accent = buildPrimitive()
const trim = buildPrimitive()

// ============================================================
// LAYOUT CONSTANTS
// ============================================================
const HULL_LENGTH = 3.40
const HULL_HALF_L = HULL_LENGTH / 2
const HULL_BEAM = 1.10        // half-width at widest point
const HULL_DEPTH = 0.36       // depth below waterline (Y=0)
const DECK_Y = 0.06           // deck surface Y
const FREEBOARD = 0.22        // gunwale height above deck

// ============================================================
// HULL — V-bottom mono-hull
// ============================================================

// Main hull body: trapezoidal cross-section (wider at top, keel at bottom)
// Split into sections along Z for a tapered bow and squared stern

// Mid-hull (widest section)
addTrapezoidZ(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH / 2, 0, 0.12, HULL_BEAM, HULL_DEPTH / 2, HULL_HALF_L * 0.5)

// Bow taper (front, narrower)
addTrapezoidZ(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH / 2, -HULL_HALF_L * 0.75, 0.06, HULL_BEAM * 0.55, HULL_DEPTH / 2, HULL_HALF_L * 0.25)

// Bow tip
addTrapezoidZ(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH * 0.35, -HULL_HALF_L * 0.95, 0.03, HULL_BEAM * 0.18, HULL_DEPTH * 0.3, HULL_HALF_L * 0.08)

// Stern section (slightly narrower than mid)
addTrapezoidZ(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH / 2, HULL_HALF_L * 0.65, 0.10, HULL_BEAM * 0.90, HULL_DEPTH / 2, HULL_HALF_L * 0.35)

// Transom (flat stern face)
addBox(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH * 0.25, HULL_HALF_L, HULL_BEAM * 0.85, HULL_DEPTH * 0.38, 0.03)

// Keel strip (reinforcement along the bottom center)
addBox(hull.positions, hull.normals, hull.indices,
  0, -HULL_DEPTH, 0, 0.03, 0.02, HULL_HALF_L * 0.85)

// ============================================================
// DECK
// ============================================================

// Main deck plate
addBox(deck.positions, deck.normals, deck.indices,
  0, DECK_Y, -0.10, HULL_BEAM * 0.92, 0.03, HULL_HALF_L * 0.72)

// Foredeck (slightly raised)
addBox(deck.positions, deck.normals, deck.indices,
  0, DECK_Y + 0.02, -HULL_HALF_L * 0.55, HULL_BEAM * 0.55, 0.03, HULL_HALF_L * 0.22)

// ============================================================
// GUNWALES (hull sides above waterline)
// ============================================================
for (const xSign of [-1, 1]) {
  // Side gunwale rail
  addBox(trim.positions, trim.normals, trim.indices,
    xSign * HULL_BEAM * 0.94, DECK_Y + FREEBOARD / 2, -0.10,
    0.04, FREEBOARD / 2, HULL_HALF_L * 0.72)

  // Bow gunwale taper
  addBox(trim.positions, trim.normals, trim.indices,
    xSign * HULL_BEAM * 0.52, DECK_Y + FREEBOARD * 0.4, -HULL_HALF_L * 0.72,
    0.03, FREEBOARD * 0.35, HULL_HALF_L * 0.12)

  // Rub rail (accent strip along the waterline)
  addBox(accent.positions, accent.normals, accent.indices,
    xSign * HULL_BEAM * 0.98, 0.0, -0.05,
    0.02, 0.03, HULL_HALF_L * 0.65)
}

// Stern transom rail
addBox(trim.positions, trim.normals, trim.indices,
  0, DECK_Y + FREEBOARD / 2, HULL_HALF_L * 0.62,
  HULL_BEAM * 0.88, FREEBOARD / 2, 0.03)

// ============================================================
// CABIN / WINDSHIELD
// ============================================================

// Center console / small cabin
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, DECK_Y + 0.18, -0.30, 0.30, 0.14, 0.28)

// Windshield (angled slightly, simplified as a thin tilted box)
addBox(accent.positions, accent.normals, accent.indices,
  0, DECK_Y + 0.34, -0.52, 0.28, 0.10, 0.02)

// Console top / instrument panel
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, DECK_Y + 0.32, -0.30, 0.26, 0.02, 0.20)

// ============================================================
// ELECTRONICS BAY (aft deck equipment)
// ============================================================
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, DECK_Y + 0.10, 0.30, 0.34, 0.08, 0.30)

// Battery box
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, DECK_Y + 0.06, 0.08, 0.20, 0.04, 0.16)

// Telemetry radio
addBox(electronics.positions, electronics.normals, electronics.indices,
  0.22, DECK_Y + 0.08, 0.20, 0.06, 0.04, 0.08)

// ============================================================
// OUTBOARD MOTOR (stern)
// ============================================================

// Motor housing
addBox(hull.positions, hull.normals, hull.indices,
  0, -0.10, HULL_HALF_L + 0.08, 0.10, 0.14, 0.08)

// Motor shaft (vertical)
addCylinderY(hull.positions, hull.normals, hull.indices,
  0.03, 0.03, 0.18, 0, -0.28, HULL_HALF_L + 0.08, 10)

// Propeller hub
addCylinderZ(hull.positions, hull.normals, hull.indices,
  0.05, 0.05, 0.04, 0, -0.44, HULL_HALF_L + 0.08, 10)

// Prop blades (simplified as thin boxes)
for (let i = 0; i < 3; i++) {
  const angle = (i / 3) * Math.PI * 2
  const bx = Math.cos(angle) * 0.10
  const by = Math.sin(angle) * 0.10
  addBox(accent.positions, accent.normals, accent.indices,
    bx, -0.44 + by, HULL_HALF_L + 0.08, 0.02, 0.06, 0.01)
}

// Motor cowling (top cover)
addBox(hull.positions, hull.normals, hull.indices,
  0, 0.08, HULL_HALF_L + 0.08, 0.08, 0.06, 0.06)

// Tilt bracket
addBox(hull.positions, hull.normals, hull.indices,
  0, 0.0, HULL_HALF_L - 0.02, 0.04, 0.10, 0.04)

// ============================================================
// GPS MAST + DOME
// ============================================================
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.02, 0.02, 0.22, 0, DECK_Y + 0.36, 0.10, 8)

addHemisphere(accent.positions, accent.normals, accent.indices,
  0.08, 0, DECK_Y + 0.58, 0.10, 10)

// ============================================================
// DETAIL — cleats, bow eye, antenna
// ============================================================

// Bow eye (small ring at the bow tip)
addBox(accent.positions, accent.normals, accent.indices,
  0, 0.0, -HULL_HALF_L * 0.96, 0.03, 0.03, 0.02)

// Deck cleats (port and starboard)
for (const xSign of [-1, 1]) {
  addBox(trim.positions, trim.normals, trim.indices,
    xSign * 0.40, DECK_Y + 0.04, 0.50, 0.02, 0.02, 0.06)
  addBox(trim.positions, trim.normals, trim.indices,
    xSign * 0.40, DECK_Y + 0.04, -0.80, 0.02, 0.02, 0.06)
}

// Radio antenna (rear)
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.01, 0.006, 0.28, 0.30, DECK_Y + 0.30, 0.50, 6)

// Navigation lights
for (const xSign of [-1, 1]) {
  addBox(accent.positions, accent.normals, accent.indices,
    xSign * HULL_BEAM * 0.90, DECK_Y + FREEBOARD + 0.02, -0.60,
    0.02, 0.02, 0.02)
}

// ============================================================
// PACK INTO GLTF
// ============================================================

const primitiveData = [
  { geo: hull, material: 0 },
  { geo: deck, material: 1 },
  { geo: electronics, material: 2 },
  { geo: accent, material: 3 },
  { geo: trim, material: 4 }
]

let totalBufferSize = 0
const meshPrimitives = []
const accessors = []
const bufferViews = []

for (const { geo, material } of primitiveData) {
  if (geo.positions.length === 0) continue

  const posArray = new Float32Array(geo.positions)
  const normArray = new Float32Array(geo.normals)
  const idxArray = geo.positions.length / 3 > 65535
    ? new Uint32Array(geo.indices)
    : new Uint16Array(geo.indices)

  const posBytes = posArray.byteLength
  const normBytes = normArray.byteLength
  const idxBytes = idxArray.byteLength

  const posOffset = totalBufferSize
  const normOffset = posOffset + posBytes
  const idxOffset = normOffset + normBytes
  const idxOffsetAligned = Math.ceil(idxOffset / 4) * 4

  const posMin = [Infinity, Infinity, Infinity]
  const posMax = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < posArray.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      posMin[a] = Math.min(posMin[a], posArray[i + a])
      posMax[a] = Math.max(posMax[a], posArray[i + a])
    }
  }

  const posViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset: posOffset, byteLength: posBytes, target: 34962 })
  const normViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset: normOffset, byteLength: normBytes, target: 34962 })
  const idxViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset: idxOffsetAligned, byteLength: idxBytes, target: 34963 })

  const posAccIdx = accessors.length
  accessors.push({
    bufferView: posViewIdx, componentType: 5126,
    count: posArray.length / 3, type: 'VEC3', min: posMin, max: posMax
  })
  const normAccIdx = accessors.length
  accessors.push({
    bufferView: normViewIdx, componentType: 5126,
    count: normArray.length / 3, type: 'VEC3'
  })
  const idxAccIdx = accessors.length
  accessors.push({
    bufferView: idxViewIdx,
    componentType: idxArray instanceof Uint32Array ? 5125 : 5123,
    count: idxArray.length, type: 'SCALAR'
  })

  meshPrimitives.push({
    attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
    indices: idxAccIdx, material
  })

  totalBufferSize = idxOffsetAligned + idxBytes
  totalBufferSize = Math.ceil(totalBufferSize / 4) * 4
}

const finalBuffer = Buffer.alloc(totalBufferSize)
let writeOffset = 0
for (const { geo } of primitiveData) {
  if (geo.positions.length === 0) continue
  const posArray = new Float32Array(geo.positions)
  const normArray = new Float32Array(geo.normals)
  const idxArray = geo.positions.length / 3 > 65535
    ? new Uint32Array(geo.indices)
    : new Uint16Array(geo.indices)
  Buffer.from(posArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += posArray.byteLength
  Buffer.from(normArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += normArray.byteLength
  writeOffset = Math.ceil(writeOffset / 4) * 4
  Buffer.from(idxArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += idxArray.byteLength
  writeOffset = Math.ceil(writeOffset / 4) * 4
}

const gltf = {
  asset: { version: '2.0', generator: 'arduconfigurator scripts/generate-boat-gltf.mjs' },
  scene: 0,
  scenes: [{ name: 'Scene', nodes: [0] }],
  nodes: [{ name: 'boat', mesh: 0 }],
  meshes: [{ name: 'boat', primitives: meshPrimitives }],
  materials: MATERIALS,
  accessors,
  bufferViews,
  buffers: [{
    byteLength: totalBufferSize,
    uri: `data:application/octet-stream;base64,${finalBuffer.toString('base64')}`
  }]
}

writeFileSync(outPath, `${JSON.stringify(gltf, null, 2)}\n`)

const totalVerts = primitiveData.reduce((s, p) => s + p.geo.positions.length / 3, 0)
const totalIdx = primitiveData.reduce((s, p) => s + p.geo.indices.length, 0)
process.stdout.write(
  `wrote ${outPath} (${totalVerts} verts, ${totalIdx} indices, ${totalBufferSize} buffer bytes, ${MATERIALS.length} materials)\n`
)
