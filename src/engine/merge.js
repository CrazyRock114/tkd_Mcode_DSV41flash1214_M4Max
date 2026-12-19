// Geometry batching helpers for the 3D worlds and the character rig
// (see AUDIT_REPORT_2026-12-17 · B3 draw-call reduction). Merging static
// meshes into one BufferGeometry per material cuts the per-frame draw calls
// while keeping the exact same transforms and materials.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEEP_ATTRS = ['position', 'normal', 'uv'];

function normalizeGeometry(geometry, matrix) {
  // RoundedBoxGeometry is non-indexed while Box/Plane/Cylinder/Sphere are
  // indexed; mergeGeometries needs them consistent, so convert all to non-indexed.
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (matrix) g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (!KEEP_ATTRS.includes(name)) g.deleteAttribute(name);
  }
  return g;
}

/** Compose a translation + XYZ-Euler rotation into a Matrix4. */
export function placedMatrix(x, y, z, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
}

/** placedMatrix applied inside a parent matrix (base × local). */
export function localMatrix(base, x, y, z, rx = 0, ry = 0, rz = 0) {
  return base.clone().multiply(placedMatrix(x, y, z, rx, ry, rz));
}

/** Merge [{ geometry, matrix }] into one BufferGeometry (null-safe). */
export function mergeTransformed(items) {
  const prepared = items.map((it) => normalizeGeometry(it.geometry, it.matrix));
  let merged = null;
  try {
    merged = mergeGeometries(prepared, false);
  } finally {
    prepared.forEach((g) => g.dispose());
  }
  if (!merged) throw new Error('mergeTransformed: incompatible geometries');
  return merged;
}

/**
 * Collects static geometry per material and builds one merged Mesh per
 * material into `parent`. Transforms are baked into the geometry.
 */
export class StaticBatch {
  constructor() {
    this.groups = new Map();
  }

  add(geometry, material, matrix = null, flags = {}) {
    let g = this.groups.get(material);
    if (!g) { g = { items: [], castShadow: false, receiveShadow: false }; this.groups.set(material, g); }
    g.items.push({ geometry, matrix });
    if (flags.castShadow) g.castShadow = true;
    if (flags.receiveShadow) g.receiveShadow = true;
    return this;
  }

  /** Add an existing mesh using its local matrix (optionally inside a parent matrix). */
  addMesh(mesh, parentMatrix = null) {
    mesh.updateMatrix();
    let m = mesh.matrix.clone();
    if (parentMatrix) m = new THREE.Matrix4().multiplyMatrices(parentMatrix, m);
    this.add(mesh.geometry, mesh.material, m, { castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow });
    return this;
  }

  /** Convenience: add a mesh placed with position/rotation/scale. */
  addPlaced(geometry, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}, flags = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(geometry, material, m, flags);
  }

  build(parent) {
    const out = [];
    for (const [material, g] of this.groups) {
      const geo = g.items.length === 1
        ? normalizeGeometry(g.items[0].geometry, g.items[0].matrix)
        : mergeTransformed(g.items);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = g.castShadow;
      mesh.receiveShadow = g.receiveShadow;
      mesh.frustumCulled = false;
      parent.add(mesh);
      out.push(mesh);
    }
    this.groups.clear();
    return out;
  }
}

/**
 * Merge the meshes of a rigid body segment into one mesh per material.
 * `preserve` lists meshes/groups that must stay individual (visibility
 * toggles, animated sub-groups). A preserved mesh that lived under a merged
 * mesh is re-parented to `unit` with its local transform baked.
 * Non-mesh child Groups are never descended into.
 */
export function mergeRigidUnit(unit, preserve = new Set()) {
  unit.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(unit.matrixWorld).invert();
  const buckets = new Map();
  const removed = [];
  const reparent = [];

  const visit = (mesh) => {
    const mat = mesh.material;
    if (!Array.isArray(mat)) {
      let b = buckets.get(mat);
      if (!b) { b = { items: [], castShadow: false }; buckets.set(mat, b); }
      const matrix = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      b.items.push({ geometry: mesh.geometry, matrix });
      if (mesh.castShadow) b.castShadow = true;
      removed.push(mesh);
    }
    for (const ch of [...mesh.children]) {
      if (preserve.has(ch)) {
        const local = new THREE.Matrix4().multiplyMatrices(inv, ch.matrixWorld);
        reparent.push({ obj: ch, local });
      } else if (ch.isMesh) {
        visit(ch);
      }
    }
  };

  for (const child of [...unit.children]) {
    if (preserve.has(child)) continue;
    if (child.isMesh) visit(child);
  }

  for (const r of reparent) {
    r.local.decompose(r.obj.position, r.obj.quaternion, r.obj.scale);
    unit.add(r.obj);
  }
  for (const m of removed) {
    if (m.parent) m.parent.remove(m);
  }
  for (const [material, b] of buckets) {
    const mesh = new THREE.Mesh(mergeTransformed(b.items), material);
    mesh.castShadow = b.castShadow;
    mesh.frustumCulled = false;
    unit.add(mesh);
  }
}
