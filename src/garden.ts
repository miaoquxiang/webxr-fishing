import type { SpeciesId } from './game';
export const DECORATIONS = [
  { id: 'rock', name: '海礁', required: 0, size: 0.3 },
  { id: 'shell', name: '贝壳', required: 1, size: 0.22 },
  { id: 'coral', name: '珊瑚', required: 5, size: 0.32 },
  { id: 'barrel', name: '漂流木桶', required: 10, size: 0.23 },
  { id: 'reef', name: '珊瑚花园', required: 20, size: 0.36 },
  { id: 'chest', name: '珍宝箱', required: 30, size: 0.28 },
] as const;
export type DecorationId = typeof DECORATIONS[number]['id'];
export const GARDEN_SLOTS = [
  { x: -0.85, z: -0.47 }, { x: 0, z: -0.53 }, { x: 0.85, z: -0.47 },
  { x: -0.85, z: 0.48 }, { x: 0, z: 0.53 }, { x: 0.85, z: 0.48 },
] as const;
export interface Placement { decoration: DecorationId; rotation: number }
export type GardenLayout = (Placement | null)[];
export function emptyGarden(): GardenLayout { return GARDEN_SLOTS.map(() => null); }
export function totalCaptured(collection: Partial<Record<SpeciesId, number>>) { return Object.values(collection).reduce((a, b) => a + (b ?? 0), 0); }
export function placeDecoration(layout: GardenLayout, slot: number, id: DecorationId | 'remove', collection: Partial<Record<SpeciesId, number>>) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= GARDEN_SLOTS.length) return { accepted: false, reason: 'invalid-slot' };
  if (id === 'remove') { layout[slot] = null; return { accepted: true }; }
  const item = DECORATIONS.find(d => d.id === id);
  if (!item || totalCaptured(collection) < item.required) return { accepted: false, reason: 'locked' };
  layout[slot] = { decoration: id, rotation: 0 }; return { accepted: true };
}
export function rotateDecoration(layout: GardenLayout, slot: number) {
  const item = layout[slot]; if (!item) return false;
  item.rotation = (item.rotation + 1) % 4; return true;
}
