// Rendering helpers of the scene modules: Kosmotron's, and what is special to this game.
import * as THREE from 'three';

export { T, build, glowMaterial, part, setInstance } from 'kosmotron';

/** Bright unlit material that renders on top of the particle layer. */
export function hazardMaterial(color, boost = 1.6) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), transparent: true, depthWrite: true, fog: false });
  m.toneMapped = false;
  return m;
}

export const HAZARD_ORDER = 20;   // drawn after particles (order 10)
export const PARTICLE_ORDER = 10;
