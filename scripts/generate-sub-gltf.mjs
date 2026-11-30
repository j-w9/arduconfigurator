#!/usr/bin/env node
// Generates apps/web/public/models/sub.gltf — a detailed, self-authored
// underwater-ROV model (BlueROV2-style) for the Setup craft preview.
//
// The other models in that folder are copied from Betaflight Configurator
// (GPL-3.0, multirotors only). ArduSub has no ROV there, so this emits a
// real glTF 2.0 asset with proper cylinder/sphere geometry and multiple
// materials from a deterministic script rather than vendoring an opaque
// binary. Re-run with `node scripts/generate-sub-gltf.mjs` after editing.
//
// Conventions match the procedural craft models: forward is -Z, up is +Y,
// span is X, and the asset is sized so the preview's fixed "betaflight"
// scale (x16.5) frames it like the copters (max dimension ~= 4 units).

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, '..', 'apps', 'web', 'public', 'models', 'sub.gltf')

// --- Geometry helpers ---

const SEG = 20 // segments for cylinders/spheres

// Generate a cylinder along the Y axis: center at origin, radius r, height h.
// Returns { positions, normals, indices }.
function cylinder(r, h, segments = SEG) {
  const positions = []
  const normals = []
  const indices = []
  const halfH = h / 2

  // Side vertices: two rings (bottom, top)
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring === 0 ? -halfH : halfH
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2
      const nx = Math.cos(theta)
      const nz = Math.sin(theta)
      positions.push(nx * r, y, nz * r)
      normals.push(nx, 0, nz)
    }
  }
  // Side indices
  for (let i = 0; i < segments; i++) {
    const a = i, b = i + 1
    const c = i + segments + 1, d = i + segments + 2
    indices.push(a, c, b, b, c, d)
  }

  // Top cap
  const topCenter = positions.length / 3
  positions.push(0, halfH, 0)
  normals.push(0, 1, 0)
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    positions.push(Math.cos(theta) * r, halfH, Math.sin(theta) * r)
    normals.push(0, 1, 0)
  }
  for (let i = 0; i < segments; i++) {
    indices.push(topCenter, topCenter + 1 + i, topCenter + 2 + i)
  }

  // Bottom cap
  const botCenter = positions.length / 3
  positions.push(0, -halfH, 0)
  normals.push(0, -1, 0)
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    positions.push(Math.cos(theta) * r, -halfH, Math.sin(theta) * r)
    normals.push(0, -1, 0)
  }
  for (let i = 0; i < segments; i++) {
    indices.push(botCenter, botCenter + 2 + i, botCenter + 1 + i)
  }

  return { positions, normals, indices }
}

// Generate a hemisphere (top half of a sphere) at origin, radius r.
function hemisphere(r, segments = SEG, rings = Math.ceil(SEG / 2)) {
  const positions = []
  const normals = []
  const indices = []

  for (let lat = 0; lat <= rings; lat++) {
    const phi = (lat / rings) * (Math.PI / 2) // 0 to pi/2
    const sinP = Math.sin(phi)
    const cosP = Math.cos(phi)
    for (let lon = 0; lon <= segments; lon++) {
      const theta = (lon / segments) * Math.PI * 2
      const nx = cosP * Math.cos(theta)
      const ny = sinP
      const nz = cosP * Math.sin(theta)
      positions.push(nx * r, ny * r, nz * r)
      normals.push(nx, ny, nz)
    }
  }
  for (let lat = 0; lat < rings; lat++) {
    for (let lon = 0; lon < segments; lon++) {
      const a = lat * (segments + 1) + lon
      const b = a + 1
      const c = a + segments + 1
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  return { positions, normals, indices }
}

// Generate a sphere segment (dome/viewport) — front-facing dome.
function sphereSegment(r, segments = 12, maxPhi = Math.PI / 3) {
  const positions = []
  const normals = []
  const indices = []
  const rings = Math.ceil(segments / 2)

  for (let lat = 0; lat <= rings; lat++) {
    const phi = (lat / rings) * maxPhi
    const sinP = Math.sin(phi)
    const cosP = Math.cos(phi)
    for (let lon = 0; lon <= segments; lon++) {
      const theta = (lon / segments) * Math.PI * 2
      const nx = sinP * Math.cos(theta)
      const ny = sinP * Math.sin(theta)
      const nz = -cosP // forward = -Z
      positions.push(nx * r, ny * r, nz * r)
      normals.push(nx, ny, nz)
    }
  }
  for (let lat = 0; lat < rings; lat++) {
    for (let lon = 0; lon < segments; lon++) {
      const a = lat * (segments + 1) + lon
      const b = a + 1
      const c = a + segments + 1
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  return { positions, normals, indices }
}

// A box (for frame cross-members, etc.)
function box(hw, hh, hd) {
  const FACES = [
    { n: [1, 0, 0], c: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { n: [-1, 0, 0], c: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]] },
    { n: [0, 1, 0], c: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { n: [0, -1, 0], c: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { n: [0, 0, 1], c: [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]] },
    { n: [0, 0, -1], c: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] }
  ]
  const positions = []
  const normals = []
  const indices = []
  for (const face of FACES) {
    const base = positions.length / 3
    for (const [sx, sy, sz] of face.c) {
      positions.push(sx * hw, sy * hh, sz * hd)
      normals.push(...face.n)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return { positions, normals, indices }
}

// Offset geometry positions by (dx, dy, dz)
function translate(geo, dx, dy, dz) {
  for (let i = 0; i < geo.positions.length; i += 3) {
    geo.positions[i] += dx
    geo.positions[i + 1] += dy
    geo.positions[i + 2] += dz
  }
  return geo
}

// Rotate geometry around X axis by angle (radians)
function rotateX(geo, angle) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  for (let i = 0; i < geo.positions.length; i += 3) {
    const y = geo.positions[i + 1]
    const z = geo.positions[i + 2]
    geo.positions[i + 1] = y * c - z * s
    geo.positions[i + 2] = y * s + z * c
    const ny = geo.normals[i + 1]
    const nz = geo.normals[i + 2]
    geo.normals[i + 1] = ny * c - nz * s
    geo.normals[i + 2] = ny * s + nz * c
  }
  return geo
}

// Rotate geometry around Y axis
function rotateY(geo, angle) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  for (let i = 0; i < geo.positions.length; i += 3) {
    const x = geo.positions[i]
    const z = geo.positions[i + 2]
    geo.positions[i] = x * c + z * s
    geo.positions[i + 2] = -x * s + z * c
    const nx = geo.normals[i]
    const nz = geo.normals[i + 2]
    geo.normals[i] = nx * c + nz * s
    geo.normals[i + 2] = -nx * s + nz * c
  }
  return geo
}

// Merge multiple geometries into one
function merge(geos) {
  const positions = []
  const normals = []
  const indices = []
  for (const geo of geos) {
    const base = positions.length / 3
    positions.push(...geo.positions)
    normals.push(...geo.normals)
    for (const idx of geo.indices) indices.push(idx + base)
  }
  return { positions, normals, indices }
}

// --- Build the ROV ---

// Materials (indices used by mesh primitives):
// 0 = pressure hull (blue-grey aluminium tube)
// 1 = buoyancy foam (bright blue-white foam)
// 2 = frame structure (dark grey anodised aluminium)
// 3 = thruster accent (orange/accent thruster housing)
// 4 = viewport/dome (dark translucent)
// 5 = LED lights (bright warm white)

const MATERIALS = [
  {
    name: 'hull',
    pbrMetallicRoughness: {
      baseColorFactor: [0.52, 0.58, 0.68, 1],
      metallicFactor: 0.45,
      roughnessFactor: 0.38
    }
  },
  {
    name: 'foam',
    pbrMetallicRoughness: {
      baseColorFactor: [0.3, 0.6, 0.85, 1],
      metallicFactor: 0.0,
      roughnessFactor: 0.85
    }
  },
  {
    name: 'frame',
    pbrMetallicRoughness: {
      baseColorFactor: [0.15, 0.17, 0.22, 1],
      metallicFactor: 0.5,
      roughnessFactor: 0.35
    }
  },
  {
    name: 'thruster',
    pbrMetallicRoughness: {
      baseColorFactor: [0.85, 0.45, 0.15, 1],
      metallicFactor: 0.3,
      roughnessFactor: 0.42
    }
  },
  {
    name: 'viewport',
    pbrMetallicRoughness: {
      baseColorFactor: [0.08, 0.1, 0.14, 0.9],
      metallicFactor: 0.6,
      roughnessFactor: 0.12
    }
  },
  {
    name: 'led',
    pbrMetallicRoughness: {
      baseColorFactor: [1.0, 0.95, 0.7, 1],
      metallicFactor: 0.0,
      roughnessFactor: 0.1
    },
    emissiveFactor: [0.8, 0.75, 0.5]
  }
]

// Collect geometry per material: materialGeos[matIndex] = [geo, geo, ...]
const materialGeos = MATERIALS.map(() => [])

// 1. Pressure hull — cylinder along Z axis (rotated from Y-axis cylinder)
const hullCyl = rotateX(cylinder(0.4, 2.8, SEG), Math.PI / 2)
materialGeos[0].push(hullCyl)

// Hull end caps — hemispheres at each end
const frontCap = translate(rotateX(hemisphere(0.4, SEG, 8), -Math.PI / 2), 0, 0, -1.4)
materialGeos[0].push(frontCap)
const rearCap = translate(rotateX(hemisphere(0.4, SEG, 8), Math.PI / 2), 0, 0, 1.4)
materialGeos[0].push(rearCap)

// 2. Buoyancy foam — rounded box-like shape on top (wider, flatter cylinder)
const foam = rotateX(cylinder(0.72, 0.28, SEG), 0) // flat disc
translate(foam, 0, 0.58, -0.05)
materialGeos[1].push(foam)
// Taper front/back with two smaller discs
const foamFront = rotateX(cylinder(0.55, 0.24, SEG), 0)
translate(foamFront, 0, 0.56, -0.9)
materialGeos[1].push(foamFront)
const foamRear = rotateX(cylinder(0.6, 0.24, SEG), 0)
translate(foamRear, 0, 0.56, 0.75)
materialGeos[1].push(foamRear)

// 3. Frame structure
// Longitudinal rails (tubes along Z)
for (const sx of [-1, 1]) {
  const rail = rotateX(cylinder(0.045, 2.9, 10), Math.PI / 2)
  translate(rail, sx * 0.72, -0.08, 0)
  materialGeos[2].push(rail)
}
// Vertical struts connecting rails to hull (4 corners)
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    const strut = cylinder(0.035, 0.52, 8)
    translate(strut, sx * 0.72, -0.08, sz * 1.0)
    materialGeos[2].push(strut)
  }
}
// Cross-members (horizontal bars connecting left/right rails)
for (const z of [-1.2, 0, 1.2]) {
  const cross = rotateX(cylinder(0.035, 1.44, 8), 0)
  rotateY(cross, 0) // already along Y, need along X
  // Actually: cylinder is along Y. We need along X. Rotate around Z by 90°.
  // Easier: use a box for cross-members
  const crossBox = box(0.72, 0.035, 0.035)
  translate(crossBox, 0, -0.33, z)
  materialGeos[2].push(crossBox)
}
// Bottom plate (thin slab connecting the lower frame)
const bottomPlate = box(0.68, 0.02, 1.35)
translate(bottomPlate, 0, -0.35, 0)
materialGeos[2].push(bottomPlate)

// 4. Thrusters — cylindrical pods
// Rear horizontal thrusters (rear-left, rear-right) — angled slightly inward
for (const sx of [-1, 1]) {
  const thruster = rotateX(cylinder(0.14, 0.55, 12), Math.PI / 2)
  rotateY(thruster, sx * 0.25) // slight inward angle
  translate(thruster, sx * 0.66, -0.08, 1.4)
  materialGeos[3].push(thruster)
  // Nozzle ring
  const nozzle = rotateX(cylinder(0.16, 0.06, 12), Math.PI / 2)
  translate(nozzle, sx * 0.66, -0.08, 1.68)
  materialGeos[2].push(nozzle)
}
// Forward horizontal vectored thrusters (angled outward at ~45°)
for (const sx of [-1, 1]) {
  const thruster = rotateX(cylinder(0.14, 0.55, 12), Math.PI / 2)
  rotateY(thruster, sx * -0.6) // angled outward
  translate(thruster, sx * 0.85, -0.04, -0.7)
  materialGeos[3].push(thruster)
  // Nozzle ring
  const nozzle = rotateX(cylinder(0.16, 0.06, 12), Math.PI / 2)
  rotateY(nozzle, sx * -0.6)
  translate(nozzle, sx * 0.85, -0.04, -0.98)
  materialGeos[2].push(nozzle)
}
// Vertical thrusters (top-mounted, pointing up)
for (const sx of [-1, 1]) {
  const thruster = cylinder(0.13, 0.4, 12) // already along Y
  translate(thruster, sx * 0.38, 0.4, 0.15)
  materialGeos[3].push(thruster)
  // Duct ring
  const duct = cylinder(0.15, 0.06, 12)
  translate(duct, sx * 0.38, 0.62, 0.15)
  materialGeos[2].push(duct)
}

// 5. Front viewport dome
const dome = sphereSegment(0.32, 14, Math.PI / 2.5)
translate(dome, 0, 0.05, -1.65)
materialGeos[4].push(dome)

// 6. LED lights (small spheres flanking the dome)
for (const sx of [-1, 1]) {
  const led = hemisphere(0.06, 8, 4)
  rotateX(led, -Math.PI / 2) // face forward
  translate(led, sx * 0.28, 0.12, -1.6)
  materialGeos[5].push(led)
}

// --- Pack into glTF ---

// Merge geometry per material and build buffer data
const primitives = []
let globalPositions = []
let globalNormals = []
let globalIndices = []
const bufferViews = []
const accessors = []

let byteOffset = 0

for (let matIdx = 0; matIdx < MATERIALS.length; matIdx++) {
  const geos = materialGeos[matIdx]
  if (geos.length === 0) continue

  const merged = merge(geos)
  const posArray = new Float32Array(merged.positions)
  const normArray = new Float32Array(merged.normals)
  const idxArray = merged.positions.length / 3 > 65535
    ? new Uint32Array(merged.indices)
    : new Uint16Array(merged.indices)

  const posMin = [Infinity, Infinity, Infinity]
  const posMax = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < posArray.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      posMin[a] = Math.min(posMin[a], posArray[i + a])
      posMax[a] = Math.max(posMax[a], posArray[i + a])
    }
  }

  const posBytes = posArray.byteLength
  const normBytes = normArray.byteLength
  const idxBytes = idxArray.byteLength

  const posViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset, byteLength: posBytes, target: 34962 })
  const posAccIdx = accessors.length
  accessors.push({
    bufferView: posViewIdx,
    componentType: 5126,
    count: posArray.length / 3,
    type: 'VEC3',
    min: posMin,
    max: posMax
  })
  byteOffset += posBytes

  const normViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset, byteLength: normBytes, target: 34962 })
  const normAccIdx = accessors.length
  accessors.push({
    bufferView: normViewIdx,
    componentType: 5126,
    count: normArray.length / 3,
    type: 'VEC3'
  })
  byteOffset += normBytes

  // Align index buffer to 4 bytes
  if (byteOffset % 4 !== 0) byteOffset += 4 - (byteOffset % 4)

  const idxViewIdx = bufferViews.length
  const idxComponentType = idxArray instanceof Uint32Array ? 5125 : 5123
  bufferViews.push({ buffer: 0, byteOffset, byteLength: idxBytes, target: 34963 })
  const idxAccIdx = accessors.length
  accessors.push({
    bufferView: idxViewIdx,
    componentType: idxComponentType,
    count: idxArray.length,
    type: 'SCALAR'
  })
  byteOffset += idxBytes
  // Align next section to 4 bytes
  if (byteOffset % 4 !== 0) byteOffset += 4 - (byteOffset % 4)

  primitives.push({
    attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
    indices: idxAccIdx,
    material: matIdx,
    _buffers: { pos: posArray, norm: normArray, idx: idxArray }
  })
}

// Build the combined binary buffer
const totalBytes = byteOffset
const combinedBuffer = Buffer.alloc(totalBytes)
let writeOffset = 0

for (const prim of primitives) {
  const { pos, norm, idx } = prim._buffers
  Buffer.from(pos.buffer).copy(combinedBuffer, writeOffset)
  writeOffset += pos.byteLength
  Buffer.from(norm.buffer).copy(combinedBuffer, writeOffset)
  writeOffset += norm.byteLength
  // Align
  if (writeOffset % 4 !== 0) writeOffset += 4 - (writeOffset % 4)
  Buffer.from(idx.buffer).copy(combinedBuffer, writeOffset)
  writeOffset += idx.byteLength
  if (writeOffset % 4 !== 0) writeOffset += 4 - (writeOffset % 4)
  delete prim._buffers
}

const gltf = {
  asset: { version: '2.0', generator: 'arduconfigurator scripts/generate-sub-gltf.mjs' },
  scene: 0,
  scenes: [{ name: 'Scene', nodes: [0] }],
  nodes: [{ name: 'sub', mesh: 0 }],
  meshes: [{ name: 'sub', primitives }],
  materials: MATERIALS,
  accessors,
  bufferViews,
  buffers: [
    {
      byteLength: totalBytes,
      uri: `data:application/octet-stream;base64,${combinedBuffer.toString('base64')}`
    }
  ]
}

writeFileSync(outPath, `${JSON.stringify(gltf, null, 2)}\n`)

const totalVerts = accessors.filter((_a, i) => i % 3 === 0).reduce((s, a) => s + a.count, 0)
const totalIdx = accessors.filter((_a, i) => i % 3 === 2).reduce((s, a) => s + a.count, 0)
process.stdout.write(
  `wrote ${outPath}\n  ${primitives.length} material groups, ${totalVerts} verts, ${totalIdx} indices, ${totalBytes} buffer bytes\n`
)
