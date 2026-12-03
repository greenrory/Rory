// GLSL for the water, sky and particles. Colours arrive as linear uniforms; output goes through
// Three's tone mapping and colour space chunks so it matches the rest of the scene.

const NOISE = /* glsl */ `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    amplitude *= 0.5;
  }
  return value;
}
`;

export const WATER_VERTEX = /* glsl */ `
attribute float foam;
attribute float face;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vFoam = foam;
  vFace = face;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const WATER_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uHorizon;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uLip;
uniform vec3 uFoam;
uniform vec3 uFog;
uniform float uFogDensity;
uniform float uTime;
uniform float uDetail;
uniform vec3 uOceanNear;
uniform vec3 uOceanDeep;
uniform float uHaze;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
${NOISE}
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(cameraPosition - vWorld);
  float t = uTime;

  // Small ripples so the face never looks like plastic, fading with distance to avoid blotches.
  float dist = length(cameraPosition - vWorld);
  float near = 1.0 - smoothstep(25.0, 140.0, dist);
  vec2 q = vWorld.xz * 0.9;
  float r1 = noise(q * 1.3 + vec2(t * 0.35, t * 0.8)) - noise(q * 2.9 - vec2(t * 0.6, t * 0.25));
  float r2 = noise(q.yx * 1.7 + vec2(t * 0.5, -t * 0.3)) - noise(q * 3.7 + vec2(-t * 0.4, t * 0.45));
  n = normalize(n + uDetail * near * vec3(r1 * 0.09, 0.0, r2 * 0.09));

  float facing = clamp(dot(n, V), 0.0, 1.0);
  float fresnel = pow(1.0 - facing, 5.0);
  vec3 base = mix(uDeep, uMid, smoothstep(0.02, 0.75, vFace));
  // The throwing lip (face = 1) is a thin translucent sheet: less sky, more glow.
  float curl = smoothstep(0.985, 1.0, vFace);
  fresnel *= 1.0 - 0.75 * curl;

  // Light through the thin upper face and lip, strongest looking toward the sun.
  // Water streaming up the face into the lip: soft bands scroll upward and stretch along the wave.
  float faceMask = smoothstep(0.03, 0.2, vFace) * (1.0 - curl);
  float stream = noise(vec2(vWorld.x * 0.2, vFace * 8.0 - t * 1.7)) * 0.6
    + noise(vec2(vWorld.x * 0.55, vFace * 21.0 - t * 3.2)) * 0.4;
  base *= 1.0 + (stream - 0.5) * 0.55 * faceMask;
  float lacing = smoothstep(0.62, 0.78, noise(vec2(vWorld.x * 0.35 + vFace * 3.0, vFace * 14.0 - t * 2.4)));
  base = mix(base, base * 1.35 + 0.04, lacing * faceMask * smoothstep(0.75, 0.3, vFace) * 0.5);

  float thin = smoothstep(0.5, 1.0, vFace);
  float through = pow(max(dot(-V, uSunDir), 0.0), 2.0);
  base = mix(base, uLip, clamp(thin * (0.42 + 0.85 * through), 0.0, 1.0));
  base = mix(base, mix(uMid, uLip, 0.55 + 0.45 * through), curl * 0.7);

  float diffuse = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  vec3 color = base * (0.62 + 0.55 * diffuse);
  vec3 reflected = reflect(-V, n);
  vec3 sky = mix(uHorizon, uSkyTop, clamp(reflected.y * 1.1 + 0.1, 0.0, 1.0));
  color = mix(color, sky, fresnel * 0.6);
  vec3 h = normalize(uSunDir + V);
  color += uSunColor * pow(max(dot(n, h), 0.0), 220.0) * 2.2;

  // Away from the face the water is open sea, coloured exactly like the ocean around it.
  vec3 sea = mix(uOceanNear, uOceanDeep, smoothstep(30.0, 600.0, dist));
  sea *= 0.72 + 0.4 * diffuse;
  float seaFresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  float seaSunward = pow(max(dot(normalize(reflected), uSunDir), 0.0), 6.0);
  sea = mix(sea, mix(uSkyTop * 0.95, uHorizon, 0.18 + 0.7 * seaSunward), seaFresnel * 0.55);
  sea += uSunColor * (pow(max(dot(n, h), 0.0), 500.0) * 7.0 + pow(max(dot(n, h), 0.0), 50.0) * 0.18);
  color = mix(sea, color, smoothstep(0.0, 0.28, vFace));

  // Behind the wave (seaward of the lip): offshore wind texture, a backlit crest, sun glitter and spray mist.
  float behind = smoothstep(0.4, -2.5, vWorld.z);
  if (behind > 0.001) {
    float gust = noise(vec2(vWorld.x * 0.9 + t * 0.3, vWorld.z * 0.2 - t * 1.6)) * 0.6
      + noise(vec2(vWorld.x * 2.6 - t * 0.5, vWorld.z * 0.55 - t * 2.9)) * 0.4;
    float ruffle = noise(vWorld.xz * 1.7 + vec2(t * 0.8, -t));
    vec3 bn = normalize(n + vec3((gust - 0.5) * 0.4, 0.0, (ruffle - 0.5) * 0.4) * (0.4 + 0.6 * near));
    float bFacing = clamp(dot(bn, V), 0.0, 1.0);
    vec3 bReflect = reflect(-V, bn);
    float bSunward = pow(max(dot(normalize(bReflect), uSunDir), 0.0), 5.0);
    vec3 back = mix(uOceanNear, uOceanDeep, smoothstep(10.0, 400.0, dist)) * (0.75 + 0.35 * clamp(dot(bn, uSunDir) * 0.5 + 0.5, 0.0, 1.0));
    back = mix(back, mix(uSkyTop * 0.95, uHorizon, 0.2 + 0.7 * bSunward), (0.02 + 0.98 * pow(1.0 - bFacing, 5.0)) * 0.55);
    // The back of the crest is thin water: it glows aqua against the low sun.
    float crestGlow = exp(vWorld.z * 0.3) * (0.3 + 0.9 * through);
    back = mix(back, uLip * 1.05, clamp(crestGlow, 0.0, 0.85));
    // Glitter path toward the sun: sharp sparkles over a soft sheen.
    vec3 hb = normalize(uSunDir + V);
    float sheen = pow(max(dot(bn, hb), 0.0), 70.0) * 0.4;
    float sparkle = pow(max(dot(bn, hb), 0.0), 700.0) * 16.0 * step(0.5, noise(vWorld.xz * 3.1 + t * 2.3));
    back += uSunColor * (sheen + sparkle);
    // Spray blown off the lip leaves faint mist lines drifting out to sea.
    float mist = smoothstep(0.58, 0.86, noise(vec2(vWorld.x * 0.55, vWorld.z * 0.22 + t * 1.3))) * exp(vWorld.z * 0.1);
    back = mix(back, uFoam, mist * 0.4);
    color = mix(color, back, behind);
  }

  // Foam: broken whitewater, the feathering lip and trails, with moving texture.
  float body = fbm(vWorld.xz * vec2(0.5, 0.8) + vec2(-t * 0.35, t * 0.9));
  float mask = smoothstep(0.32, 0.7, vFoam * 1.2 + (body - 0.5) * 0.9);
  float streaks = smoothstep(0.58, 0.82, fbm(vWorld.xz * vec2(0.22, 1.3) + vec2(0.0, t * 0.4)));
  mask = max(mask, streaks * smoothstep(0.08, 0.4, vFoam) * 0.7);
  vec3 foamColor = uFoam * (0.8 + 0.28 * diffuse);
  color = mix(color, foamColor, clamp(mask, 0.0, 1.0));

  float haze = 1.0 - exp(-pow(dist * uHaze, 1.5));
  color = mix(color, uHorizon, clamp(haze, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = gl_Position.w;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSun;
uniform float uTime;
varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, -0.05);
  vec3 color = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
  color = mix(color, uTop, smoothstep(0.18, 0.75, h));
  float sun = max(dot(d, uSunDir), 0.0);
  color += uGlow * pow(sun, 8.0) * 0.55 + uGlow * pow(sun, 64.0) * 0.6;
  color += uSun * smoothstep(0.9986, 0.9994, sun) * 1.6;
  // Soft cloud bands low in the sky.
  vec2 uv = d.xz / max(d.y + 0.12, 0.05);
  float clouds = fbm(uv * 0.9 + vec2(uTime * 0.004, 0.0));
  float band = smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.25, 0.5, h));
  color = mix(color, mix(uHorizon, vec3(1.0), 0.55) + uGlow * pow(sun, 4.0) * 0.4, smoothstep(0.55, 0.8, clouds) * band * 0.55);
  if (d.y < 0.0) color = uHorizon;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const PARTICLE_VERTEX = /* glsl */ `
attribute float size;
attribute float alpha;
varying float vAlpha;
uniform float uScale;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vAlpha = alpha;
  gl_PointSize = size * uScale / max(-view.z, 0.5);
  gl_Position = projectionMatrix * view;
}
`;

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uShade;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float soft = smoothstep(0.5, 0.15, r);
  vec3 color = mix(uShade, uColor, smoothstep(0.35, -0.1, c.y + r * 0.3));
  gl_FragColor = vec4(color, soft * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const WAKE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
varying float vAlpha;
varying vec2 vUv;
${NOISE}
void main() {
  float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float n = noise(vec2(vUv.x * 18.0 - uTime * 2.0, vUv.y * 6.0));
  float a = vAlpha * smoothstep(0.0, 0.6, edge) * (0.55 + 0.45 * n);
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const WAKE_VERTEX = /* glsl */ `
attribute float alpha;
varying float vAlpha;
varying vec2 vUv;
void main() {
  vAlpha = alpha;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Shared swell field for the open ocean: long-period sets rolling toward shore (+z). */
const OCEAN_SWELLS = /* glsl */ `
uniform float uTime;
uniform vec4 uCalm;
uniform float uCamX;
// Waterline: (distance at the start of the bay, how far the bay bends in, wobble). Matches shoreline() in scenery.ts.
uniform vec3 uShore;
// Swell size for the spot (0 is a flat pool).
uniform float uSwell;
// direction (xz), wavelength, amplitude
const vec4 W0 = vec4(0.08, 1.0, 96.0, 0.62);
const vec4 W1 = vec4(-0.28, 1.0, 58.0, 0.34);
const vec4 W2 = vec4(0.34, 1.0, 37.0, 0.2);
const vec4 W3 = vec4(-0.05, 1.0, 21.0, 0.1);
void swell(vec4 w, vec2 p, inout float h, inout vec2 grad) {
  vec2 dir = normalize(w.xy);
  float k = 6.2831853 / w.z;
  float omega = sqrt(9.8 * k);
  float phase = k * dot(dir, p) - omega * uTime;
  h += w.w * sin(phase);
  grad += w.w * k * dir * cos(phase);
}
float shoreline(float x) {
  float ahead = x - uCamX;
  return uShore.x - uShore.y * smoothstep(120.0, 720.0, ahead) + sin(x / 90.0) * uShore.z;
}
`;

export const OCEAN_VERTEX = /* glsl */ `
${OCEAN_SWELLS}
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec2 p = world.xz;
  // No swell under the main wave (it has its own surface) or right up on the sand.
  vec2 outside = max(max(uCalm.xy - p, p - uCalm.zw), 0.0);
  float calm = smoothstep(0.0, 45.0, length(outside));
  calm *= 1.0 - smoothstep(shoreline(p.x) - 110.0, shoreline(p.x) - 18.0, p.y);
  float h = 0.0;
  vec2 grad = vec2(0.0);
  swell(W0, p, h, grad);
  swell(W1, p, h, grad);
  swell(W2, p, h, grad);
  swell(W3, p, h, grad);
  h *= uSwell;
  grad *= uSwell;
  world.y += h * calm;
  vNormal = normalize(vec3(-grad.x * calm, 1.0, -grad.y * calm));
  vCrest = h * calm;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const OCEAN_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform vec3 uDeep;
uniform vec3 uNear;
uniform vec3 uHorizon;
uniform vec3 uSkyTop;
uniform float uHaze;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
${NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition.xz - vWorld.xz);
  float near = 1.0 - smoothstep(40.0, 320.0, dist);
  vec2 q = vWorld.xz * 0.5;
  float r1 = noise(q + vec2(0.0, uTime * 0.9)) - noise(q * 2.3 - vec2(uTime * 0.6, 0.0));
  float r2 = noise(q.yx * 1.4 + vec2(uTime * 0.5)) - noise(q * 3.3 + vec2(0.0, uTime * 0.7));
  vec3 n = normalize(vNormal + vec3(r1, 0.0, r2) * (0.05 + 0.1 * near));
  float facing = clamp(dot(n, V), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 water = mix(uNear, uDeep, smoothstep(30.0, 600.0, dist));
  water *= 0.72 + 0.4 * clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  // Swell faces facing the viewer read darker, crests lighter: gives the sea its rhythm.
  water *= 0.9 + 0.25 * clamp(vCrest, -0.6, 0.8);
  vec3 reflected = reflect(-V, n);
  // Blue sky in the reflection, warming only toward the low sun.
  float sunward = pow(max(dot(normalize(reflected), uSunDir), 0.0), 6.0);
  vec3 sky = mix(uSkyTop * 0.95, uHorizon, 0.18 + 0.7 * sunward);
  vec3 color = mix(water, sky, fresnel * 0.55);
  vec3 h = normalize(uSunDir + V);
  float glint = pow(max(dot(n, h), 0.0), 500.0) * 7.0 + pow(max(dot(n, h), 0.0), 50.0) * 0.18;
  color += uSun * glint;
  // Whitecaps on the bigger crests out to sea.
  float cap = smoothstep(0.62, 0.95, vCrest) * smoothstep(0.5, 0.85, noise(vWorld.xz * 0.12 + vec2(0.0, uTime * 0.15)));
  color = mix(color, vec3(0.93, 0.97, 0.97), cap * 0.75);
  float haze = 1.0 - exp(-pow(dist * uHaze, 1.5));
  color = mix(color, uHorizon, clamp(haze, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
