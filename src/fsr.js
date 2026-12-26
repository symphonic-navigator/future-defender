// FSR 1 upscaling: brings the smaller picture of a lower quality tier back to the full resolution of the canvas.
//   EASU  edge-adaptive spatial upsampling: 12 taps, a Lanczos-like kernel turned along the local edge
//   RCAS  robust contrast-adaptive sharpening: 5 taps, backs off where the contrast is already high
// It runs as the last pass of the composer, on the finished, display-encoded picture (FSR 1 wants perceptual input).
// It does not make a frame cheaper by itself: the lower render scale does, FSR makes that look good.
//
// Taken over from Seraphfall (js/fsr.js, Apache License 2.0), which ported it from AMD FidelityFX Super Resolution 1.0
// (ffx_fsr1.h) by way of the three.js FSR1Node:
//   Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved. MIT licence
//   Copyright (c) 2010-2026 three.js authors. MIT licence
// The full licence text is in licenses/FSR1-LICENSE.txt.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CONFIG } from './config.js';

const VERT = /* glsl */`
void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

// both passes work on whole pixels
const EASU = /* glsl */`
uniform sampler2D tIn;
uniform vec2 uIn, uOut;     // input and output size in pixels
vec3 tap(ivec2 p) { return texelFetch(tIn, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; }
float luma(vec3 c) { return c.g + .5 * (c.r + c.b); }
// edge direction and strength of one of the four quadrants around the pixel; (a, b, c, d, e) = up, left, centre, right, down
void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) {
  float dx = d - b, lx = clamp(abs(dx) / max(max(abs(d - c), abs(c - b)), 1. / 65536.), 0., 1.);
  float dy = e - a, ly = clamp(abs(dy) / max(max(abs(e - c), abs(c - a)), 1. / 65536.), 0., 1.);
  dir += vec2(dx, dy) * w;
  len += (lx * lx + ly * ly) * w;
}
void add(inout vec3 sum, inout float wsum, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len;
  float d2 = min(dot(v, v), clp);
  float wb = .4 * d2 - 1., wa = lob * d2 - 1.;
  float w = (1.5625 * wb * wb - .5625) * wa * wa;
  sum += c * w; wsum += w;
}
void main() {
  vec2 pp = gl_FragCoord.xy * uIn / uOut - .5, fp = floor(pp), f = pp - fp;
  ivec2 p = ivec2(fp);
  //     b c
  //   e f g h
  //   i j k l
  //     n o
  vec3 b = tap(p + ivec2(0, -1)), c = tap(p + ivec2(1, -1));
  vec3 e = tap(p + ivec2(-1, 0)), F = tap(p), g = tap(p + ivec2(1, 0)), h = tap(p + ivec2(2, 0));
  vec3 i = tap(p + ivec2(-1, 1)), j = tap(p + ivec2(0, 1)), k = tap(p + ivec2(1, 1)), l = tap(p + ivec2(2, 1));
  vec3 n = tap(p + ivec2(0, 2)), o = tap(p + ivec2(1, 2));
  float bL = luma(b), cL = luma(c), eL = luma(e), fL = luma(F), gL = luma(g), hL = luma(h);
  float iL = luma(i), jL = luma(j), kL = luma(k), lL = luma(l), nL = luma(n), oL = luma(o);
  vec2 dir = vec2(0.); float len = 0.;
  edge(dir, len, (1. - f.x) * (1. - f.y), bL, eL, fL, gL, jL);
  edge(dir, len, f.x * (1. - f.y), cL, fL, gL, hL, kL);
  edge(dir, len, (1. - f.x) * f.y, fL, iL, jL, kL, nL);
  edge(dir, len, f.x * f.y, gL, jL, kL, lL, oL);
  float d2 = dot(dir, dir);
  dir = d2 < 1. / 32768. ? vec2(1., 0.) : dir * inversesqrt(d2);
  len *= .5; len *= len;
  float stretch = 1. / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1. + (stretch - 1.) * len, 1. - .5 * len);
  float lob = .5 - .29 * len, clp = 1. / lob;
  vec3 sum = vec3(0.); float w = 0.;
  add(sum, w, vec2(0., -1.) - f, dir, len2, lob, clp, b);
  add(sum, w, vec2(1., -1.) - f, dir, len2, lob, clp, c);
  add(sum, w, vec2(-1., 0.) - f, dir, len2, lob, clp, e);
  add(sum, w, -f, dir, len2, lob, clp, F);
  add(sum, w, vec2(1., 0.) - f, dir, len2, lob, clp, g);
  add(sum, w, vec2(2., 0.) - f, dir, len2, lob, clp, h);
  add(sum, w, vec2(-1., 1.) - f, dir, len2, lob, clp, i);
  add(sum, w, vec2(0., 1.) - f, dir, len2, lob, clp, j);
  add(sum, w, vec2(1., 1.) - f, dir, len2, lob, clp, k);
  add(sum, w, vec2(2., 1.) - f, dir, len2, lob, clp, l);
  add(sum, w, vec2(0., 2.) - f, dir, len2, lob, clp, n);
  add(sum, w, vec2(1., 2.) - f, dir, len2, lob, clp, o);
  // no ringing: stay within the four nearest pixels
  gl_FragColor = vec4(clamp(sum / w, min(min(F, g), min(j, k)), max(max(F, g), max(j, k))), 1.);
}`;

const RCAS = /* glsl */`
uniform sampler2D tIn;
uniform vec2 uIn;           // size of the picture
uniform float uSharp;       // exp2(-stops)
vec3 tap(ivec2 p) { return texelFetch(tIn, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 e = tap(p), b = tap(p + ivec2(0, -1)), d = tap(p + ivec2(-1, 0)), f = tap(p + ivec2(1, 0)), h = tap(p + ivec2(0, 1));
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  // how far the sharpening may go before a channel leaves 0..1 (guarded: pure black or white would divide by zero)
  vec3 toMin = min(mn, e) / max(4. * mx, 1e-4), toMax = (1. - max(mx, e)) / min(4. * mn - 4., -1e-4);
  vec3 lobe3 = max(-toMin, toMax);
  float lobe = max(-.1875, min(max(lobe3.r, max(lobe3.g, lobe3.b)), 0.)) * uSharp;
  gl_FragColor = vec4((lobe * (b + d + f + h) + e) / (4. * lobe + 1.), 1.);
}`;

const SMOOTH = /* glsl */`
uniform sampler2D tIn;
uniform vec2 uOut;
void main() { gl_FragColor = vec4(texture2D(tIn, gl_FragCoord.xy / uOut).rgb, 1.); }`;

/** Composer pass: reads the small picture, writes the canvas (or the write buffer) at the size given to `setOutput`. */
export class FsrPass extends Pass {
  constructor() {
    super();
    const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms: { tIn: { value: null }, ...uniforms },
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    const v2 = () => ({ value: new THREE.Vector2() });
    this.easu = make(EASU, { uIn: v2(), uOut: v2() });
    this.rcas = make(RCAS, { uIn: v2(), uSharp: { value: 1 } });
    this.smooth = make(SMOOTH, { uOut: v2() });
    this.quad = new FullScreenQuad(this.easu);
    this.big = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false });
    this.kind = 'fsr';           // 'fsr' | 'smooth' (plain bilinear, to compare)
    this.width = this.height = 4;
  }

  /** Size of the finished picture in pixels. The composer's own setSize only knows the small one. */
  setOutput(width, height) { this.width = width; this.height = height; this.big.setSize(width, height); }

  render(renderer, writeBuffer, readBuffer) {
    const target = this.renderToScreen ? null : writeBuffer;
    const draw = (material, input, to) => {
      material.uniforms.tIn.value = input.texture;
      this.quad.material = material;
      renderer.setRenderTarget(to);
      this.quad.render(renderer);
    };
    if (this.kind === 'smooth') {
      this.smooth.uniforms.uOut.value.set(this.width, this.height);
      draw(this.smooth, readBuffer, target);
      return;
    }
    this.easu.uniforms.uIn.value.set(readBuffer.width, readBuffer.height);
    this.easu.uniforms.uOut.value.set(this.width, this.height);
    draw(this.easu, readBuffer, this.big);
    const { sharp60, sharp85 } = CONFIG.fsr;
    const stops = sharp60 + (sharp85 - sharp60) * (readBuffer.width / this.width - 0.6) / 0.25;
    this.rcas.uniforms.uIn.value.set(this.width, this.height);
    this.rcas.uniforms.uSharp.value = 2 ** -Math.max(0, stops);
    draw(this.rcas, this.big, target);
  }

  /** Give the full-size buffer back while nothing is upscaled; it is allocated again on the next use. */
  release() { this.big.dispose(); }

  dispose() { this.big.dispose(); this.quad.dispose(); for (const m of [this.easu, this.rcas, this.smooth]) m.dispose(); }
}
