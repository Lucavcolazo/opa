/*
  Rayos de luz de las lámparas (de noche).
  Shader adaptado de <LightRays /> de React Bits (MIT, reactbits.dev), pasado a
  JS sin React: un solo canvas WebGL sobre la sala que dibuja un haz por cada
  lámpara que está en pantalla, apuntando hacia abajo, al cuadro.

  window.Rayos(canvas) → { dibujar(lamparas, t) } o null si no hay WebGL2.
  lamparas: [{ x, y, corte, alcance, abre, fuerza }] en píxeles de pantalla
  (corte: arriba de esa altura no hay luz; abre: qué tan ancho es el haz).
*/
window.Rayos = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;

  const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0); }`;

  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uScale;
uniform float uTime;
uniform vec2 uSource;
uniform vec2 uAim;
uniform float uReach;
uniform vec3 uColor;
uniform float uSpread;
uniform float uDensity;
uniform float uSharpness;
uniform float uGlow;
uniform float uHaze;
uniform float uOpacity;
uniform float uCut;
out vec4 fragColor;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float valueNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}
float shape(float strength, float width) {
  float edge = max(mix(0.5, 0.08, uSharpness), width);
  return mix(strength, smoothstep(0.62 - edge, 0.62 + edge, strength), uSharpness);
}
void main() {
  vec2 coord = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  // la luz sale por debajo de la lámpara: nada por encima
  if (coord.y < uCut) { fragColor = vec4(0.0); return; }
  vec2 delta = coord - uSource;
  float distance = length(delta);
  vec2 dir = delta / max(distance, 1e-4);
  float angle = dot(dir, uAim);
  float slope = fwidth(angle);
  float depth = distance / uReach;

  float source = exp(-depth * depth * 9.0) * 0.9 + exp(-depth * 3.2) * 0.25;
  float glowLight = uGlow * source * smoothstep(-0.2, 0.6, angle);
  float spread = pow(max(angle, 0.0), 1.0 / uSpread);
  float lengthFalloff = clamp(1.0 - depth, 0.0, 1.0);
  float fadeFalloff = clamp(1.0 - depth * 0.8, 0.35, 1.0);
  float envelope = spread * lengthFalloff * fadeFalloff;
  if ((envelope * 1.6 + glowLight) * uOpacity < 0.0015) { fragColor = vec4(0.0); return; }

  float phaseA = angle * 36.2214 * uDensity + uTime * 1.5;
  float phaseB = -angle * 21.11349 * uDensity + uTime * 1.5;
  float phaseC = angle * 22.3991 * uDensity + uTime * 1.1;
  float phaseD = -angle * 18.0234 * uDensity + uTime * 1.1;
  float strengthA = clamp(0.75 + 0.15 * sin(phaseA) + 0.2 * cos(phaseB), 0.0, 1.0);
  float strengthB = clamp(0.75 + 0.15 * sin(phaseC) + 0.2 * cos(phaseD), 0.0, 1.0);
  float widthA = abs(0.15 * 36.2214 * cos(phaseA) + 0.2 * 21.11349 * sin(phaseB)) * uDensity * slope;
  float widthB = abs(0.15 * 22.3991 * cos(phaseC) + 0.2 * 18.0234 * sin(phaseD)) * uDensity * slope;
  float rayLight = envelope * (0.5 * shape(strengthA, widthA) + 0.4 * shape(strengthB, widthB));

  // polvo en el aire que corta los rayos
  float around = atan(uAim.x * dir.y - uAim.y * dir.x, angle);
  vec2 drift = vec2(around * 2.2 + uTime * 0.035, depth * 2.6 - uTime * 0.11);
  float fog = 0.65 * valueNoise(drift * vec2(3.0, 1.0)) + 0.35 * valueNoise(drift * vec2(7.0, 2.3) + 4.1);
  rayLight *= mix(1.0, 0.25 + 1.2 * fog, uHaze);

  float light = (rayLight + glowLight) * uOpacity;
  float level = light < 0.75 ? light : 0.75 + 0.25 * (1.0 - exp(-(light - 0.75) / 0.25));
  vec3 shown = clamp(uColor * level, 0.0, 1.0) * level;
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  fragColor = vec4(clamp(shown + grain, 0.0, level), level);
}`;

  const compilar = (tipo, src) => {
    const sh = gl.createShader(tipo);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(sh)); return null; }
    return sh;
  };
  const vs = compilar(gl.VERTEX_SHADER, VERTEX), fs = compilar(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
    const info = gl.getActiveUniform(prog, i);
    u[info.name] = gl.getUniformLocation(prog, info.name);
  }
  const vao = gl.createVertexArray();

  // luz cálida de lámpara
  const COLOR = [1.0, 0.93, 0.82];
  let ratio = 1, ancho = 0, alto = 0, limpio = true;

  function medir() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    // resolución baja a propósito: los rayos son suaves y así anda bien en el celu
    ratio = Math.min(devicePixelRatio || 1, 1, Math.sqrt(1.1e6 / (w * h)));
    const cw = Math.max(1, Math.round(w * ratio)), ch = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ancho = w; alto = h;
  }
  medir();
  addEventListener('resize', medir);

  return {
    dibujar(lamparas, t) {
      if (!lamparas.length) {
        if (!limpio) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); limpio = true; }
        return;
      }
      limpio = false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u.uResolution, canvas.width, canvas.height);
      gl.uniform1f(u.uScale, ratio);
      gl.uniform1f(u.uTime, t);
      gl.uniform3f(u.uColor, COLOR[0], COLOR[1], COLOR[2]);
      gl.uniform2f(u.uAim, 0, 1);              // hacia abajo, al cuadro
      gl.uniform1f(u.uDensity, 1.1);
      gl.uniform1f(u.uSharpness, 0.3);
      gl.uniform1f(u.uGlow, 0);
      gl.uniform1f(u.uHaze, 0.5);
      for (const l of lamparas) {
        gl.uniform2f(u.uSource, l.x, l.y);
        gl.uniform1f(u.uReach, l.alcance);
        gl.uniform1f(u.uCut, l.corte);
        gl.uniform1f(u.uSpread, l.abre);
        gl.uniform1f(u.uOpacity, l.fuerza);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
  };
};
