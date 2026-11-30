import * as THREE from 'three';

/**
 * Smooth, photorealistic blown-crystal 3D heart BufferGeometry centered at the origin.
 * Projects a uniform geodesic sphere onto the classic implicit heart surface
 * F(x, y, z) = (x^2 + 2.25*z^2 + y^2 - 1)^3 - x^2*y^3 - 0.1125*z^2*y^3 = 0
 * with analytical surface gradient normals so glass transmission & reflections stay mirror-smooth.
 */
export function createSculptedHeartGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;

  const evalF = (x: number, y: number, z: number) => {
    const a = x * x + 2.25 * z * z + y * y - 1.0;
    const y3 = y * y * y;
    return a * a * a - x * x * y3 - 0.1125 * z * z * y3;
  };

  const cy = 0.12;
  const scaleX = 1.08;
  const scaleY = 1.04;
  const scaleZ = 0.88;

  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i);
    const dy = pos.getY(i);
    const dz = pos.getZ(i);

    let lo = 0.05;
    let hi = 2.4;
    for (let iter = 0; iter < 30; iter++) {
      const mid = 0.5 * (lo + hi);
      if (evalF(mid * dx, cy + mid * dy, mid * dz) < 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const t = 0.5 * (lo + hi);
    const hx = t * dx;
    const hy = cy + t * dy;
    const hz = t * dz;

    pos.setXYZ(i, hx * scaleX, (hy - cy * 0.55) * scaleY, hz * scaleZ);

    // Analytical surface gradient ∇F scaled inversely for exact normal continuity
    const a = hx * hx + 2.25 * hz * hz + hy * hy - 1.0;
    const a2 = a * a;
    const hy2 = hy * hy;
    const hy3 = hy2 * hy;

    let nx = (6.0 * a2 * hx - 2.0 * hx * hy3) / scaleX;
    let ny = (6.0 * a2 * hy - 3.0 * hx * hx * hy2 - 0.3375 * hz * hz * hy2) / scaleY;
    let nz = (13.5 * a2 * hz - 0.225 * hz * hy3) / scaleZ;

    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-5) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = dx;
      ny = dy;
      nz = dz;
    }
    norm.setXYZ(i, nx, ny, nz);
  }

  pos.needsUpdate = true;
  norm.needsUpdate = true;
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Subtly domed 3D flower plane so real botanical cutouts catch natural light & parallax.
 */
export function createDomedFlowerCardGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = Math.min(1, (x * x + y * y) * 2.1);
    const z = (1 - r2) * 0.14 - Math.sin(r2 * Math.PI) * 0.03;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently cupped S-curved 3D geometry for real photographic drifting & exploding petals.
 */
export function createCurvedPetalCardGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const cup = x * x * 0.22 - y * y * 0.14 + Math.sin(y * Math.PI) * 0.04;
    pos.setZ(i, cup);
  }
  geo.computeVertexNormals();
  return geo;
}

export type BotanicalPetalKind =
  | 'rose'
  | 'peony'
  | 'tulip'
  | 'sakura'
  | 'daisy'
  | 'wildflower';

/**
 * Builds a realistic, volumetric 3D petal BufferGeometry with physical thickness
 * (upper and lower epidermal surfaces), organic asymmetry, cup curvature,
 * and species-accurate botanical contour. Base sits at (0, 0, 0) and extends along +Y.
 */
export function createVolumetricBotanicalPetalGeometry(
  kind: BotanicalPetalKind,
  curlOverride?: number,
  segments: { u: number; v: number } = { u: 12, v: 16 },
): THREE.BufferGeometry {
  const segU = segments.u;
  const segV = segments.v;
  const cols = segU + 1;
  const rows = segV + 1;
  const surfaceCount = cols * rows;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const thicknessBase =
    kind === 'rose'
      ? 0.024
      : kind === 'tulip'
        ? 0.026
        : kind === 'peony'
          ? 0.018
          : kind === 'sakura'
            ? 0.014
            : kind === 'daisy'
              ? 0.015
              : 0.013;

  const samplePoint = (u: number, v: number) => {
    const su = (u - 0.5) * 2;
    let width = 0.4;
    let length = 1.0;
    let yTipDip = 0;
    let z = 0;

    if (kind === 'rose') {
      width = Math.sin(Math.pow(v, 0.64) * Math.PI) * (0.58 + 0.12 * v);
      width *= 1 + su * 0.045 * Math.sin(v * Math.PI);
      const cup = su * su * 0.3 * Math.sin(v * Math.PI);
      const arch = Math.sin(v * Math.PI * 0.85) * 0.14;
      const curl = Math.pow(Math.max(0, v - 0.52) / 0.48, 2.0) * (curlOverride ?? 0.36);
      const ruffle = Math.sin(su * 4.0 + v * 2.5) * 0.018 * v;
      z = cup + arch - curl + ruffle;
    } else if (kind === 'peony') {
      // Voluptuous, deeply cupped & scalloped ruffled peony petal
      length = 1.02;
      const scallop = 1 + 0.08 * Math.sin(su * Math.PI * 2.5) * Math.pow(v, 1.4);
      width = Math.sin(Math.pow(v, 0.58) * Math.PI) * 0.64 * scallop;
      const deepCup = su * su * 0.36 * Math.sin(v * Math.PI);
      const ruffleWave =
        Math.sin(su * 5.6 + v * 3.4) * 0.045 * Math.pow(v, 1.3) +
        Math.cos(su * 3.1 - v * 4.0) * 0.024 * v;
      const arch = Math.sin(v * Math.PI * 0.9) * 0.16;
      z = deepCup + ruffleWave + arch;
    } else if (kind === 'tulip') {
      // Tall elliptical upright cupped tulip tepal with subtle central keel
      length = 1.18;
      width = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.42;
      const deepBoatCup = su * su * 0.34 * Math.sin(v * Math.PI * 0.92);
      const inwardClose = Math.pow(v, 1.7) * 0.24; // Curves softly inward toward chalice rim
      const keel = (1 - su * su) * -0.025 * Math.sin(v * Math.PI);
      z = deepBoatCup + inwardClose + keel;
    } else if (kind === 'sakura') {
      length = 0.92;
      width = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.44;
      const centerDist = Math.abs(su);
      if (v > 0.78) {
        const notchFactor = (v - 0.78) / 0.22;
        yTipDip = -0.14 * notchFactor * Math.max(0, 1 - centerDist * 2.2);
      }
      const cup = su * su * 0.16 * Math.sin(v * Math.PI);
      const arch = Math.sin(v * Math.PI * 0.8) * 0.11 - Math.pow(v, 2.2) * (curlOverride ?? 0.14);
      z = cup + arch;
    } else if (kind === 'daisy') {
      length = 1.1;
      width = Math.sin(Math.pow(v, 0.58) * Math.PI) * 0.15;
      const rib = (1 - su * su) * 0.018 * Math.sin(v * Math.PI);
      const droop = -Math.pow(v, 1.9) * (curlOverride ?? 0.22) + Math.sin(v * Math.PI * 0.7) * 0.05;
      z = rib + droop;
    } else {
      // Delicate meadow wildflower / baby's breath petal
      length = 0.9;
      width = Math.sin(Math.pow(v, 0.65) * Math.PI) * 0.34;
      const cup = su * su * 0.15 * Math.sin(v * Math.PI);
      const wave = Math.sin(su * 2.8 + v * 5.0) * 0.016 * v;
      const arch = Math.sin(v * Math.PI * 0.76) * 0.09 - Math.pow(v, 2.1) * (curlOverride ?? 0.17);
      z = cup + wave + arch;
    }

    const x = su * width;
    const y = v * length + yTipDip;

    const edgeTaper = Math.max(0, 1 - su * su);
    const lengthTaper =
      Math.max(0, 1 - Math.pow(v, 1.35)) *
      (0.35 + 0.65 * Math.sin(v * Math.PI * 0.8 + 0.2));
    const halfT = thicknessBase * edgeTaper * lengthTaper * 0.5;

    return { x, y, z, halfT };
  };

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p = samplePoint(u, v);
      positions.push(p.x, p.y, p.z + p.halfT);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p = samplePoint(u, v);
      positions.push(p.x, p.y, p.z - p.halfT);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = surfaceCount + iv * cols + iu;
      const b = a + 1;
      const c = surfaceCount + (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Slender curved botanical sepal leaf for underneath blossoms.
 */
export function createCalyxSepalGeometry(): THREE.BufferGeometry {
  const geo = createVolumetricBotanicalPetalGeometry('daisy', 0.26);
  geo.scale(0.84, 0.58, 1.0);
  return geo;
}

/**
 * Faceted crystal/petal shard used when the central heart bursts.
 */
export function createCrystalShardGeometry(): THREE.BufferGeometry {
  const geom = new THREE.OctahedronGeometry(0.14, 0);
  geom.scale(0.65, 1.45, 0.42);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Rounded rectangle ShapeGeometry with normalized [0..1] UVs so photos map cleanly.
 */
export function createRoundedRectGeometry(
  width: number,
  height: number,
  radius: number,
  curveSegments = 10,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geometry = new THREE.ShapeGeometry(shape, curveSegments);
  const pos = geometry.attributes.position;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uvs[i * 2] = (x + hw) / width;
    uvs[i * 2 + 1] = (y + hh) / height;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}
