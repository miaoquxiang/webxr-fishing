import assert from 'node:assert/strict';
export const CYCLE_MODES=['quantity','multi','giants','free'];
/** Leave a full challenge cycle and a free-play interval before the fixed phase deadline. */
export function repeatChallengeCycle(elapsedSeconds,phaseSeconds,freeSeconds){
  assert.ok([elapsedSeconds,phaseSeconds,freeSeconds].every(n=>Number.isFinite(n)&&n>=0),'cycle clocks must be finite nonnegative seconds');
  return freeSeconds>=60&&phaseSeconds-elapsedSeconds>=360;
}
