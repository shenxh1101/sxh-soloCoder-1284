import { Instrument } from './Instrument';
import { midiToFreq } from '../utils/audio';

interface SampleZone {
  rootNote: number;
  lowNote: number;
  highNote: number;
  buffer: AudioBuffer | null;
}

export class Sampler implements Instrument {
  private _audioContext: AudioContext;
  private _output: GainNode;
  private _volume: number = 0.6;
  private _samples: Map<number, SampleZone> = new Map();
  private _activeSources: Map<number, AudioBufferSourceNode> = new Map();
  private _nextZoneId: number = 0;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._output = audioContext.createGain();
    this._output.gain.value = this._volume;
  }

  get output(): AudioNode {
    return this._output;
  }

  setVolume(value: number): void {
    this._volume = value;
    this._output.gain.setTargetAtTime(value, this._audioContext.currentTime, 0.01);
  }

  getVolume(): number {
    return this._volume;
  }

  async loadSample(file: File, rootNote: number): Promise<void> {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await this._audioContext.decodeAudioData(arrayBuffer);
    
    const zone: SampleZone = {
      rootNote,
      lowNote: rootNote - 6,
      highNote: rootNote + 5,
      buffer: audioBuffer,
    };
    
    this._samples.set(this._nextZoneId++, zone);
    this._sortZones();
  }

  setSampleBuffer(rootNote: number, buffer: AudioBuffer): void {
    const zone: SampleZone = {
      rootNote,
      lowNote: rootNote - 6,
      highNote: rootNote + 5,
      buffer,
    };
    this._samples.set(this._nextZoneId++, zone);
    this._sortZones();
  }

  private _sortZones(): void {
    const zones = Array.from(this._samples.entries()).sort(
      (a, b) => a[1].rootNote - b[1].rootNote
    );
    this._samples.clear();
    zones.forEach(([id, zone]) => this._samples.set(id, zone));
  }

  private _findZone(midiNote: number): SampleZone | null {
    for (const zone of this._samples.values()) {
      if (midiNote >= zone.lowNote && midiNote <= zone.highNote) {
        return zone;
      }
    }
    return null;
  }

  noteOn(midiNote: number, velocity: number, time: number): void {
    const zone = this._findZone(midiNote);
    if (!zone || !zone.buffer) return;

    const source = this._audioContext.createBufferSource();
    source.buffer = zone.buffer;

    const pitchRatio = Math.pow(2, (midiNote - zone.rootNote) / 12);
    source.playbackRate.value = pitchRatio;

    const gain = this._audioContext.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.8, time + 0.01);

    source.connect(gain);
    gain.connect(this._output);

    source.start(time);
    
    this._activeSources.set(midiNote, source);

    source.onended = () => {
      this._activeSources.delete(midiNote);
    };
  }

  noteOff(midiNote: number, time: number): void {
    const source = this._activeSources.get(midiNote);
    if (source) {
      const gainNode = (source as any)._gainNode || source.connect as any;
      const stopTime = time + 0.05;
      try {
        source.stop(stopTime);
      } catch (e) {}
      this._activeSources.delete(midiNote);
    }
  }

  allNotesOff(time: number): void {
    this._activeSources.forEach((source) => {
      try {
        source.stop(time + 0.05);
      } catch (e) {}
    });
    this._activeSources.clear();
  }

  getSampleCount(): number {
    let count = 0;
    this._samples.forEach((zone) => {
      if (zone.buffer) count++;
    });
    return count;
  }

  clearSamples(): void {
    this.allNotesOff(this._audioContext.currentTime);
    this._samples.clear();
  }

  connect(node: AudioNode): void {
    this._output.connect(node);
  }

  disconnect(): void {
    this._output.disconnect();
  }

  dispose(): void {
    this.allNotesOff(this._audioContext.currentTime);
    this._output.disconnect();
    this._samples.clear();
  }
}
