#!/usr/bin/env node
// Generates apps/web/public/models/rover.gltf — a detailed, self-authored
// ground-rover model for the Setup craft preview.
//
// The other models in that folder are copied from Betaflight Configurator
// (GPL-3.0, multirotors only). ArduRover has no rover there, so this emits
// a real glTF 2.0 asset with cylindrical wheels, multi-material PBR, and
// shaped chassis from a deterministic script rather than vendoring an opaque
// binary. Re-run with `node scripts/generate-rover-gltf.mjs` after editing.
//
// Conventions match the procedural craft models: forward is -Z, up is +Y,
// span is X, and the asset is sized so the preview's fixed "betaflight"
// scale (x16.5) frames it like the copters (max dimension ~= 4 units).

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, '..', 'apps', 'web', 'public', 'models', 'rover.gltf')

// --- Geometry helpers ---

const SEG = 20 // segments for cylinders/spheres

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

// Cylinder along X axis (axle direction for wheels).
// radiusTop, radiusBottom, halfLength, centerX/Y/Z, segments
function addCylinderX(positions, normals, indices, rt, rb, halfLen, cx, cy, cz, seg = SEG) {
  // Side faces
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2
    const a1 = ((i + 1) / seg) * Math.PI * 2
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0)
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1)

    const base = positions.length / 3
    // 4 verts per quad: top-left, top-right, bottom-right, bottom-left
    // "top" = -X side, "bottom" = +X side for our X-axis cylinder
    positions.push(cx - halfLen, cy + cos0 * rt, cz + sin0 * rt)
    positions.push(cx - halfLen, cy + cos1 * rt, cz + sin1 * rt)
    positions.push(cx + halfLen, cy + cos1 * rb, cz + sin1 * rb)
    positions.push(cx + halfLen, cy + cos0 * rb, cz + sin0 * rb)

    // Approximate normals (radial, ignoring taper for simplicity)
    const ny0 = cos0, nz0 = sin0
    const ny1 = cos1, nz1 = sin1
    normals.push(0, ny0, nz0, 0, ny1, nz1, 0, ny1, nz1, 0, ny0, nz0)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  // End caps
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
      if (side === -1) {
        indices.push(centerIdx, i1, i0)
      } else {
        indices.push(centerIdx, i0, i1)
      }
    }
  }
}

// Cylinder along Y axis (vertical).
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
      if (side === 1) {
        indices.push(centerIdx, i1, i0)
      } else {
        indices.push(centerIdx, i0, i1)
      }
    }
  }
}

// Hemisphere (half sphere) sitting on Y, dome facing up.
function addHemisphere(positions, normals, indices, r, cx, cy, cz, seg = 12) {
  const rings = Math.ceil(seg / 2)
  // Build ring verts
  const ringVerts = []
  // Bottom center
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
  // Top pole
  ringVerts.push([cx, cy + r, cz, 0, 1, 0])

  const baseIdx = positions.length / 3
  for (const [px, py, pz, nx, ny, nz] of ringVerts) {
    positions.push(px, py, pz)
    normals.push(nx, ny, nz)
  }

  // Bottom fan
  for (let s = 0; s < seg; s++) {
    indices.push(baseIdx, baseIdx + 1 + ((s + 1) % seg), baseIdx + 1 + s)
  }
  // Ring strips
  for (let ring = 0; ring < rings - 1; ring++) {
    const r0 = baseIdx + 1 + ring * seg
    const r1 = r0 + seg
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg
      indices.push(r0 + s, r1 + s1, r1 + s)
      indices.push(r0 + s, r0 + s1, r1 + s1)
    }
  }
  // Top fan
  const topIdx = baseIdx + ringVerts.length - 1
  const lastRing = baseIdx + 1 + (rings - 1) * seg
  for (let s = 0; s < seg; s++) {
    indices.push(topIdx, lastRing + s, lastRing + ((s + 1) % seg))
  }
}

// --- Materials ---
const MATERIALS = [
  {
    name: 'chassis',
    pbrMetallicRoughness: {
      baseColorFactor: [0.52, 0.56, 0.62, 1],
      metallicFactor: 0.35,
      roughnessFactor: 0.45
    }
  },
  {
    name: 'tire',
    pbrMetallicRoughness: {
      baseColorFactor: [0.12, 0.12, 0.13, 1],
      metallicFactor: 0.05,
      roughnessFactor: 0.85
    }
  },
  {
    name: 'electronics',
    pbrMetallicRoughness: {
      baseColorFactor: [0.1, 0.13, 0.18, 1],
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
    name: 'hub',
    pbrMetallicRoughness: {
      baseColorFactor: [0.72, 0.74, 0.78, 1],
      metallicFactor: 0.6,
      roughnessFactor: 0.3
    }
  }
]

// --- Build geometry per material ---

function buildPrimitive() {
  return { positions: [], normals: [], indices: [] }
}

const chassis = buildPrimitive()
const tire = buildPrimitive()
const electronics = buildPrimitive()
const accent = buildPrimitive()
const hub = buildPrimitive()

// == Chassis body — main plate, slightly tapered at the front
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.06, 0.1, 0.60, 0.16, 1.70) // main chassis plate
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.06, -1.50, 0.50, 0.12, 0.30) // front taper/nose

// == Undercarriage/skid plate
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, -0.14, 0, 0.52, 0.04, 1.60) // belly skid

// == Front bumper / skid plate
addBox(accent.positions, accent.normals, accent.indices,
  0, 0.0, -1.78, 0.46, 0.10, 0.06) // front bumper bar
addBox(accent.positions, accent.normals, accent.indices,
  -0.42, 0.0, -1.60, 0.06, 0.10, 0.22) // left bumper wing
addBox(accent.positions, accent.normals, accent.indices,
  0.42, 0.0, -1.60, 0.06, 0.10, 0.22) // right bumper wing

// == Rear diff housing
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, -0.06, 1.45, 0.30, 0.10, 0.20) // rear axle housing

// == Electronics deck
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, 0.28, -0.15, 0.44, 0.06, 0.75) // main electronics tray
// Raised edges (tray walls)
addBox(electronics.positions, electronics.normals, electronics.indices,
  -0.44, 0.36, -0.15, 0.02, 0.04, 0.75) // left tray wall
addBox(electronics.positions, electronics.normals, electronics.indices,
  0.44, 0.36, -0.15, 0.02, 0.04, 0.75) // right tray wall
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, 0.36, -0.90, 0.44, 0.04, 0.02) // front tray wall
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, 0.36, 0.60, 0.44, 0.04, 0.02) // rear tray wall

// == Autopilot box (on the deck)
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, 0.38, -0.10, 0.18, 0.04, 0.22) // flight controller box

// == Battery box (rear of deck)
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, 0.28, 0.80, 0.34, 0.10, 0.40) // battery compartment

// == Rollbar / cage frame
addBox(chassis.positions, chassis.normals, chassis.indices,
  -0.50, 0.30, 0.65, 0.03, 0.22, 0.03) // left rear upright
addBox(chassis.positions, chassis.normals, chassis.indices,
  0.50, 0.30, 0.65, 0.03, 0.22, 0.03) // right rear upright
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.50, 0.65, 0.50, 0.03, 0.03) // top cross bar
addBox(chassis.positions, chassis.normals, chassis.indices,
  -0.50, 0.30, -0.70, 0.03, 0.22, 0.03) // left front upright
addBox(chassis.positions, chassis.normals, chassis.indices,
  0.50, 0.30, -0.70, 0.03, 0.22, 0.03) // right front upright
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.50, -0.70, 0.50, 0.03, 0.03) // front top cross bar
// Longitudinal rails connecting front and rear
addBox(chassis.positions, chassis.normals, chassis.indices,
  -0.50, 0.50, -0.025, 0.03, 0.03, 0.70) // left top rail
addBox(chassis.positions, chassis.normals, chassis.indices,
  0.50, 0.50, -0.025, 0.03, 0.03, 0.70) // right top rail

// == GPS mast + dome
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.03, 0.03, 0.22, 0, 0.72, 0.05, 10) // mast pole
addHemisphere(accent.positions, accent.normals, accent.indices,
  0.10, 0, 0.94, 0.05, 10) // GPS dome

// == Headlights (small accent cylinders on the front face)
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.05, 0.05, 0.015, -0.28, 0.08, -1.80, 8) // left headlight
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.05, 0.05, 0.015, 0.28, 0.08, -1.80, 8) // right headlight

// == Tail lights
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.04, 0.04, 0.015, -0.36, 0.14, 1.82, 8) // left tail
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.04, 0.04, 0.015, 0.36, 0.14, 1.82, 8) // right tail

// == Suspension arms (connecting chassis to wheel positions)
for (const xSign of [-1, 1]) {
  for (const zPos of [-1.40, 1.40]) {
    addBox(chassis.positions, chassis.normals, chassis.indices,
      xSign * 0.68, -0.04, zPos, 0.14, 0.03, 0.08)
  }
}

// == Wheels (4x cylindrical tires with hub caps)
const WHEEL_POSITIONS = [
  [-0.86, -0.02, -1.40], // front-left
  [0.86, -0.02, -1.40],  // front-right
  [-0.86, -0.02, 1.40],  // rear-left
  [0.86, -0.02, 1.40]    // rear-right
]

for (const [wx, wy, wz] of WHEEL_POSITIONS) {
  // Tire (outer cylinder)
  addCylinderX(tire.positions, tire.normals, tire.indices,
    0.38, 0.38, 0.14, wx, wy, wz, SEG)
  // Hub (inner, slightly smaller radius, same width — visible as a lighter disc)
  addCylinderX(hub.positions, hub.normals, hub.indices,
    0.22, 0.22, 0.15, wx, wy, wz, SEG)
}

// --- Pack into glTF ---

const primitiveData = [
  { geo: chassis, material: 0 },
  { geo: tire, material: 1 },
  { geo: electronics, material: 2 },
  { geo: accent, material: 3 },
  { geo: hub, material: 4 }
]

// Merge everything into a single buffer with separate buffer views per primitive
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

  // Align to 4 bytes
  const posOffset = totalBufferSize
  const normOffset = posOffset + posBytes
  const idxOffset = normOffset + normBytes
  // Pad index offset to 4-byte boundary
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
    bufferView: posViewIdx,
    componentType: 5126,
    count: posArray.length / 3,
    type: 'VEC3',
    min: posMin,
    max: posMax
  })
  const normAccIdx = accessors.length
  accessors.push({
    bufferView: normViewIdx,
    componentType: 5126,
    count: normArray.length / 3,
    type: 'VEC3'
  })
  const idxAccIdx = accessors.length
  accessors.push({
    bufferView: idxViewIdx,
    componentType: idxArray instanceof Uint32Array ? 5125 : 5123,
    count: idxArray.length,
    type: 'SCALAR'
  })

  meshPrimitives.push({
    attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
    indices: idxAccIdx,
    material
  })

  totalBufferSize = idxOffsetAligned + idxBytes
  // Align end to 4 bytes for next primitive
  totalBufferSize = Math.ceil(totalBufferSize / 4) * 4
}

// Write all data into a single buffer
const finalBuffer = Buffer.alloc(totalBufferSize)

let writeOffset = 0
for (const { geo } of primitiveData) {
  if (geo.positions.length === 0) continue

  const posArray = new Float32Array(geo.positions)
  const normArray = new Float32Array(geo.normals)
  const idxArray = geo.positions.length / 3 > 65535
    ? new Uint32Array(geo.indices)
    : new Uint16Array(geo.indices)

  const posBytes = posArray.byteLength
  const normBytes = normArray.byteLength
  const idxBytes = idxArray.byteLength

  Buffer.from(posArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += posBytes
  Buffer.from(normArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += normBytes
  // Align to 4 bytes
  writeOffset = Math.ceil(writeOffset / 4) * 4
  Buffer.from(idxArray.buffer).copy(finalBuffer, writeOffset)
  writeOffset += idxBytes
  writeOffset = Math.ceil(writeOffset / 4) * 4
}

const gltf = {
  asset: { version: '2.0', generator: 'arduconfigurator scripts/generate-rover-gltf.mjs' },
  scene: 0,
  scenes: [{ name: 'Scene', nodes: [0] }],
  nodes: [{ name: 'rover', mesh: 0 }],
  meshes: [{ name: 'rover', primitives: meshPrimitives }],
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
