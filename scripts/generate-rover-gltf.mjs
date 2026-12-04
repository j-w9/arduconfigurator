#!/usr/bin/env node
// Generates apps/web/public/models/rover.gltf — a detailed UGV/ground-rover
// model for the Setup craft preview.
//
// Conventions: forward is -Z, up is +Y, span is X.
// Max dimension ~4 units for the preview scaling.
// Re-run with `node scripts/generate-rover-gltf.mjs` after editing.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, '..', 'apps', 'web', 'public', 'models', 'rover.gltf')

// --- Geometry helpers ---

const SEG = 24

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

// Trapezoidal prism: bottom face is wider than top, extruded along Z.
// bottomHalfW/topHalfW are X half-widths, hy is Y half-height, hz is Z half-depth.
function addTrapezoidZ(positions, normals, indices, cx, cy, cz, bottomHW, topHW, hy, hz) {
  // 8 vertices: 4 bottom, 4 top
  const bw = bottomHW, tw = topHW
  const verts = [
    // bottom face (y - hy)
    [cx - bw, cy - hy, cz - hz],  // 0: bottom-left-front
    [cx + bw, cy - hy, cz - hz],  // 1: bottom-right-front
    [cx + bw, cy - hy, cz + hz],  // 2: bottom-right-back
    [cx - bw, cy - hy, cz + hz],  // 3: bottom-left-back
    // top face (y + hy)
    [cx - tw, cy + hy, cz - hz],  // 4: top-left-front
    [cx + tw, cy + hy, cz - hz],  // 5: top-right-front
    [cx + tw, cy + hy, cz + hz],  // 6: top-right-back
    [cx - tw, cy + hy, cz + hz],  // 7: top-left-back
  ]

  // The side slope angle for normals
  const slopeX = hy / Math.max(0.001, bw - tw)
  const sideLen = Math.sqrt(1 + slopeX * slopeX)

  const faces = [
    { vi: [0, 1, 2, 3], n: [0, -1, 0] },   // bottom
    { vi: [4, 7, 6, 5], n: [0, 1, 0] },     // top
    { vi: [0, 4, 5, 1], n: [0, 0, -1] },    // front (-Z)
    { vi: [2, 6, 7, 3], n: [0, 0, 1] },     // back (+Z)
    { vi: [0, 3, 7, 4], n: [-1 / sideLen, slopeX / sideLen, 0] },  // left
    { vi: [1, 5, 6, 2], n: [1 / sideLen, slopeX / sideLen, 0] },   // right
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

// Wheel arch: a half-cylinder shell (arch over a wheel well), oriented along X.
// Opens downward. r = arch radius, halfLen = X half-extent, cy/cz = arch center.
function addWheelArch(positions, normals, indices, r, halfLen, cx, cy, cz, seg = 12) {
  const thickness = 0.04
  for (let i = 0; i < seg; i++) {
    // Arch from 0 to PI (top half of circle in Y-Z plane)
    const a0 = (i / seg) * Math.PI
    const a1 = ((i + 1) / seg) * Math.PI
    const cos0 = Math.cos(a0), sin0 = Math.sin(a0)
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1)

    // Outer surface
    const ro = r + thickness
    const base = positions.length / 3
    positions.push(cx - halfLen, cy + sin0 * ro, cz - cos0 * ro)
    positions.push(cx - halfLen, cy + sin1 * ro, cz - cos1 * ro)
    positions.push(cx + halfLen, cy + sin1 * ro, cz - cos1 * ro)
    positions.push(cx + halfLen, cy + sin0 * ro, cz - cos0 * ro)
    normals.push(0, sin0, -cos0, 0, sin1, -cos1, 0, sin1, -cos1, 0, sin0, -cos0)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)

    // Inner surface
    const ri = r
    const base2 = positions.length / 3
    positions.push(cx - halfLen, cy + sin0 * ri, cz - cos0 * ri)
    positions.push(cx + halfLen, cy + sin0 * ri, cz - cos0 * ri)
    positions.push(cx + halfLen, cy + sin1 * ri, cz - cos1 * ri)
    positions.push(cx - halfLen, cy + sin1 * ri, cz - cos1 * ri)
    normals.push(0, -sin0, cos0, 0, -sin0, cos0, 0, -sin1, cos1, 0, -sin1, cos1)
    indices.push(base2, base2 + 1, base2 + 2, base2, base2 + 2, base2 + 3)
  }

  // End caps (left and right faces of the arch)
  for (const side of [-1, 1]) {
    const xPos = cx + side * halfLen
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI
      const a1 = ((i + 1) / seg) * Math.PI
      const base = positions.length / 3
      const ri = r, ro = r + thickness
      positions.push(xPos, cy + Math.sin(a0) * ri, cz - Math.cos(a0) * ri)
      positions.push(xPos, cy + Math.sin(a0) * ro, cz - Math.cos(a0) * ro)
      positions.push(xPos, cy + Math.sin(a1) * ro, cz - Math.cos(a1) * ro)
      positions.push(xPos, cy + Math.sin(a1) * ri, cz - Math.cos(a1) * ri)
      const nx = side
      normals.push(nx, 0, 0, nx, 0, 0, nx, 0, 0, nx, 0, 0)
      if (side === -1) indices.push(base, base + 2, base + 1, base, base + 3, base + 2)
      else indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
}

// Tread lug on a wheel: small box positioned radially around the tire.
function addTreadLugs(positions, normals, indices, tireR, lugH, lugW, lugD, halfLen, cx, cy, cz, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const lugCy = cy + cos * (tireR + lugH * 0.5)
    const lugCz = cz + sin * (tireR + lugH * 0.5)

    // Rotated box approximation: place at the radial position, aligned to surface
    const base = positions.length / 3
    const ny = cos, nz = sin
    // Simple outward-facing quad strip for each lug
    const tangY = -sin, tangZ = cos
    for (const xOff of [-halfLen, halfLen]) {
      for (const tOff of [-lugW / 2, lugW / 2]) {
        positions.push(
          cx + xOff,
          lugCy + tangY * tOff + ny * lugH * 0.5,
          lugCz + tangZ * tOff + nz * lugH * 0.5
        )
        normals.push(0, ny, nz)
      }
    }
    // Top face (2 triangles)
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
  }
}

// --- Materials ---
const MATERIALS = [
  {
    name: 'chassis',
    pbrMetallicRoughness: {
      baseColorFactor: [0.22, 0.24, 0.26, 1],
      metallicFactor: 0.4,
      roughnessFactor: 0.5
    }
  },
  {
    name: 'tire',
    pbrMetallicRoughness: {
      baseColorFactor: [0.08, 0.08, 0.09, 1],
      metallicFactor: 0.02,
      roughnessFactor: 0.92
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
    name: 'hub',
    pbrMetallicRoughness: {
      baseColorFactor: [0.55, 0.57, 0.60, 1],
      metallicFactor: 0.7,
      roughnessFactor: 0.25
    }
  }
]

// --- Build geometry ---

function buildPrimitive() {
  return { positions: [], normals: [], indices: [] }
}

const chassis = buildPrimitive()
const tire = buildPrimitive()
const electronics = buildPrimitive()
const accent = buildPrimitive()
const hub = buildPrimitive()

// ============================================================
// LAYOUT CONSTANTS
// ============================================================
const WHEELBASE = 2.40        // front-to-rear axle distance (Z)
const TRACK = 1.70            // left-to-right wheel center distance (X)
const WHEEL_R = 0.42          // tire outer radius
const WHEEL_HALF_W = 0.16     // tire half-width (X)
const HUB_R = 0.26            // hub disc radius
const AXLE_Y = -0.02          // wheel center Y
const FRONT_Z = -WHEELBASE / 2  // front axle Z
const REAR_Z = WHEELBASE / 2    // rear axle Z
const BODY_Y = 0.18           // chassis plate center Y
const BODY_TOP = 0.52         // top of body panels

// ============================================================
// CHASSIS — lower frame + rails
// ============================================================
// Main chassis rails (twin C-channel style, running front to rear)
for (const xSign of [-1, 1]) {
  addBox(chassis.positions, chassis.normals, chassis.indices,
    xSign * 0.32, 0.02, 0, 0.06, 0.12, 1.40)
  // Cross-member flanges
  addBox(chassis.positions, chassis.normals, chassis.indices,
    xSign * 0.32, 0.15, 0, 0.08, 0.02, 1.40)
}
// Front cross-member
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.02, FRONT_Z + 0.15, 0.32, 0.06, 0.06)
// Rear cross-member
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.02, REAR_Z - 0.15, 0.32, 0.06, 0.06)
// Center cross-member
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, 0.02, 0, 0.32, 0.06, 0.06)

// Skid plate (belly)
addBox(chassis.positions, chassis.normals, chassis.indices,
  0, -0.12, 0, 0.36, 0.02, 1.30)

// ============================================================
// BODY PANELS — shaped shell over the chassis
// ============================================================
// Main body tub (trapezoidal cross-section: wider at bottom, narrower at top)
addTrapezoidZ(chassis.positions, chassis.normals, chassis.indices,
  0, BODY_Y + 0.08, 0, 0.62, 0.52, 0.14, 1.10)

// Front slope / hood — angled nose section
addTrapezoidZ(chassis.positions, chassis.normals, chassis.indices,
  0, BODY_Y + 0.04, FRONT_Z + 0.20, 0.56, 0.44, 0.10, 0.28)

// Rear section (slightly raised for battery/equipment)
addTrapezoidZ(chassis.positions, chassis.normals, chassis.indices,
  0, BODY_Y + 0.12, REAR_Z - 0.25, 0.58, 0.48, 0.16, 0.30)

// ============================================================
// FENDERS / WHEEL ARCHES
// ============================================================
const WHEEL_POSITIONS = [
  [-TRACK / 2, AXLE_Y, FRONT_Z],
  [TRACK / 2, AXLE_Y, FRONT_Z],
  [-TRACK / 2, AXLE_Y, REAR_Z],
  [TRACK / 2, AXLE_Y, REAR_Z]
]

for (const [wx, wy, wz] of WHEEL_POSITIONS) {
  // Fender arch (half-cylinder shell over each wheel)
  const archX = wx > 0 ? wx - WHEEL_HALF_W - 0.02 : wx + WHEEL_HALF_W + 0.02
  const archHalfLen = WHEEL_HALF_W + 0.06
  addWheelArch(chassis.positions, chassis.normals, chassis.indices,
    WHEEL_R + 0.06, archHalfLen, archX, wy, wz, 10)

  // Fender side panel connecting arch to body
  const panelX = wx > 0 ? wx - WHEEL_HALF_W - 0.04 : wx + WHEEL_HALF_W + 0.04
  const panelHW = 0.02
  addBox(chassis.positions, chassis.normals, chassis.indices,
    panelX, BODY_Y + 0.02, wz, panelHW, 0.18, 0.30)
}

// ============================================================
// CAB / EQUIPMENT BAY — raised center section
// ============================================================
// Equipment bay box (the "cab" on top)
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, BODY_TOP - 0.06, -0.10, 0.38, 0.10, 0.65)

// Raised equipment bay roof
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, BODY_TOP + 0.04, -0.10, 0.34, 0.02, 0.60)

// FC box (centered on the deck)
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, BODY_TOP + 0.10, -0.15, 0.14, 0.03, 0.18)

// Battery tray (rear, recessed into the body)
addBox(electronics.positions, electronics.normals, electronics.indices,
  0, BODY_Y + 0.20, REAR_Z - 0.30, 0.28, 0.06, 0.26)

// ============================================================
// FRONT BUMPER / BULL BAR
// ============================================================
// Main bumper bar
addBox(accent.positions, accent.normals, accent.indices,
  0, 0.06, FRONT_Z - 0.22, 0.56, 0.08, 0.04)
// Bumper uprights
for (const xSign of [-1, 1]) {
  addBox(accent.positions, accent.normals, accent.indices,
    xSign * 0.50, 0.14, FRONT_Z - 0.18, 0.04, 0.12, 0.04)
}
// Upper bar
addBox(accent.positions, accent.normals, accent.indices,
  0, 0.24, FRONT_Z - 0.20, 0.50, 0.03, 0.03)

// Rear bumper
addBox(accent.positions, accent.normals, accent.indices,
  0, 0.06, REAR_Z + 0.18, 0.52, 0.06, 0.03)

// ============================================================
// HEADLIGHTS + TAILLIGHTS
// ============================================================
for (const xSign of [-1, 1]) {
  // Headlights (front face, Z-axis cylinder so they face forward)
  addCylinderZ(accent.positions, accent.normals, accent.indices,
    0.06, 0.06, 0.02, xSign * 0.34, 0.20, FRONT_Z - 0.14, 8)
  // Taillights
  addCylinderZ(accent.positions, accent.normals, accent.indices,
    0.04, 0.04, 0.02, xSign * 0.38, 0.16, REAR_Z + 0.14, 8)
}

// ============================================================
// GPS MAST + DOME
// ============================================================
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.025, 0.025, 0.20, 0, BODY_TOP + 0.26, 0.10, 10)
addHemisphere(accent.positions, accent.normals, accent.indices,
  0.09, 0, BODY_TOP + 0.46, 0.10, 10)

// ============================================================
// ROLL CAGE — tubular frame
// ============================================================
const CAGE_HW = 0.42  // cage half-width
const CAGE_FZ = -0.60 // front uprights Z
const CAGE_RZ = 0.55   // rear uprights Z
const CAGE_TOP_Y = BODY_TOP + 0.20
const BAR_R = 0.025

// Uprights
for (const xSign of [-1, 1]) {
  for (const zPos of [CAGE_FZ, CAGE_RZ]) {
    addCylinderY(chassis.positions, chassis.normals, chassis.indices,
      BAR_R, BAR_R, 0.20, xSign * CAGE_HW, BODY_TOP + 0.0, zPos, 8)
  }
}
// Top cross bars (front + rear)
for (const zPos of [CAGE_FZ, CAGE_RZ]) {
  addBox(chassis.positions, chassis.normals, chassis.indices,
    0, CAGE_TOP_Y, zPos, CAGE_HW, BAR_R, BAR_R)
}
// Top longitudinal rails
for (const xSign of [-1, 1]) {
  addBox(chassis.positions, chassis.normals, chassis.indices,
    xSign * CAGE_HW, CAGE_TOP_Y, (CAGE_FZ + CAGE_RZ) / 2, BAR_R, BAR_R, (CAGE_RZ - CAGE_FZ) / 2)
}

// ============================================================
// SUSPENSION — A-arm style links
// ============================================================
for (const [wx, wy, wz] of WHEEL_POSITIONS) {
  const chassisX = wx > 0 ? 0.30 : -0.30
  // Upper A-arm (two links converging from chassis to wheel hub)
  for (const zOff of [-0.12, 0.12]) {
    addBox(chassis.positions, chassis.normals, chassis.indices,
      (wx + chassisX) / 2, wy + 0.22, wz + zOff / 2,
      Math.abs(wx - chassisX) / 2, 0.02, 0.025)
  }
  // Lower A-arm
  for (const zOff of [-0.14, 0.14]) {
    addBox(chassis.positions, chassis.normals, chassis.indices,
      (wx + chassisX) / 2, wy - 0.08, wz + zOff / 2,
      Math.abs(wx - chassisX) / 2, 0.025, 0.02)
  }
  // Shock absorber (vertical cylinder from lower arm to chassis)
  addCylinderY(chassis.positions, chassis.normals, chassis.indices,
    0.03, 0.025, 0.14,
    (wx + chassisX * 0.6) / 1.6 + chassisX * 0.1, wy + 0.10, wz, 8)
}

// ============================================================
// WHEELS — chunky off-road tires with tread + detailed hubs
// ============================================================
for (const [wx, wy, wz] of WHEEL_POSITIONS) {
  // Tire body (wider, chunkier)
  addCylinderX(tire.positions, tire.normals, tire.indices,
    WHEEL_R, WHEEL_R, WHEEL_HALF_W, wx, wy, wz, SEG)

  // Tire sidewall bulge (slightly wider radius at the sidewall for a beefy look)
  addCylinderX(tire.positions, tire.normals, tire.indices,
    WHEEL_R + 0.02, WHEEL_R + 0.02, WHEEL_HALF_W - 0.04, wx, wy, wz, SEG)

  // Tread lugs around the circumference
  addTreadLugs(tire.positions, tire.normals, tire.indices,
    WHEEL_R, 0.04, 0.08, 0.06, WHEEL_HALF_W - 0.02, wx, wy, wz, 16)

  // Hub disc
  addCylinderX(hub.positions, hub.normals, hub.indices,
    HUB_R, HUB_R, WHEEL_HALF_W + 0.01, wx, wy, wz, SEG)

  // Hub center cap (raised boss)
  addCylinderX(hub.positions, hub.normals, hub.indices,
    0.08, 0.08, WHEEL_HALF_W + 0.03, wx, wy, wz, 12)

  // 5-spoke pattern on each hub face
  const spokeCount = 5
  for (let s = 0; s < spokeCount; s++) {
    const angle = (s / spokeCount) * Math.PI * 2
    const spokeLen = (HUB_R - 0.10) / 2
    const spokeCY = wy + Math.cos(angle) * (0.10 + spokeLen)
    const spokeCZ = wz + Math.sin(angle) * (0.10 + spokeLen)
    // Spoke as a small box
    const side = wx > 0 ? 1 : -1
    addBox(hub.positions, hub.normals, hub.indices,
      wx + side * (WHEEL_HALF_W + 0.02), spokeCY, spokeCZ,
      0.015, 0.025, spokeLen)
  }
}

// ============================================================
// DETAIL — antenna, tie-down points, side steps
// ============================================================
// Radio antenna (rear-right)
addCylinderY(accent.positions, accent.normals, accent.indices,
  0.012, 0.008, 0.28, 0.32, BODY_TOP + 0.20, REAR_Z - 0.10, 6)

// Side steps / running boards
for (const xSign of [-1, 1]) {
  addBox(chassis.positions, chassis.normals, chassis.indices,
    xSign * 0.58, -0.04, 0, 0.04, 0.02, 0.60)
}

// Tow hooks (front + rear, small accent rings)
for (const zOff of [FRONT_Z - 0.26, REAR_Z + 0.22]) {
  addBox(accent.positions, accent.normals, accent.indices,
    0, -0.02, zOff, 0.06, 0.04, 0.02)
}

// ============================================================
// PACK INTO GLTF
// ============================================================

const primitiveData = [
  { geo: chassis, material: 0 },
  { geo: tire, material: 1 },
  { geo: electronics, material: 2 },
  { geo: accent, material: 3 },
  { geo: hub, material: 4 }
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
