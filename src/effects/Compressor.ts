import { Effect } from './Effect';

export class Compressor implements Effect {
  type = 'compressor';

  private _audioContext: AudioContext;
  private _input: GainNode;
  private _output: GainNode;
  private _compressor: DynamicsCompressorNode;
  private _makeupGain: GainNode;
  private _wet: number = 1;
  private _bypassed: boolean = false;
  private _makeupGainValue: number = 0;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._input = audioContext.createGain();
    this._output = audioContext.createGain();
    this._compressor = audioContext.createDynamicsCompressor();
    this._makeupGain = audioContext.createGain();

    this._compressor.threshold.value = -24;
    this._compressor.ratio.value = 4;
    this._compressor.attack.value = 0.01;
    this._compressor.release.value = 0.25;
    this._compressor.knee.value = 30;
    this._makeupGain.gain.value = 1;

    this._input.connect(this._compressor);
    this._compressor.connect(this._makeupGain);
    this._makeupGain.connect(this._output);
  }

  get input(): AudioNode {
    return this._input;
  }

  get output(): AudioNode {
    return this._output;
  }

  get wet(): number {
    return this._wet;
  }

  get bypassed(): boolean {
    return this._bypassed;
  }

  get reduction(): number {
    return this._compressor.reduction;
  }

  setWet(value: number): void {
    this._wet = Math.max(0, Math.min(1, value));
  }

  setBypassed(value: boolean): void {
    this._bypassed = value;
    if (value) {
      this._input.disconnect();
      this._input.connect(this._output);
    } else {
      this._input.disconnect();
      this._input.connect(this._compressor);
    }
  }

  setThreshold(value: number): void {
    this._compressor.threshold.setTargetAtTime(
      value,
      this._audioContext.currentTime,
      0.01
    );
  }

  setRatio(value: number): void {
    this._compressor.ratio.setTargetAtTime(
      value,
      this._audioContext.currentTime,
      0.01
    );
  }

  setAttack(value: number): void {
    this._compressor.attack.setTargetAtTime(
      value,
      this._audioContext.currentTime,
      0.01
    );
  }

  setRelease(value: number): void {
    this._compressor.release.setTargetAtTime(
      value,
      this._audioContext.currentTime,
      0.01
    );
  }

  setKnee(value: number): void {
    this._compressor.knee.setTargetAtTime(
      value,
      this._audioContext.currentTime,
      0.01
    );
  }

  setMakeupGain(db: number): void {
    this._makeupGainValue = db;
    const gain = Math.pow(10, db / 20);
    this._makeupGain.gain.setTargetAtTime(
      gain,
      this._audioContext.currentTime,
      0.01
    );
  }

  connect(node: AudioNode): void {
    this._output.connect(node);
  }

  disconnect(): void {
    this._output.disconnect();
  }

  dispose(): void {
    this._input.disconnect();
    this._output.disconnect();
  }
}
