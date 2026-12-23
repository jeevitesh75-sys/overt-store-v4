// Small dependency-free WebGL renderer: each hanger is one subdivided cloth plane.
export const MESH = { x: 20, y: 28 };
const VS = `
attribute vec2 aUv;
attribute vec4 aOff;
uniform vec2 uView, uPivot, uSize, uAnchor, uShadow;
uniform float uSwing, uYaw, uBend, uPhase;
varying vec2 vUv; varying float vShade;
void main(){
  vUv = aUv;
  vec2 p = (aUv - uAnchor) * uSize;                       // local px, hook = origin
  float d = clamp((aUv.y - .12) / .88, 0., 1.);           // 0 at shoulders, 1 at hem
  float u = (aUv.x - .5) * 2.;
  p.x += uBend * d * d * uSize.y;                          // secondary cloth lag
  float z = sin(aUv.x * 9. + aUv.y * 4. + uPhase) * .022 * uSize.x * d
          + (1. - u * u) * .05 * uSize.x * d;              // body volume
  p += aOff.xy * uSize;                                    // simulated cloth
  z += aOff.z * uSize.x;
  float cy = cos(uYaw), sy = sin(uYaw);
  float x = p.x * cy + z * sy, zz = -p.x * sy + z * cy;
  float persp = 1. / (1. - zz / 2200.);
  x *= persp; float y = p.y * persp;
  float c = cos(uSwing), s = sin(uSwing);
  vec2 q = uPivot + vec2(x * c - y * s, x * s + y * c) + uShadow;
  float fold = cos(aUv.x * 9. + aUv.y * 4. + uPhase) * d;
  vShade = 1. + fold * (.035 + abs(sy) * .1) - abs(sy) * (.1 + u * .14 * sign(uYaw)) + aOff.w;
  gl_Position = vec4(q.x / uView.x * 2. - 1., 1. - q.y / uView.y * 2., 0., 1.);
}`;
const FS = `
precision mediump float;
uniform sampler2D uTex; uniform float uAlpha, uIsShadow, uSheen;
varying vec2 vUv; varying float vShade;
void main(){
  vec4 t = texture2D(uTex, vUv);                           // premultiplied
  if (uIsShadow > .5) { gl_FragColor = vec4(.09,.12,.16,1.) * t.a * .17 * uAlpha; return; }
  float band = exp(-pow((vUv.x + vUv.y * .35 - .62 - uSheen) * 5., 2.));
  vec3 col = t.rgb * vShade + band * .045 * t.a;
  gl_FragColor = vec4(col, t.a) * uAlpha;
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true, alpha: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog); gl.useProgram(prog);
  const NX = MESH.x, NY = MESH.y, v = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) v.push(i / NX, j / NY);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aUv');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const offBuf = gl.createBuffer(), off = gl.getAttribLocation(prog, 'aOff');
  gl.bindBuffer(gl.ARRAY_BUFFER, offBuf); gl.enableVertexAttribArray(off);
  gl.vertexAttribPointer(off, 4, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ['uView','uPivot','uSize','uAnchor','uShadow','uSwing','uYaw','uBend','uPhase','uTex','uAlpha','uIsShadow','uSheen'])
    U[n] = gl.getUniformLocation(prog, n);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let view = [1, 1];
  return {
    texture(source) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const pot = (n) => !(n & (n - 1));
      const mip = pot(source.width) && pot(source.height);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    },
    resize(w, h, dpr) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      view = [w, h]; gl.viewport(0, 0, canvas.width, canvas.height);
    },
    clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    draw(tex, o, shadowTex) {
      gl.uniform2f(U.uView, view[0], view[1]); gl.uniform2f(U.uPivot, o.x, o.y);
      gl.uniform2f(U.uSize, o.w, o.h); gl.uniform2f(U.uAnchor, 0.5, o.anchorY);
      gl.uniform1f(U.uSwing, o.swing); gl.uniform1f(U.uYaw, o.yaw); gl.uniform1f(U.uBend, o.bend);
      gl.bindBuffer(gl.ARRAY_BUFFER, offBuf); gl.bufferData(gl.ARRAY_BUFFER, o.offsets, gl.DYNAMIC_DRAW);
      gl.uniform1f(U.uPhase, o.phase);
      gl.uniform1f(U.uAlpha, o.alpha); gl.uniform1f(U.uSheen, o.swing * 2.5);
      if (shadowTex) {
        gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1f(U.uIsShadow, 1);
        gl.uniform2f(U.uShadow, o.w * 0.045, o.h * 0.02);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(U.uIsShadow, 0); gl.uniform2f(U.uShadow, 0, 0);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}
