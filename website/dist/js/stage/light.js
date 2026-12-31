/* A small photo studio: soft boxes in a pale room, turned into reflections. */
import {
  BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry
} from '../../vendor/three-r188.min.js';

export function studio(renderer) {
  const room = new Scene();
  room.add(new Mesh(
    new SphereGeometry(20, 24, 16),
    new ShaderMaterial({
      side: BackSide,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec3 vP;
        void main() {
          float h = normalize(vP).y;
          vec3 up = vec3(0.92), level = vec3(0.70, 0.71, 0.73), down = vec3(0.34, 0.33, 0.32);
          gl_FragColor = vec4(h > 0.0 ? mix(level, up, h) : mix(level, down, -h), 1.0);
        }`
    })
  ));
  const box = (x, y, z, w, h, power) => {
    const panel = new Mesh(new BoxGeometry(w, h, 0.1), new MeshBasicMaterial({ color: new Color(power, power, power) }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  box(-9, 11, -4, 8, 3.6, 13);
  box(9, 8, -9, 9, 1.6, 9);
  box(-13, 3, 4, 1.6, 9, 7);
  box(4, 12, 9, 10, 2.4, 4);
  const generator = new PMREMGenerator(renderer);
  const map = generator.fromScene(room, 0.02).texture;
  generator.dispose();
  return map;
}
