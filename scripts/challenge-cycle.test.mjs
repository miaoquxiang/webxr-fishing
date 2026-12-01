import {it,expect} from 'vitest';
import {repeatChallengeCycle} from './challenge-cycle.mjs';
it('repeats only after real free play with a full cycle reserved before the deadline',()=>{
  expect(repeatChallengeCycle(1000,1800,60)).toBe(true);expect(repeatChallengeCycle(1440,1800,60)).toBe(true);expect(repeatChallengeCycle(1441,1800,60)).toBe(false);expect(repeatChallengeCycle(1000,1800,59)).toBe(false);expect(()=>repeatChallengeCycle(NaN,1800,60)).toThrow('cycle clocks');
});
