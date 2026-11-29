import { LatheGeometry, Vector2 } from "three";

/** A smooth map-pin teardrop, point down, as a surface of revolution. Its tip is at y = 0. Shared by the 3D scenes. */
export function teardropGeometry(radius = 0.2, height = 0.38, steps = 64) {
  const profile = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI;
    const x = radius * 1.2 * Math.sin(t) * Math.pow(Math.sin(t / 2), 1.5);
    profile.push(new Vector2(Math.max(x, 0.0001), height - height * Math.cos(t)));
  }
  return new LatheGeometry(profile, 72);
}
