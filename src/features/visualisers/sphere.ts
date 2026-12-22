/**
 * Minimal sphere mesh + camera math for the 3D greyscale visualisers.
 *
 * The reference studio renders a subdivided sphere through Three.js; the suite
 * runs on its own shared WebGL1 surface, so this module supplies the same
 * `position` attribute stream and the `modelViewMatrix`, `projectionMatrix`
 * and `normalMatrix` uniforms the ported shaders expect.
 */

export type Mat4 = Float32Array;

export interface SphereMesh {
  positions: Float32Array;
  indices: Uint16Array;
  count: number;
}

/** UV sphere centred on the origin. */
export function sphereMesh(radius = 1.05, widthSegments = 128, heightSegments = 112): SphereMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= heightSegments; y += 1) {
    const v = y / heightSegments;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let x = 0; x <= widthSegments; x += 1) {
      const u = x / widthSegments;
      const theta = u * Math.PI * 2;
      positions.push(
        radius * sinPhi * Math.cos(theta),
        radius * cosPhi,
        radius * sinPhi * Math.sin(theta),
      );
    }
  }
  for (let y = 0; y < heightSegments; y += 1) {
    for (let x = 0; x < widthSegments; x += 1) {
      const a = y * (widthSegments + 1) + x;
      const b = a + widthSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint16Array(indices), count: indices.length };
}

export function perspective(fovDegrees: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan((fovDegrees * Math.PI) / 360);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const out = identity();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

function identity(): Mat4 {
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

/** Model matrix for a uniformly scaled, XYZ-rotated sphere. */
export function modelMatrix(scale: number, rotX: number, rotY: number, rotZ: number): Mat4 {
  const cx = Math.cos(rotX), sx = Math.sin(rotX);
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
  // R = Ry * Rx * Rz, then uniform scale.
  const m00 = cy * cz + sy * sx * sz;
  const m01 = -cy * sz + sy * sx * cz;
  const m02 = sy * cx;
  const m10 = cx * sz;
  const m11 = cx * cz;
  const m12 = -sx;
  const m20 = -sy * cz + cy * sx * sz;
  const m21 = sy * sz + cy * sx * cz;
  const m22 = cy * cx;
  const out = new Float32Array(16);
  out[0] = m00 * scale;
  out[1] = m10 * scale;
  out[2] = m20 * scale;
  out[4] = m01 * scale;
  out[5] = m11 * scale;
  out[6] = m21 * scale;
  out[8] = m02 * scale;
  out[9] = m12 * scale;
  out[10] = m22 * scale;
  out[15] = 1;
  return out;
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let value = 0;
      for (let k = 0; k < 4; k += 1) value += a[k * 4 + row]! * b[column * 4 + k]!;
      out[column * 4 + row] = value;
    }
  }
  return out;
}

/** Upper-left 3×3 of the model-view matrix (uniform scale leaves normals valid). */
export function normalMatrix(m: Mat4): Float32Array {
  return new Float32Array([m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!]);
}
