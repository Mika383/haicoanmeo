import { Light, Mesh, Sprite, SpotLight, DirectionalLight, ShaderMaterial, HemisphereLight, type PerspectiveCamera, type Scene } from "three";

/** Capture before attaching closing effects. Restore values without replacing GPU resources. */
export function captureRoom(scene: Scene, camera: PerspectiveCamera) {
  const nodes = new Set<import("three").Object3D>();
  const restore: (() => void)[] = [];
  const materials = new Set<import("three").Material>();
  scene.traverse(node => {
    nodes.add(node);
    const position = node.position.clone(), quaternion = node.quaternion.clone(), scale = node.scale.clone();
    const visible = node.visible;
    if (!node.userData.housePersistent) restore.push(() => { node.position.copy(position); node.quaternion.copy(quaternion); node.scale.copy(scale); node.visible = visible; });
    if (node instanceof Light) {
      const color = node.color.clone(), intensity = node.intensity;
      restore.push(() => { node.color.copy(color); node.intensity = intensity; });
    }
    if (node instanceof HemisphereLight) {
      const ground = node.groundColor.clone();
      restore.push(() => node.groundColor.copy(ground));
    }
    if (node instanceof SpotLight || node instanceof DirectionalLight) {
      const shadow = node.shadow;
      const bias = shadow.bias, normalBias = shadow.normalBias, radius = shadow.radius;
      const shadowCamera = shadow.camera.clone(), layers = shadow.camera.layers.mask;
      restore.push(() => {
        shadow.bias = bias; shadow.normalBias = normalBias; shadow.radius = radius;
        shadow.camera.position.copy(shadowCamera.position); shadow.camera.quaternion.copy(shadowCamera.quaternion);
        shadow.camera.projectionMatrix.copy(shadowCamera.projectionMatrix);
        shadow.camera.projectionMatrixInverse.copy(shadowCamera.projectionMatrixInverse);
        shadow.camera.near = shadowCamera.near; shadow.camera.far = shadowCamera.far;
        shadow.camera.layers.mask = layers; shadow.needsUpdate = true;
      });
    }
    if (node instanceof Mesh || node instanceof Sprite) {
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
    }
  });
  for (const material of materials) {
    if (material.userData.housePersistent) continue;
    if (material instanceof ShaderMaterial) {
      // ShaderMaterial.copy clones sampler textures. Pose snapshots must retain
      // sampler identity or every visit would allocate more GPU textures.
      const uniforms = Object.entries(material.uniforms).map(([key, uniform]) => {
        const value: unknown = uniform.value;
        return [key, value] as const;
      });
      restore.push(() => { for (const [key, value] of uniforms) material.uniforms[key].value = value; });
    } else {
      const saved = material.clone();
      restore.push(() => material.copy(saved));
    }
  }
  const savedCamera = camera.clone();
  const background = scene.background?.clone() ?? null;
  const fog = scene.fog?.clone() ?? null;
  return () => {
    scene.traverse(node => { if (!nodes.has(node)) node.visible = false; });
    for (const apply of restore) apply();
    camera.copy(savedCamera);
    scene.background = background;
    scene.fog = fog;
  };
}
