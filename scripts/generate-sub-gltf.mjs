#!/usr/bin/env node
// Generates apps/web/public/models/sub.gltf — a BlueROV2-style underwater
// ROV model for the Setup craft preview.
//
// Conventions: forward is -Z, up is +Y, span is X. Max dimension ~4 units.
// Re-run with `node scripts/generate-sub-gltf.mjs` after editing.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, '..', 'apps', 'web', 'public', 'models', 'sub.gltf')

const SEG = 24

// --- Geometry helpers ---

function box(hw, hh, hd) {
  const FACES = [
    { n: [1, 0, 0], c: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { n: [-1, 0, 0], c: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]] },
    { n: [0, 1, 0], c: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { n: [0, -1, 0], c: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { n: [0, 0, 1], c: [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]] },
    { n: [0, 0, -1], c: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] }
  ]
  const positions = [], normals = [], indices = []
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

// Rounded box — a box with bevelled edges via subdivided corner geometry.
// bevel = edge rounding radius; bevelSegs = smoothness of the rounding.
function roundedBox(hw, hh, hd, bevel = 0.04, bevelSegs = 3) {
  const positions = [], normals = [], indices = []
  // Inner half-dimensions (the flat-face core)
  const iw = hw - bevel, ih = hh - bevel, id = hd - bevel

  // 6 flat faces (shrunk inward by bevel)
  const flatFaces = [
    { n: [1, 0, 0], corners: [[hw, -ih, -id], [hw, ih, -id], [hw, ih, id], [hw, -ih, id]] },
    { n: [-1, 0, 0], corners: [[-hw, -ih, id], [-hw, ih, id], [-hw, ih, -id], [-hw, -ih, -id]] },
    { n: [0, 1, 0], corners: [[-iw, hh, -id], [-iw, hh, id], [iw, hh, id], [iw, hh, -id]] },
    { n: [0, -1, 0], corners: [[-iw, -hh, id], [-iw, -hh, -id], [iw, -hh, -id], [iw, -hh, id]] },
    { n: [0, 0, 1], corners: [[iw, -ih, hd], [iw, ih, hd], [-iw, ih, hd], [-iw, -ih, hd]] },
    { n: [0, 0, -1], corners: [[-iw, -ih, -hd], [-iw, ih, -hd], [iw, ih, -hd], [iw, -ih, -hd]] }
  ]
  for (const face of flatFaces) {
    const base = positions.length / 3
    for (const c of face.corners) {
      positions.push(...c)
      normals.push(...face.n)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  // 12 edge cylinders (quarter-round fillets)
  const edgePairs = [
    // Along Z (4 edges)
    { axis: 'z', cx: iw, cy: ih, signs: [1, 1] },
    { axis: 'z', cx: -iw, cy: ih, signs: [-1, 1] },
    { axis: 'z', cx: iw, cy: -ih, signs: [1, -1] },
    { axis: 'z', cx: -iw, cy: -ih, signs: [-1, -1] },
    // Along X (4 edges)
    { axis: 'x', cy: ih, cz: id, signs: [1, 1] },
    { axis: 'x', cy: -ih, cz: id, signs: [-1, 1] },
    { axis: 'x', cy: ih, cz: -id, signs: [1, -1] },
    { axis: 'x', cy: -ih, cz: -id, signs: [-1, -1] },
    // Along Y (4 edges)
    { axis: 'y', cx: iw, cz: id, signs: [1, 1] },
    { axis: 'y', cx: -iw, cz: id, signs: [-1, 1] },
    { axis: 'y', cx: iw, cz: -id, signs: [1, -1] },
    { axis: 'y', cx: -iw, cz: -id, signs: [-1, -1] }
  ]
  for (const ep of edgePairs) {
    const segs = bevelSegs
    // Start and end angles for the quarter-circle
    let range
    if (ep.axis === 'z') {
      const [sx, sy] = ep.signs
      const baseAngle = sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : (sy > 0 ? Math.PI / 2 : Math.PI)
      range = [baseAngle, baseAngle + Math.PI / 2]
      const zMin = -id, zMax = id
      for (let i = 0; i <= segs; i++) {
        const a = range[0] + (i / segs) * (range[1] - range[0])
        const nx = Math.cos(a), ny = Math.sin(a)
        const px = ep.cx + nx * bevel, py = ep.cy + ny * bevel
        const base = positions.length / 3
        positions.push(px, py, zMin, px, py, zMax)
        normals.push(nx, ny, 0, nx, ny, 0)
        if (i > 0) {
          indices.push(base - 2, base, base + 1, base - 2, base + 1, base - 1)
        }
      }
    } else if (ep.axis === 'x') {
      const [sy, sz] = ep.signs
      const baseAngle = sy > 0 ? (sz > 0 ? 0 : -Math.PI / 2) : (sz > 0 ? Math.PI / 2 : Math.PI)
      range = [baseAngle, baseAngle + Math.PI / 2]
      const xMin = -iw, xMax = iw
      for (let i = 0; i <= segs; i++) {
        const a = range[0] + (i / segs) * (range[1] - range[0])
        const ny = Math.cos(a), nz = Math.sin(a)
        const py = ep.cy + ny * bevel, pz = ep.cz + nz * bevel
        const base = positions.length / 3
        positions.push(xMin, py, pz, xMax, py, pz)
        normals.push(0, ny, nz, 0, ny, nz)
        if (i > 0) {
          indices.push(base - 2, base + 1, base, base - 2, base - 1, base + 1)
        }
      }
    } else {
      const [sx, sz] = ep.signs
      const baseAngle = sx > 0 ? (sz > 0 ? 0 : -Math.PI / 2) : (sz > 0 ? Math.PI / 2 : Math.PI)
      range = [baseAngle, baseAngle + Math.PI / 2]
      const yMin = -ih, yMax = ih
      for (let i = 0; i <= segs; i++) {
        const a = range[0] + (i / segs) * (range[1] - range[0])
        const nx = Math.cos(a), nz = Math.sin(a)
        const px = ep.cx + nx * bevel, pz = ep.cz + nz * bevel
        const base = positions.length / 3
        positions.push(px, yMin, pz, px, yMax, pz)
        normals.push(nx, 0, nz, nx, 0, nz)
        if (i > 0) {
          indices.push(base - 2, base, base + 1, base - 2, base + 1, base - 1)
        }
      }
    }
  }

  return { positions, normals, indices }
}

function cylinder(r, h, segments = SEG) {
  const positions = [], normals = [], indices = []
  const halfH = h / 2
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring === 0 ? -halfH : halfH
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2
      const nx = Math.cos(theta), nz = Math.sin(theta)
      positions.push(nx * r, y, nz * r)
      normals.push(nx, 0, nz)
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = i, b = i + 1, c = i + segments + 1, d = i + segments + 2
    indices.push(a, c, b, b, c, d)
  }
  // Top cap
  const topCenter = positions.length / 3
  positions.push(0, halfH, 0); normals.push(0, 1, 0)
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    positions.push(Math.cos(theta) * r, halfH, Math.sin(theta) * r)
    normals.push(0, 1, 0)
  }
  for (let i = 0; i < segments; i++) indices.push(topCenter, topCenter + 1 + i, topCenter + 2 + i)
  // Bottom cap
  const botCenter = positions.length / 3
  positions.push(0, -halfH, 0); normals.push(0, -1, 0)
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    positions.push(Math.cos(theta) * r, -halfH, Math.sin(theta) * r)
    normals.push(0, -1, 0)
  }
  for (let i = 0; i < segments; i++) indices.push(botCenter, botCenter + 2 + i, botCenter + 1 + i)
  return { positions, normals, indices }
}

// Hollow cylinder (tube/duct) along Y axis
function hollowCylinder(outerR, innerR, h, segments = SEG) {
  const positions = [], normals = [], indices = []
  const halfH = h / 2
  // Outer wall
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring === 0 ? -halfH : halfH
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2
      const nx = Math.cos(theta), nz = Math.sin(theta)
      positions.push(nx * outerR, y, nz * outerR)
      normals.push(nx, 0, nz)
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = i, b = i + 1, c = i + segments + 1, d = i + segments + 2
    indices.push(a, c, b, b, c, d)
  }
  // Inner wall (normals inward)
  const innerBase = positions.length / 3
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring === 0 ? -halfH : halfH
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2
      const nx = Math.cos(theta), nz = Math.sin(theta)
      positions.push(nx * innerR, y, nz * innerR)
      normals.push(-nx, 0, -nz)
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = innerBase + i, b = innerBase + i + 1
    const c = innerBase + i + segments + 1, d = innerBase + i + segments + 2
    indices.push(a, b, c, b, d, c)
  }
  // Top annular ring
  const topBase = positions.length / 3
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    const c = Math.cos(theta), s = Math.sin(theta)
    positions.push(c * outerR, halfH, s * outerR)
    normals.push(0, 1, 0)
    positions.push(c * innerR, halfH, s * innerR)
    normals.push(0, 1, 0)
  }
  for (let i = 0; i < segments; i++) {
    const a = topBase + i * 2, b = a + 1, c = a + 2, d = a + 3
    indices.push(a, c, b, b, c, d)
  }
  // Bottom annular ring
  const botBase = positions.length / 3
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    const c = Math.cos(theta), s = Math.sin(theta)
    positions.push(c * outerR, -halfH, s * outerR)
    normals.push(0, -1, 0)
    positions.push(c * innerR, -halfH, s * innerR)
    normals.push(0, -1, 0)
  }
  for (let i = 0; i < segments; i++) {
    const a = botBase + i * 2, b = a + 1, c = a + 2, d = a + 3
    indices.push(a, b, c, b, d, c)
  }
  return { positions, normals, indices }
}

function hemisphere(r, segments = SEG, rings = Math.ceil(SEG / 2)) {
  const positions = [], normals = [], indices = []
  for (let lat = 0; lat <= rings; lat++) {
    const phi = (lat / rings) * (Math.PI / 2)
    const sinP = Math.sin(phi), cosP = Math.cos(phi)
    for (let lon = 0; lon <= segments; lon++) {
      const theta = (lon / segments) * Math.PI * 2
      const nx = cosP * Math.cos(theta), ny = sinP, nz = cosP * Math.sin(theta)
      positions.push(nx * r, ny * r, nz * r)
      normals.push(nx, ny, nz)
    }
  }
  for (let lat = 0; lat < rings; lat++) {
    for (let lon = 0; lon < segments; lon++) {
      const a = lat * (segments + 1) + lon, b = a + 1, c = a + segments + 1, d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  return { positions, normals, indices }
}

function sphereSegment(r, segments = 14, maxPhi = Math.PI / 3) {
  const positions = [], normals = [], indices = []
  const rings = Math.ceil(segments / 2)
  for (let lat = 0; lat <= rings; lat++) {
    const phi = (lat / rings) * maxPhi
    const sinP = Math.sin(phi), cosP = Math.cos(phi)
    for (let lon = 0; lon <= segments; lon++) {
      const theta = (lon / segments) * Math.PI * 2
      const nx = sinP * Math.cos(theta), ny = sinP * Math.sin(theta), nz = -cosP
      positions.push(nx * r, ny * r, nz * r)
      normals.push(nx, ny, nz)
    }
  }
  for (let lat = 0; lat < rings; lat++) {
    for (let lon = 0; lon < segments; lon++) {
      const a = lat * (segments + 1) + lon, b = a + 1, c = a + segments + 1, d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  return { positions, normals, indices }
}

function translate(geo, dx, dy, dz) {
  for (let i = 0; i < geo.positions.length; i += 3) {
    geo.positions[i] += dx; geo.positions[i + 1] += dy; geo.positions[i + 2] += dz
  }
  return geo
}

function rotateX(geo, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  for (let i = 0; i < geo.positions.length; i += 3) {
    const y = geo.positions[i + 1], z = geo.positions[i + 2]
    geo.positions[i + 1] = y * c - z * s; geo.positions[i + 2] = y * s + z * c
    const ny = geo.normals[i + 1], nz = geo.normals[i + 2]
    geo.normals[i + 1] = ny * c - nz * s; geo.normals[i + 2] = ny * s + nz * c
  }
  return geo
}

function rotateY(geo, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  for (let i = 0; i < geo.positions.length; i += 3) {
    const x = geo.positions[i], z = geo.positions[i + 2]
    geo.positions[i] = x * c + z * s; geo.positions[i + 2] = -x * s + z * c
    const nx = geo.normals[i], nz = geo.normals[i + 2]
    geo.normals[i] = nx * c + nz * s; geo.normals[i + 2] = -nx * s + nz * c
  }
  return geo
}

function rotateZ(geo, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  for (let i = 0; i < geo.positions.length; i += 3) {
    const x = geo.positions[i], y = geo.positions[i + 1]
    geo.positions[i] = x * c - y * s; geo.positions[i + 1] = x * s + y * c
    const nx = geo.normals[i], ny = geo.normals[i + 1]
    geo.normals[i] = nx * c - ny * s; geo.normals[i + 1] = nx * s + ny * c
  }
  return geo
}

function merge(geos) {
  const positions = [], normals = [], indices = []
  for (const geo of geos) {
    const base = positions.length / 3
    positions.push(...geo.positions)
    normals.push(...geo.normals)
    for (const idx of geo.indices) indices.push(idx + base)
  }
  return { positions, normals, indices }
}

// --- Materials ---
// 0 = pressure hull (blue-grey aluminium tube)
// 1 = buoyancy foam (bright blue block)
// 2 = frame structure (dark grey HDPE)
// 3 = thruster (cyan-teal thruster housings)
// 4 = viewport/dome (dark translucent)
// 5 = LED lights (bright warm white emissive)

const MATERIALS = [
  {
    name: 'hull',
    pbrMetallicRoughness: {
      baseColorFactor: [0.55, 0.60, 0.70, 1],
      metallicFactor: 0.50,
      roughnessFactor: 0.32
    }
  },
  {
    name: 'foam',
    pbrMetallicRoughness: {
      baseColorFactor: [0.25, 0.55, 0.82, 1],
      metallicFactor: 0.0,
      roughnessFactor: 0.90
    }
  },
  {
    name: 'frame',
    pbrMetallicRoughness: {
      baseColorFactor: [0.12, 0.14, 0.18, 1],
      metallicFactor: 0.40,
      roughnessFactor: 0.40
    }
  },
  {
    name: 'thruster',
    pbrMetallicRoughness: {
      baseColorFactor: [0.20, 0.65, 0.75, 1],
      metallicFactor: 0.25,
      roughnessFactor: 0.45
    }
  },
  {
    name: 'viewport',
    pbrMetallicRoughness: {
      baseColorFactor: [0.06, 0.08, 0.12, 0.92],
      metallicFactor: 0.65,
      roughnessFactor: 0.10
    }
  },
  {
    name: 'led',
    pbrMetallicRoughness: {
      baseColorFactor: [1.0, 0.95, 0.70, 1],
      metallicFactor: 0.0,
      roughnessFactor: 0.10
    },
    emissiveFactor: [0.9, 0.85, 0.55]
  }
]

const materialGeos = MATERIALS.map(() => [])

// ===== 1. PRESSURE HULL — central electronics tube along Z =====
// Main cylindrical body
const hullBody = rotateX(cylinder(0.36, 2.4, SEG), Math.PI / 2)
materialGeos[0].push(hullBody)
// Hemispherical end caps
const frontCap = translate(rotateX(hemisphere(0.36, SEG, 10), -Math.PI / 2), 0, 0, -1.2)
materialGeos[0].push(frontCap)
const rearCap = translate(rotateX(hemisphere(0.36, SEG, 10), Math.PI / 2), 0, 0, 1.2)
materialGeos[0].push(rearCap)
// End cap flange rings (visible seam detail)
for (const zp of [-1.18, 1.18]) {
  const flange = rotateX(hollowCylinder(0.39, 0.34, 0.06, 20), Math.PI / 2)
  translate(flange, 0, 0, zp)
  materialGeos[0].push(flange)
}

// ===== 2. BUOYANCY FOAM — rectangular slab on top =====
// Main foam block (rounded box, wider than hull)
const foamMain = roundedBox(0.72, 0.12, 1.10, 0.05, 3)
translate(foamMain, 0, 0.56, -0.05)
materialGeos[1].push(foamMain)
// Front taper block
const foamFront = roundedBox(0.52, 0.10, 0.35, 0.04, 2)
translate(foamFront, 0, 0.54, -1.0)
materialGeos[1].push(foamFront)
// Rear taper block
const foamRear = roundedBox(0.58, 0.10, 0.30, 0.04, 2)
translate(foamRear, 0, 0.54, 0.80)
materialGeos[1].push(foamRear)

// ===== 3. FRAME STRUCTURE — open HDPE frame =====

// Side rails (longitudinal tubes along Z, squared off)
for (const sx of [-1, 1]) {
  // Upper rail
  const upperRail = box(0.035, 0.035, 1.55)
  translate(upperRail, sx * 0.78, 0.10, 0)
  materialGeos[2].push(upperRail)
  // Lower rail
  const lowerRail = box(0.035, 0.035, 1.55)
  translate(lowerRail, sx * 0.78, -0.28, 0)
  materialGeos[2].push(lowerRail)
}

// Vertical struts at corners (connecting upper and lower rails)
for (const sx of [-1, 1]) {
  for (const sz of [-1.1, -0.4, 0.4, 1.1]) {
    const strut = box(0.03, 0.16, 0.03)
    translate(strut, sx * 0.78, -0.09, sz)
    materialGeos[2].push(strut)
  }
}

// Cross-members (horizontal bars connecting left and right)
for (const z of [-1.3, -0.5, 0.5, 1.3]) {
  const crossTop = box(0.78, 0.025, 0.025)
  translate(crossTop, 0, 0.10, z)
  materialGeos[2].push(crossTop)
  const crossBot = box(0.78, 0.025, 0.025)
  translate(crossBot, 0, -0.28, z)
  materialGeos[2].push(crossBot)
}

// Bottom plate (payload/electronics mounting plate)
const bottomPlate = box(0.72, 0.016, 1.3)
translate(bottomPlate, 0, -0.32, 0)
materialGeos[2].push(bottomPlate)

// Front face plate (camera mount)
const facePlate = box(0.42, 0.22, 0.02)
translate(facePlate, 0, -0.06, -1.56)
materialGeos[2].push(facePlate)

// Rear plate (tether penetrator mount)
const rearPlate = box(0.36, 0.18, 0.02)
translate(rearPlate, 0, -0.06, 1.56)
materialGeos[2].push(rearPlate)

// Thruster mounting brackets (angled supports)
for (const sx of [-1, 1]) {
  // Rear horizontal thruster bracket
  const rBracket = box(0.12, 0.025, 0.04)
  translate(rBracket, sx * 0.65, -0.10, 1.25)
  materialGeos[2].push(rBracket)
  // Forward horizontal thruster bracket
  const fBracket = box(0.12, 0.025, 0.04)
  rotateY(fBracket, sx * -0.52)
  translate(fBracket, sx * 0.72, -0.06, -0.65)
  materialGeos[2].push(fBracket)
  // Vertical thruster bracket (top)
  const vBracket = box(0.08, 0.04, 0.08)
  translate(vBracket, sx * 0.40, 0.32, 0.10)
  materialGeos[2].push(vBracket)
}

// ===== 4. THRUSTERS — 4 horizontal + 2 vertical =====

// Rear horizontal thrusters (angled slightly inward)
for (const sx of [-1, 1]) {
  const pod = rotateX(cylinder(0.12, 0.50, 14), Math.PI / 2)
  rotateY(pod, sx * 0.22)
  translate(pod, sx * 0.70, -0.10, 1.35)
  materialGeos[3].push(pod)
  // Duct ring (nozzle)
  const duct = rotateX(hollowCylinder(0.15, 0.11, 0.08, 14), Math.PI / 2)
  rotateY(duct, sx * 0.22)
  translate(duct, sx * 0.70, -0.10, 1.60)
  materialGeos[2].push(duct)
  // Motor bell at other end
  const bell = rotateX(cylinder(0.08, 0.06, 10), Math.PI / 2)
  rotateY(bell, sx * 0.22)
  translate(bell, sx * 0.70, -0.10, 1.10)
  materialGeos[2].push(bell)
}

// Forward horizontal vectored thrusters (angled outward at ~45°)
for (const sx of [-1, 1]) {
  const pod = rotateX(cylinder(0.12, 0.50, 14), Math.PI / 2)
  rotateY(pod, sx * -0.52)
  translate(pod, sx * 0.82, -0.06, -0.65)
  materialGeos[3].push(pod)
  // Duct
  const duct = rotateX(hollowCylinder(0.15, 0.11, 0.08, 14), Math.PI / 2)
  rotateY(duct, sx * -0.52)
  translate(duct, sx * 0.82 + sx * Math.sin(0.52) * 0.3, -0.06, -0.65 - Math.cos(0.52) * 0.3)
  materialGeos[2].push(duct)
  // Motor bell
  const bell = rotateX(cylinder(0.08, 0.06, 10), Math.PI / 2)
  rotateY(bell, sx * -0.52)
  translate(bell, sx * 0.82 - sx * Math.sin(0.52) * 0.26, -0.06, -0.65 + Math.cos(0.52) * 0.26)
  materialGeos[2].push(bell)
}

// Vertical thrusters (top-mounted for depth control)
for (const sx of [-1, 1]) {
  const pod = cylinder(0.11, 0.38, 14)
  translate(pod, sx * 0.40, 0.38, 0.10)
  materialGeos[3].push(pod)
  // Top duct ring
  const duct = hollowCylinder(0.14, 0.10, 0.07, 14)
  translate(duct, sx * 0.40, 0.60, 0.10)
  materialGeos[2].push(duct)
  // Bottom duct ring
  const ductBot = hollowCylinder(0.14, 0.10, 0.07, 14)
  translate(ductBot, sx * 0.40, 0.17, 0.10)
  materialGeos[2].push(ductBot)
}

// ===== 5. CAMERA DOME (front viewport) =====
const dome = sphereSegment(0.28, 16, Math.PI / 2.2)
translate(dome, 0, 0.0, -1.60)
materialGeos[4].push(dome)
// Camera lens ring
const lensRing = rotateX(hollowCylinder(0.14, 0.10, 0.04, 14), Math.PI / 2)
translate(lensRing, 0, 0.0, -1.58)
materialGeos[4].push(lensRing)

// ===== 6. LED LIGHTS =====
for (const sx of [-1, 1]) {
  const led = hemisphere(0.055, 10, 5)
  rotateX(led, -Math.PI / 2)
  translate(led, sx * 0.30, 0.08, -1.58)
  materialGeos[5].push(led)
}

// Tether connector (rear)
const tether = rotateX(cylinder(0.06, 0.16, 10), Math.PI / 2)
translate(tether, 0, 0.05, 1.60)
materialGeos[2].push(tether)
const tetherFlange = rotateX(cylinder(0.09, 0.04, 10), Math.PI / 2)
translate(tetherFlange, 0, 0.05, 1.56)
materialGeos[2].push(tetherFlange)

// --- Pack into glTF ---

const primitives = []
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
  accessors.push({ bufferView: posViewIdx, componentType: 5126, count: posArray.length / 3, type: 'VEC3', min: posMin, max: posMax })
  byteOffset += posBytes

  const normViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset, byteLength: normBytes, target: 34962 })
  accessors.push({ bufferView: normViewIdx, componentType: 5126, count: normArray.length / 3, type: 'VEC3' })
  byteOffset += normBytes

  if (byteOffset % 4 !== 0) byteOffset += 4 - (byteOffset % 4)
  const idxViewIdx = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset, byteLength: idxBytes, target: 34963 })
  accessors.push({ bufferView: idxViewIdx, componentType: idxArray instanceof Uint32Array ? 5125 : 5123, count: idxArray.length, type: 'SCALAR' })
  byteOffset += idxBytes
  if (byteOffset % 4 !== 0) byteOffset += 4 - (byteOffset % 4)

  primitives.push({
    attributes: { POSITION: accessors.length - 3, NORMAL: accessors.length - 2 },
    indices: accessors.length - 1,
    material: matIdx,
    _buffers: { pos: posArray, norm: normArray, idx: idxArray }
  })
}

const totalBytes = byteOffset
const combinedBuffer = Buffer.alloc(totalBytes)
let writeOffset = 0

for (const prim of primitives) {
  const { pos, norm, idx } = prim._buffers
  Buffer.from(pos.buffer).copy(combinedBuffer, writeOffset); writeOffset += pos.byteLength
  Buffer.from(norm.buffer).copy(combinedBuffer, writeOffset); writeOffset += norm.byteLength
  if (writeOffset % 4 !== 0) writeOffset += 4 - (writeOffset % 4)
  Buffer.from(idx.buffer).copy(combinedBuffer, writeOffset); writeOffset += idx.byteLength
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
  buffers: [{
    byteLength: totalBytes,
    uri: `data:application/octet-stream;base64,${combinedBuffer.toString('base64')}`
  }]
}

writeFileSync(outPath, `${JSON.stringify(gltf, null, 2)}\n`)

const totalVerts = accessors.filter((_a, i) => i % 3 === 0).reduce((s, a) => s + a.count, 0)
const totalIdx = accessors.filter((_a, i) => i % 3 === 2).reduce((s, a) => s + a.count, 0)
process.stdout.write(
  `wrote ${outPath}\n  ${primitives.length} material groups, ${totalVerts} verts, ${totalIdx} indices, ${totalBytes} buffer bytes\n`
)
