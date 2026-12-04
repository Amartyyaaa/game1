// The look of every block comes from one small shader: a toy-like bevel on
// each block plus a procedural pattern per block type (planks, bricks,
// animated conveyor arrows, flowing lava, rippling water, swaying flowers...).
// No textures are needed, so it stays crisp at any distance. Blocks use
// physically based lighting, so plastic shines, ice and water reflect the sky
// and grass stays matte.
import * as THREE from 'three';

export const blockUniforms = {
  uTime: { value: 0 },
  uBlinkPhase: { value: 0 },
  uBlinkWarn: { value: 0 },
};

const VERT_PARS = /* glsl */ `
attribute vec2 aData;
uniform float uTime;
varying vec3 vPos;
varying vec3 vNrm;
varying float vPat;
varying float vAo;
`;

// Runs after three.js sets up `transformed` (the vertex position). Chunk
// meshes sit at the origin, so positions are world positions.
const VERT_MAIN = /* glsl */ `
vPos = position;
vNrm = normal;
vPat = aData.x;
vAo = aData.y;
int vP = int(aData.x + 0.5);
if (vP >= 27 && vP <= 31) {
  // plants sway in the wind, rooted at the bottom
  float k = fract(position.y);
  float gust = sin(uTime * 1.9 + position.x * 0.8 + position.z * 0.6) + 0.5 * sin(uTime * 3.3 + position.x * 1.7 - position.z);
  transformed.x += gust * 0.07 * k;
  transformed.z += gust * 0.05 * k;
} else if (vP == 6) {
  // leaves rustle a little (every vertex moves with its own position, so no cracks)
  float gust = sin(uTime * 1.4 + position.x * 0.55 + position.y * 0.7 + position.z * 0.35);
  transformed += vec3(gust * 0.03, gust * 0.012, gust * 0.022);
}
`;

const FRAG_PARS = /* glsl */ `
uniform float uTime;
uniform float uBlinkPhase;
uniform float uBlinkWarn;
varying vec3 vPos;
varying vec3 vNrm;
varying float vPat;
varying float vAo;

float bHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float bHash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float bNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash12(i), bHash12(i + vec2(1.0, 0.0)), u.x),
             mix(bHash12(i + vec2(0.0, 1.0)), bHash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
// height of the water surface ripples, and its slope (for the normal)
vec3 bWaves(vec2 q, float t) {
  vec2 k1 = vec2(0.9, 0.4) * 1.4, k2 = vec2(-0.3, 1.0) * 1.9, k3 = vec2(0.6, -0.8) * 3.3, k4 = vec2(-0.85, -0.5) * 5.1;
  float a1 = dot(k1, q) + t * 1.5, a2 = dot(k2, q) - t * 1.2, a3 = dot(k3, q) + t * 2.3, a4 = dot(k4, q) - t * 2.9;
  float h = 0.05 * sin(a1) + 0.035 * sin(a2) + 0.018 * sin(a3) + 0.01 * sin(a4);
  vec2 d = 0.05 * k1 * cos(a1) + 0.035 * k2 * cos(a2) + 0.018 * k3 * cos(a3) + 0.01 * k4 * cos(a4);
  return vec3(h, d);
}
`;

// Runs right after three.js has applied vertex colours to diffuseColor.
const FRAG_PATTERN = /* glsl */ `
int bP = int(vPat + 0.5);
bool bPlant = bP >= 27 && bP <= 31;
vec3 bAN = abs(vNrm);
vec2 bUv = bAN.y > 0.5 ? vPos.xz : (bAN.x > 0.5 ? vPos.zy : vPos.xy);
vec2 bF = fract(bUv);
vec3 bCell = floor(vPos - vNrm * 0.5);
if (bPlant) {
  bF = vec2(clamp((fract(vPos.x) - 0.15) / 0.7, 0.0, 1.0), fract(vPos.y));
  bCell = floor(vPos);
}
float bH = bHash13(bCell);
float bEdge = min(min(bF.x, 1.0 - bF.x), min(bF.y, 1.0 - bF.y));
bool bTop = vNrm.y > 0.5;
bool bSide = bAN.y < 0.5;
vec3 bCol = diffuseColor.rgb;
float bEmi = 0.0;
float bSeamK = 0.24;
float bRough = 0.7;
float bMetal = 0.0;
vec2 bWave = vec2(0.0);
bool bWaterTop = false;
float bPix = bHash12(floor(bUv * 8.0) + floor(vNrm.xz * 7.0 + vNrm.y * 3.0) * 17.0 + bCell.y * 5.0);

if (bP == 0) {                       // toy plastic
  bCol *= 0.96 + 0.08 * bH;
  bRough = 0.36;
} else if (bP == 1) {                // grass
  bSeamK = 0.1;
  bRough = 0.92;
  bCol *= 0.86 + 0.24 * bPix;
  if (!bTop) {
    vec3 dirt = vec3(0.28, 0.114, 0.038) * (0.85 + 0.3 * bPix);
    float lip = 0.7 + 0.16 * bHash12(vec2(floor(bF.x * 8.0), bCell.x * 3.0 + bCell.z * 7.0 + bCell.y));
    bCol = (vNrm.y < -0.5 || bF.y < lip) ? dirt : bCol;
  }
} else if (bP == 2) {                // dirt / sand / snow
  bSeamK = 0.1;
  bRough = 0.95;
  bCol *= 0.88 + 0.2 * bPix;
} else if (bP == 3) {                // stone
  bSeamK = 0.18;
  bRough = 0.82;
  float n = bNoise(bUv * 3.0 + bH * 7.0);
  bCol *= 0.78 + 0.3 * n + 0.06 * bPix;
} else if (bP == 4) {                // planks
  bRough = 0.7;
  bool isFlat = !bSide;
  float t4 = (isFlat ? bF.x : bF.y) * 4.0;
  float row = floor(t4);
  float g = fract(t4);
  float along = isFlat ? bUv.y : bUv.x;
  bCol *= 0.88 + 0.16 * bHash12(vec2(row, bCell.x * 1.7 + bCell.y * 3.1 + bCell.z * 5.3));
  bCol *= 0.93 + 0.1 * bNoise(vec2(along * 6.0, row * 3.7 + bCell.y));
  bCol *= 1.0 - 0.34 * (1.0 - smoothstep(0.0, 0.12, min(g, 1.0 - g)));
} else if (bP == 5) {                // log
  bRough = 0.8;
  if (!bSide) {
    float d = length(bF - 0.5);
    float ring = 0.5 + 0.5 * sin(d * 42.0);
    bCol = d < 0.4 ? vec3(0.69, 0.40, 0.14) * (0.84 + 0.16 * ring) : bCol;
  } else {
    bSeamK = 0.08;
    bCol *= 0.72 + 0.38 * bNoise(vec2(bF.x * 7.0 + bH * 9.0, bF.y * 1.5 + bCell.y));
  }
} else if (bP == 6) {                // leaves
  bSeamK = 0.06;
  bRough = 0.75;
  float n2 = bHash12(floor(bUv * 6.0) + bCell.y * 13.0 + floor(vNrm.xz * 3.0) * 7.0);
  bCol *= 0.7 + 0.52 * n2;
} else if (bP == 7) {                // brick
  bSeamK = 0.1;
  bRough = 0.88;
  float by = bF.y * 4.0;
  float row = floor(by);
  float bx = bF.x * 2.0 + mod(row, 2.0) * 0.5;
  float mortar = max(1.0 - step(0.13, fract(by)), 1.0 - step(0.06, fract(bx)));
  bCol *= 0.88 + 0.2 * bHash12(vec2(floor(bx), row) + bCell.xz * 3.0 + bCell.y);
  bCol = mix(bCol, vec3(0.62, 0.58, 0.51), mortar);
} else if (bP == 8) {                // glass
  bSeamK = 0.0;
  bRough = 0.04;
  float frame = 1.0 - step(0.07, bEdge);
  float shine = 1.0 - smoothstep(0.0, 0.06, abs(bF.x - bF.y + 0.25));
  bCol = mix(bCol, vec3(1.0), frame * 0.6 + shine * 0.35);
  diffuseColor.a = frame > 0.5 ? 0.9 : 0.2 + shine * 0.25;
} else if (bP == 9) {                // bounce pad
  bRough = 0.32;
  if (bTop) {
    float d = length(bF - 0.5);
    float ring = step(0.5, fract(d * 5.0 - uTime * 1.2));
    bCol = mix(bCol, vec3(1.0), ring * 0.55 * step(d, 0.46));
  } else {
    float s = step(0.5, fract(bF.y * 3.0 + 0.25));
    bCol = mix(bCol, bCol * 0.6, s * step(bF.y, 0.85));
  }
  bEmi = 0.15;
} else if (bP == 10) {               // boost strip
  bRough = 0.4;
  float s = step(0.5, fract((bF.x + bF.y) * 2.0 - uTime * 2.5));
  bCol = mix(bCol, bCol * 0.42, s);
  bEmi = 0.18;
} else if (bP == 11) {               // ice
  bSeamK = 0.12;
  bRough = 0.07;
  float s = abs(fract((bUv.x - bUv.y) * 1.3 + bH) - 0.5);
  bCol = mix(bCol, vec3(1.0), (1.0 - smoothstep(0.0, 0.07, s)) * 0.7);
  bCol += 0.04;
} else if (bP == 12) {               // lava
  bSeamK = 0.0;
  bRough = 0.55;
  vec2 q = bUv * 1.3 + vec2(uTime * 0.12, uTime * 0.07);
  float n = bNoise(q * 2.0) * 0.6 + bNoise(q * 5.3 + 3.1 + uTime * 0.2) * 0.4;
  bCol = mix(vec3(0.26, 0.012, 0.0), vec3(1.0, 0.44, 0.01), smoothstep(0.25, 0.85, n));
  bEmi = 0.8 + 1.6 * n;
} else if (bP == 13) {               // crumble
  bSeamK = 0.32;
  bRough = 0.9;
  float c1 = abs(bNoise(bF * 3.5 + bH * 11.0) - 0.5);
  bCol *= 0.9 + 0.15 * bPix;
  bCol = mix(bCol * 0.45, bCol, smoothstep(0.015, 0.05, c1));
} else if (bP == 14 || bP == 15) {   // blink blocks
  bRough = 0.3;
  bool on = (bP == 14) ? (uBlinkPhase < 0.5) : (uBlinkPhase > 0.5);
  if (!on) {
    if (bEdge > 0.06) discard;
    bCol *= 1.3;
    bEmi = 0.6;
    bSeamK = 0.0;
  } else {
    float inset = step(0.16, bEdge) * (1.0 - step(0.24, bEdge));
    bCol = mix(bCol, bCol * 1.4, inset);
    bCol *= 1.0 + uBlinkWarn * 0.9 * step(0.5, fract(uTime * 7.0));
    bEmi = 0.15;
  }
} else if (bP >= 16 && bP <= 19) {   // conveyors
  bRough = 0.5;
  if (bTop) {
    vec2 d = bP == 16 ? vec2(0.0, -1.0) : bP == 17 ? vec2(1.0, 0.0) : bP == 18 ? vec2(0.0, 1.0) : vec2(-1.0, 0.0);
    vec2 c = bF - 0.5;
    float a = dot(c, d);
    float b = dot(c, vec2(-d.y, d.x));
    float v = fract(a * 2.0 + abs(b) * 1.2 - uTime * 3.0);
    float arrow = step(0.62, v) * step(abs(b), 0.36);
    bCol = mix(bCol, vec3(1.0, 0.64, 0.05), arrow);
    bEmi = arrow * 0.4;
  } else {
    float s = step(0.5, fract((bUv.x + bF.y) * 3.0));
    bCol = bF.y > 0.8 ? mix(vec3(1.0, 0.64, 0.05), vec3(0.02), s) : bCol;
  }
} else if (bP == 20) {               // vines
  bSeamK = 0.0;
  bRough = 0.8;
  vec2 g = floor(bF * 8.0);
  float n = bHash12(g + bCell.xz * 7.0 + bCell.y * 3.0 + floor(vNrm.xz * 2.0) * 11.0);
  float stem = step(abs(bF.x - 0.3 - 0.1 * sin(bF.y * 6.0 + bH * 6.0)), 0.06);
  if (n < 0.45 && stem < 0.5) discard;
  bCol *= 0.7 + 0.5 * n;
} else if (bP == 21) {               // checkpoint
  bRough = 0.35;
  if (bTop) {
    float d = abs(bF.x - 0.5) + abs(bF.y - 0.5);
    bCol = mix(bCol, vec3(1.0), step(d, 0.3) * (1.0 - step(d, 0.18)));
  } else {
    bCol = bF.y > 0.78 ? vec3(1.0) : bCol;
  }
  bEmi = 0.12;
} else if (bP == 22) {               // finish
  bRough = 0.3;
  if (bTop) {
    float c = mod(floor(bF.x * 4.0) + floor(bF.y * 4.0), 2.0);
    bCol = mix(vec3(0.015, 0.02, 0.03), vec3(0.95), c);
    bEmi = 0.15 + 0.12 * sin(uTime * 4.0 + (bCell.x + bCell.z) * 0.7);
  } else {
    bCol = bF.y > 0.7 ? vec3(1.0, 0.58, 0.04) : vec3(0.03, 0.035, 0.05);
    bEmi = bF.y > 0.7 ? 0.9 : 0.0;
  }
} else if (bP == 23) {               // spawn
  bRough = 0.4;
  if (bTop) {
    float d = length(bF - 0.5);
    float ring = step(0.28, d) * (1.0 - step(0.38, d)) + (1.0 - step(0.1, d));
    bCol = mix(bCol, vec3(0.04, 0.52, 0.94), ring);
    bEmi = ring * (0.5 + 0.3 * sin(uTime * 3.0));
  }
} else if (bP == 24) {               // lamp
  bSeamK = 0.0;
  bRough = 0.25;
  float inner = step(0.12, bEdge);
  bCol = inner > 0.5 ? bCol : vec3(0.08, 0.07, 0.06);
  bEmi = inner * 2.4;
} else if (bP == 26) {               // water
  bSeamK = 0.0;
  bRough = 0.04;
  vec3 V = normalize(cameraPosition - vPos);
  float ndv = abs(dot(V, vNrm));
  float fres = pow(1.0 - ndv, 3.0);
  if (bTop) {
    bWaterTop = true;
    vec3 w = bWaves(vPos.xz, uTime);
    bWave = w.yz;
    float glint = pow(max(0.0, sin(dot(vPos.xz, vec2(7.1, 3.3)) + uTime * 2.0) * sin(dot(vPos.xz, vec2(-4.7, 6.1)) - uTime * 1.7)), 14.0);
    bCol = mix(vec3(0.02, 0.17, 0.26), vec3(0.06, 0.38, 0.5), 0.5 + w.x * 6.0);
    bEmi = glint * 0.9;
  } else {
    bCol = vec3(0.018, 0.14, 0.22);
  }
  diffuseColor.a = mix(0.62, 0.94, fres);
} else if (bP == 27) {               // tall grass tuft
  bSeamK = 0.0;
  bRough = 0.75;
  float v = bF.y / 0.85;
  float blade = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float c = 0.1 + fi * 0.2 + (bHash12(bCell.xz + fi) - 0.5) * 0.08;
    float lean = (bHash12(bCell.xz * 1.7 + fi * 3.1) - 0.5) * 0.4;
    float hgt = 0.5 + 0.5 * bHash12(bCell.xz * 2.3 + fi * 5.7);
    float wdt = 0.08 * (1.0 - v / hgt);
    blade = max(blade, step(abs(bF.x - c - lean * v * v), wdt) * step(v, hgt));
  }
  if (blade < 0.5) discard;
  bCol = diffuseColor.rgb * (0.5 + 0.7 * v);
} else if (bP >= 28 && bP <= 30) {   // flowers
  bSeamK = 0.0;
  bRough = 0.55;
  vec2 c = vec2(0.5, 0.6);
  vec2 d = vec2(bF.x - c.x, (bF.y - c.y) * 1.25);
  float r = length(d);
  float a = atan(d.y, d.x);
  float petal = 0.15 + 0.07 * cos(a * 5.0 + bH * 6.28);
  float stem = step(abs(bF.x - 0.5 - 0.02 * sin(bF.y * 9.0)), 0.035) * step(bF.y, c.y);
  float leaf = step(length((bF - vec2(0.38, 0.2)) * vec2(1.0, 2.2)), 0.09) + step(length((bF - vec2(0.62, 0.32)) * vec2(1.0, 2.2)), 0.08);
  float head = step(r, petal);
  float centre = step(r, 0.055);
  if (head + stem + leaf < 0.5) discard;
  vec3 green = vec3(0.07, 0.3, 0.05);
  vec3 middle = bP == 29 ? vec3(0.3, 0.1, 0.02) : vec3(1.0, 0.75, 0.08);
  bCol = head > 0.5 ? (centre > 0.5 ? middle : diffuseColor.rgb * (0.8 + 0.4 * (1.0 - r / 0.22))) : green * (0.7 + 0.6 * bF.y);
  bEmi = head * 0.05;
} else if (bP == 31) {               // mushroom
  bSeamK = 0.0;
  bRough = 0.45;
  float stem = step(abs(bF.x - 0.5), 0.09) * step(bF.y, 0.34);
  vec2 d = vec2((bF.x - 0.5) / 0.38, (bF.y - 0.3) / 0.3);
  float cap = step(length(d), 1.0) * step(0.3, bF.y);
  if (stem + cap < 0.5) discard;
  float dots = step(length(fract(bF * vec2(5.0, 6.0)) - 0.5), 0.16) * step(0.42, bF.y);
  bCol = cap > 0.5 ? mix(diffuseColor.rgb, vec3(1.0), dots) : vec3(0.93, 0.86, 0.74);
} else if (bP == 32 || bP == 35) {   // ore and gems in stone
  bSeamK = 0.18;
  float n = bNoise(bUv * 3.0 + bH * 7.0);
  vec3 stone = vec3(0.3, 0.32, 0.35) * (0.78 + 0.3 * n + 0.06 * bPix);
  float g1 = bNoise(bF * 3.4 + bH * 17.0 + vNrm.xz * 5.0 + vNrm.y * 3.0);
  float g2 = bHash12(floor(bF * 5.0) + bCell.xz * 3.0 + bCell.y * 7.0 + floor(vNrm.xz * 3.0 + vNrm.y * 2.0) * 13.0);
  float gem = step(0.6, g1) * step(0.3, g2);
  bCol = mix(stone, diffuseColor.rgb * (0.9 + 0.5 * g1), gem);
  bRough = mix(0.82, 0.18, gem);
  bMetal = bP == 32 ? gem * 0.5 : 0.0;
  bEmi = bP == 35 ? gem * (0.8 + 0.3 * sin(uTime * 2.5 + bH * 9.0)) : 0.0;
} else if (bP == 33) {               // crystal
  bSeamK = 0.05;
  bRough = 0.08;
  vec2 c = bF - 0.5;
  float facet = abs(c.x) + abs(c.y);
  float band = fract(facet * 3.0 - uTime * 0.35 + bH);
  bCol = diffuseColor.rgb * (0.7 + 0.5 * band) + 0.12;
  bEmi = 1.0 + 0.4 * sin(uTime * 2.0 + bH * 6.28);
} else if (bP == 34) {               // cloud
  bSeamK = 0.03;
  bRough = 0.95;
  float n = bNoise(vPos.xz * 0.6 + vPos.y * 0.3) * 0.5 + bNoise(vPos.xz * 2.1 + vPos.y) * 0.5;
  bCol *= 0.9 + 0.12 * n;
  if (vNrm.y < -0.5) bCol *= vec3(0.8, 0.85, 0.96);
  bEmi = 0.08;
}

float bSeam = 1.0 - smoothstep(0.0, 0.035, bEdge);
float bRim = smoothstep(0.03, 0.05, bEdge) * (1.0 - smoothstep(0.06, 0.11, bEdge));
if (!bPlant) {
  bCol *= 1.0 - bSeamK * bSeam;
  bCol += bCol * bRim * bSeamK * 0.4;
}
diffuseColor.rgb = bCol * vAo;
`;

function makeMaterial(variant) {
  const opts = { vertexColors: true, roughness: 0.7, metalness: 0 };
  if (variant === 'cutout' || variant === 'plant') opts.side = THREE.DoubleSide;
  if (variant === 'glass' || variant === 'water') {
    opts.transparent = true;
    opts.depthWrite = false;
  }
  if (variant === 'water') opts.side = THREE.DoubleSide;
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, blockUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    let normalFix = 'if (bWaterTop) normal = normalize((viewMatrix * vec4(normalize(vec3(-bWave.x, 1.0, -bWave.y)), 0.0)).xyz);';
    // plants are lit like the ground from both sides
    if (variant === 'plant') normalFix = 'normal = normalize(vNormal);';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_PATTERN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normalFix)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += bCol * bEmi;');
  };
  m.customProgramCacheKey = () => 'isleforge-block2-' + variant;
  return m;
}

export const blockMaterials = {
  solid: makeMaterial('solid'),
  cutout: makeMaterial('cutout'),
  glass: makeMaterial('glass'),
  water: makeMaterial('water'),
  plant: makeMaterial('plant'),
};
