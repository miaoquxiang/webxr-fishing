import { BAY } from './bay-config.ts';

export const WIDE_BAY = {
  ...BAY,
  tilt: 3 * Math.PI / 180,
  water: { x: BAY.water.x, z: 1.50 },
  capture: { x: BAY.capture.x, z: 1.33 },
  outer: { x: BAY.outer.x, z: 1.65 },
  cannonZ: 1.57,
  maxFlight: 1.30,
} as const;

export function bankSeat(opposite = false) {
  return { x: 0, z: opposite ? -WIDE_BAY.cannonZ : WIDE_BAY.cannonZ, yaw: opposite ? Math.PI : 0 };
}

export function wideContains(point: {x:number;z:number}, water = false) {
  const bounds = water ? WIDE_BAY.water : WIDE_BAY.capture;
  return Math.abs(point.x) <= bounds.x && Math.abs(point.z) <= bounds.z;
}

export function wideFlight(target: {x:number;z:number}, seat = bankSeat()) {
  const range = Math.hypot(target.x - seat.x, target.z - seat.z);
  const far = WIDE_BAY.cannonZ + WIDE_BAY.capture.z;
  const near = far - 4 * WIDE_BAY.capture.z / 3;
  const fraction = Math.max(0, Math.min(1, (range - near) / (far - near)));
  return .60 + (WIDE_BAY.maxFlight - .60) * fraction;
}
