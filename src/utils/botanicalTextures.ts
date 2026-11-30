import * as THREE from 'three';

export interface BotanicalTextureSet {
  roseMap: THREE.CanvasTexture;
  peonyMap: THREE.CanvasTexture;
  tulipMap: THREE.CanvasTexture;
  sakuraMap: THREE.CanvasTexture;
  whiteMap: THREE.CanvasTexture;
  wildflowerMap: THREE.CanvasTexture;
  daisyDiscMap: THREE.CanvasTexture;
  petalBumpMap: THREE.CanvasTexture;
  petalRoughnessMap: THREE.CanvasTexture;
}

function createPetalColorTexture(
  baseRgb: [number, number, number],
  midRgb: [number, number, number],
  edgeRgb: [number, number, number],
  veinRgba: string,
  options: {
    nectarFlush?: string;
    striated?: boolean;
    speckles?: boolean;
  } = {},
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Smooth botanical pigment gradient from claw/base to translucent rim
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, `rgb(${baseRgb.join(',')})`);
  grad.addColorStop(0.28, `rgb(${midRgb.join(',')})`);
  grad.addColorStop(0.84, `rgb(${edgeRgb.join(',')})`);
  grad.addColorStop(
    1.0,
    `rgb(${Math.min(255, edgeRgb[0] + 10)},${Math.min(255, edgeRgb[1] + 10)},${Math.min(255, edgeRgb[2] + 10)})`,
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Nectar base blush / warm stamen reflection
  const baseGlow = ctx.createRadialGradient(
    size * 0.5,
    size * 0.98,
    18,
    size * 0.5,
    size * 0.9,
    size * 0.52,
  );
  baseGlow.addColorStop(0, options.nectarFlush ?? 'rgba(255, 224, 175, 0.24)');
  baseGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = baseGlow;
  ctx.fillRect(0, 0, size, size);

  // Delicate translucent edge halo
  const rimGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.55,
    size * 0.26,
    size * 0.5,
    size * 0.5,
    size * 0.62,
  );
  rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(1, 'rgba(255, 250, 252, 0.22)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  // Branching organic vascular veins
  ctx.save();
  ctx.strokeStyle = veinRgba;
  ctx.lineCap = 'round';
  const count = options.striated ? 16 : 11;
  for (let i = -count; i <= count; i++) {
    const startX = size * 0.5 + i * (options.striated ? 9 : 13);
    const endX = size * 0.5 + i * (options.striated ? 32 : 44);
    ctx.lineWidth = Math.abs(i) < 2 ? 2.8 : 1.4;
    ctx.globalAlpha = 0.24 - Math.abs(i) * 0.009;
    ctx.beginPath();
    ctx.moveTo(startX, size);
    ctx.bezierCurveTo(
      startX + i * 12,
      size * 0.65,
      endX - i * 8,
      size * 0.3,
      endX + Math.sin(i * 1.7) * 14,
      0,
    );
    ctx.stroke();

    // Secondary capillary vein forks
    if (i % 2 === 0) {
      ctx.lineWidth = 0.95;
      ctx.globalAlpha = 0.13;
      ctx.beginPath();
      ctx.moveTo((startX + endX) * 0.5, size * 0.52);
      ctx.quadraticCurveTo(
        endX + i * 7,
        size * 0.26,
        endX + i * 11,
        size * 0.06,
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // Subtle botanical pigment imperfections & velvety mottling
  const speckCount = options.speckles ? 700 : 480;
  for (let i = 0; i < speckCount; i++) {
    const rx = ((Math.sin(i * 19.37) * 0.5 + 0.5) * 0.92 + 0.04) * size;
    const ry = ((Math.cos(i * 11.73) * 0.5 + 0.5) * 0.92 + 0.04) * size;
    const r = 1.8 + (i % 9);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 250, 248, 0.042)' : 'rgba(90, 18, 42, 0.03)';
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function createPetalBumpTexture(): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = -20; i <= 20; i++) {
    const sx = size * 0.5 + i * 16;
    const ex = size * 0.5 + i * 62;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(228,228,228,0.38)' : 'rgba(52,52,52,0.24)';
    ctx.lineWidth = Math.abs(i) < 2 ? 4.8 : 2.4;
    ctx.beginPath();
    ctx.moveTo(sx, size);
    ctx.bezierCurveTo(sx + i * 18, size * 0.64, ex - i * 12, size * 0.3, ex, 0);
    ctx.stroke();

    if (i % 2 === 0) {
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(210,210,210,0.2)';
      ctx.beginPath();
      ctx.moveTo((sx + ex) * 0.5, size * 0.55);
      ctx.quadraticCurveTo(ex + i * 11, size * 0.25, ex + i * 16, size * 0.04);
      ctx.stroke();
    }
  }

  // Fine epidermal velvet micro-cells
  for (let i = 0; i < 9000; i++) {
    const x = (Math.sin(i * 43.17) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 27.91) * 0.5 + 0.5) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(x, y, 3.0, 3.0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 16;
  return tex;
}

function createPetalRoughnessTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const g = ctx.createLinearGradient(0, size, 0, 0);
  g.addColorStop(0, '#a8a8a8');
  g.addColorStop(0.45, '#787878');
  g.addColorStop(0.85, '#8e8e8e');
  g.addColorStop(1, '#9c9c9c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 13.71) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 29.13) * 0.5 + 0.5) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 4, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 16;
  return tex;
}

function createDaisyDiscTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const g = ctx.createRadialGradient(256, 256, 14, 256, 256, 256);
  g.addColorStop(0, '#c47610');
  g.addColorStop(0.45, '#f2b829');
  g.addColorStop(0.84, '#df8f18');
  g.addColorStop(1, '#854c08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Dense Fibonacci spiral disc florets
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 520; i++) {
    const r = Math.sqrt(i / 520) * 238;
    const theta = i * goldenAngle;
    const x = 256 + Math.cos(theta) * r;
    const y = 256 + Math.sin(theta) * r;
    const dotR = 4.2 + (r / 238) * 2.6;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(255, 238, 145, 0.78)' : 'rgba(135, 70, 8, 0.56)';
    ctx.beginPath();
    ctx.arc(x, y, dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Injects lightweight backlit subsurface translucency into MeshPhysicalMaterial
 * so thin petal rims glow softly under warm studio lighting without extra render passes.
 */
export function applyPetalSubsurfaceShader(
  material: THREE.MeshPhysicalMaterial,
  translucencyTint = '#ffc7d9',
  strength = 0.34,
): void {
  const tint = new THREE.Color(translucencyTint);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSubsurfaceColor = { value: tint };
    shader.uniforms.uSubsurfaceStrength = { value: strength };
    shader.fragmentShader = `
      uniform vec3 uSubsurfaceColor;
      uniform float uSubsurfaceStrength;
      ${shader.fragmentShader}
    `.replace(
      '#include <dithering_fragment>',
      `
        float rimGlow = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.75);
        gl_FragColor.rgb += uSubsurfaceColor * diffuseColor.rgb * rimGlow * uSubsurfaceStrength;
        #include <dithering_fragment>
      `,
    );
  };
  material.customProgramCacheKey = () => `petal-sss-${translucencyTint}-${strength}`;
}

export function createBotanicalTextureSet(): BotanicalTextureSet {
  return {
    roseMap: createPetalColorTexture(
      [210, 168, 178],
      [246, 232, 236],
      [255, 250, 251],
      'rgba(138, 48, 76, 0.34)',
      { nectarFlush: 'rgba(255, 214, 170, 0.24)', speckles: true },
    ),
    peonyMap: createPetalColorTexture(
      [226, 176, 192],
      [250, 234, 240],
      [255, 251, 253],
      'rgba(170, 68, 102, 0.28)',
      { nectarFlush: 'rgba(255, 218, 185, 0.28)', speckles: true },
    ),
    tulipMap: createPetalColorTexture(
      [245, 215, 198],
      [248, 224, 232],
      [255, 248, 250],
      'rgba(168, 56, 86, 0.3)',
      { nectarFlush: 'rgba(255, 232, 148, 0.34)', striated: true },
    ),
    sakuraMap: createPetalColorTexture(
      [228, 138, 170],
      [255, 226, 236],
      [255, 250, 252],
      'rgba(195, 72, 112, 0.3)',
      { nectarFlush: 'rgba(182, 24, 72, 0.56)' },
    ),
    whiteMap: createPetalColorTexture(
      [245, 235, 196],
      [255, 253, 249],
      [255, 255, 255],
      'rgba(198, 188, 168, 0.28)',
      { nectarFlush: 'rgba(246, 224, 132, 0.28)', striated: true },
    ),
    wildflowerMap: createPetalColorTexture(
      [240, 212, 192],
      [248, 238, 246],
      [255, 252, 254],
      'rgba(165, 128, 175, 0.26)',
      { nectarFlush: 'rgba(255, 220, 118, 0.38)', speckles: true },
    ),
    daisyDiscMap: createDaisyDiscTexture(),
    petalBumpMap: createPetalBumpTexture(),
    petalRoughnessMap: createPetalRoughnessTexture(),
  };
}
