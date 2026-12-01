/** Original synthesized audio: no remote media, playback begins with an explicit gesture. */
export class GameSound {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private attempted = false;
  private enabledByGesture = false;
  private beat = 0;
  readonly stats = { cues: 0, notes: 0, active: 0, failures: 0, prepared:false,prepareMs:0,unlocks:0,maxUnlockMs:0,maxResumeMs:0 };
  constructor(public level: number, private onError: (error: unknown) => void) {
    setInterval(() => {
      if (!this.enabledByGesture || this.context?.state !== 'running' || this.level === 0) return;
      const sequence = [130.81, 164.81, 196, 261.63, 146.83, 174.61, 220, 293.66];
      this.tone(sequence[this.beat++ % sequence.length], 1.8, 0.045, 'sine');
    }, 1800);
  }
  /** Startup work only: no resume, audible gain or notes before the first explicit gesture. */
  prepare() {
    if(this.context || this.attempted)return;
    const started=performance.now();
    try{this.initialize();this.stats.prepared=true;}
    catch(e){this.attempted=true;this.fail(e);}
    finally{this.stats.prepareMs=performance.now()-started;}
  }
  private initialize(){
    this.context??=new AudioContext();
    if(!this.output){this.output=this.context.createGain();this.output.gain.value=0;this.output.connect(this.context.destination);}
  }
  unlock() {
    if (this.attempted) return;
    this.attempted = true;
    const started=performance.now();this.stats.unlocks++;
    try {
      this.initialize();
      this.enabledByGesture=true;
      this.output!.gain.value = [0, 0.2, 0.45, 0.75][this.level];
      const resumeStarted=performance.now();
      void this.context!.resume().then(()=>{this.stats.maxResumeMs=Math.max(this.stats.maxResumeMs,performance.now()-resumeStarted);}).catch(e => this.fail(e));
    } catch (e) { this.fail(e); }
    finally{this.stats.maxUnlockMs=Math.max(this.stats.maxUnlockMs,performance.now()-started);}
  }
  private fail(error: unknown) { this.stats.failures++; this.onError(error); }
  setLevel(level: number) {
    this.level = level; this.attempted = false; this.unlock();
    if (this.output && this.context) this.output.gain.setTargetAtTime([0, 0.2, 0.45, 0.75][level], this.context.currentTime, 0.03);
  }
  cue(kind: 'cast' | 'hit' | 'capture' | 'complete' | 'loaded' | 'puff' | 'peek') {
    if (!this.enabledByGesture || this.context?.state !== 'running' || !this.level) return;
    this.stats.cues++;
    if(kind==='loaded'){this.tone(380,.07,.09,'triangle');return;}
    if(kind==='puff'||kind==='peek'){
      const puff=kind==='puff';
      this.tone(puff?260:510,.095,.10,'sine');
      this.tone(puff?420:350,.13,.075,'sine',.085);
      return;
    }
    const frequencies = kind === 'cast' ? [240, 360] : kind === 'hit' ? [180] : kind === 'capture' ? [523.25, 659.25, 783.99] : [523.25, 659.25, 783.99, 1046.5];
    frequencies.forEach((frequency, index) => this.tone(frequency, kind === 'cast' ? 0.12 : 0.32, 0.15, 'sine', index * 0.055));
  }
  private tone(frequency: number, duration: number, volume: number, type: OscillatorType, delay = 0) {
    if (!this.context || !this.output) return;
    const oscillator = this.context.createOscillator(); const envelope = this.context.createGain();
    const at = this.context.currentTime + delay;
    oscillator.type = type; oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, at); envelope.gain.linearRampToValueAtTime(volume, at + 0.025); envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope); envelope.connect(this.output); oscillator.start(at); oscillator.stop(at + duration + 0.05);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); this.stats.active--; };
    this.stats.notes++; this.stats.active++;
  }
}
