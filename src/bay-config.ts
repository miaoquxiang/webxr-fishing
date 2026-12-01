/** Shared local-space contract; fish dimensions and net rules are not scaled here. */
export const BAY = {
  water: { x: 1.65, z: 1.05 }, outer: { x: 1.8, z: 1.2 },
  capture: { x: 1.45, z: .88 }, cannonZ: 1.12,
  channelWidth: .5, scale: .45, tilt: 25 * Math.PI / 180,
  diagonalFov: 45, referenceAspect: 16 / 9, margin: .10, centerDown:2*Math.PI/180,
} as const;
export function bayContains(p: {x:number;z:number}) {
  return Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<=BAY.capture.x&&Math.abs(p.z)<=BAY.capture.z;
}
