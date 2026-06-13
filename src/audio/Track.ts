import { Instrument } from '../instruments/Instrument';
import { SubtractiveSynth } from '../instruments/SubtractiveSynth';
import { DrumMachine } from '../instruments/DrumMachine';
import { Sampler } from '../instruments/Sampler';
import { Effect } from '../effects/Effect';
import { Reverb } from '../effects/Reverb';
import { Delay } from '../effects/Delay';
import { Distortion } from '../effects/Distortion';
import { Compressor } from '../effects/Compressor';
import { EQ } from '../effects/EQ';
import { SideChainCompressor } from '../effects/SideChainCompressor';
import type { TrackConfig, InstrumentType, EffectType, Clip, Note } from '../types';
import { generateId } from '../utils/audio';

export class Track {
  private _audioContext: AudioContext;
  private _config: TrackConfig;
  private _instrument: Instrument | null = null;
  private _effects: Effect[] = [];
  private _volumeNode: GainNode;
  private _pannerNode: StereoPannerNode;
  private _inputGain: GainNode;
  private _analyser: AnalyserNode;

  constructor(audioContext: AudioContext, config: Partial<TrackConfig> = {}) {
    this._audioContext = audioContext;
    
    this._config = {
      id: config.id || generateId(),
      name: config.name || 'Track',
      instrumentType: config.instrumentType || 'subtractive',
      volume: config.volume !== undefined ? config.volume : 0.8,
      pan: config.pan || 0,
      muted: config.muted || false,
      solo: config.solo || false,
      armed: config.armed || false,
      color: config.color || this._randomColor(),
      clips: config.clips || [],
      effects: config.effects || [],
      automation: config.automation || [],
    };

    this._inputGain = audioContext.createGain();
    this._volumeNode = audioContext.createGain();
    this._pannerNode = audioContext.createStereoPanner();
    this._analyser = audioContext.createAnalyser();
    this._analyser.fftSize = 256;

    this._volumeNode.gain.value = this._config.muted ? 0 : this._config.volume;
    this._pannerNode.pan.value = this._config.pan;

    this._buildAudioGraph();
    this._createInstrument();
    this._createEffects();
  }

  private _randomColor(): string {
    const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#34495e'];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  private _buildAudioGraph(): void {
    this._inputGain.connect(this._volumeNode);
    this._volumeNode.connect(this._pannerNode);
    this._pannerNode.connect(this._analyser);
  }

  private _createInstrument(): void {
    if (this._instrument) {
      this._instrument.disconnect();
      this._instrument.dispose();
    }

    switch (this._config.instrumentType) {
      case 'subtractive':
        this._instrument = new SubtractiveSynth(this._audioContext);
        break;
      case 'drumMachine':
        this._instrument = new DrumMachine(this._audioContext);
        break;
      case 'sampler':
        this._instrument = new Sampler(this._audioContext);
        break;
    }

    if (this._instrument) {
      this._instrument.connect(this._inputGain);
    }
  }

  private _createEffects(): void {
    this._effects.forEach((effect) => {
      effect.disconnect();
      effect.dispose();
    });
    this._effects = [];

    this._config.effects.forEach((effectConfig) => {
      const effect = this._createEffect(effectConfig.type);
      if (effect) {
        effect.setBypassed(effectConfig.bypassed || false);
        this._effects.push(effect);
      }
    });

    this._reconnectEffects();
  }

  private _createEffect(type: EffectType): Effect | null {
    switch (type) {
      case 'reverb':
        return new Reverb(this._audioContext);
      case 'delay':
        return new Delay(this._audioContext);
      case 'distortion':
        return new Distortion(this._audioContext);
      case 'compressor':
        return new Compressor(this._audioContext);
      case 'eq':
        return new EQ(this._audioContext);
      case 'sidechain':
        return new SideChainCompressor(this._audioContext);
      default:
        return null;
    }
  }

  private _reconnectEffects(): void {
    if (this._instrument) {
      this._instrument.disconnect();
      
      if (this._effects.length === 0) {
        this._instrument.connect(this._inputGain);
      } else {
        this._instrument.connect(this._effects[0].input);
        
        for (let i = 0; i < this._effects.length - 1; i++) {
          this._effects[i].disconnect();
          this._effects[i].connect(this._effects[i + 1].input);
        }
        
        this._effects[this._effects.length - 1].disconnect();
        this._effects[this._effects.length - 1].connect(this._inputGain);
      }
    }
  }

  get id(): string {
    return this._config.id;
  }

  get name(): string {
    return this._config.name;
  }

  set name(value: string) {
    this._config.name = value;
  }

  get instrumentType(): InstrumentType {
    return this._config.instrumentType;
  }

  set instrumentType(value: InstrumentType) {
    this._config.instrumentType = value;
    this._createInstrument();
  }

  get instrument(): Instrument | null {
    return this._instrument;
  }

  get volume(): number {
    return this._config.volume;
  }

  set volume(value: number) {
    this._config.volume = Math.max(0, Math.min(1, value));
    if (!this._config.muted) {
      this._volumeNode.gain.setTargetAtTime(
        this._config.volume,
        this._audioContext.currentTime,
        0.01
      );
    }
  }

  get pan(): number {
    return this._config.pan;
  }

  set pan(value: number) {
    this._config.pan = Math.max(-1, Math.min(1, value));
    this._pannerNode.pan.setTargetAtTime(
      this._config.pan,
      this._audioContext.currentTime,
      0.01
    );
  }

  get muted(): boolean {
    return this._config.muted;
  }

  set muted(value: boolean) {
    this._config.muted = value;
    const targetGain = value ? 0 : this._config.volume;
    this._volumeNode.gain.setTargetAtTime(
      targetGain,
      this._audioContext.currentTime,
      0.02
    );
  }

  get solo(): boolean {
    return this._config.solo;
  }

  set solo(value: boolean) {
    this._config.solo = value;
  }

  get armed(): boolean {
    return this._config.armed;
  }

  set armed(value: boolean) {
    this._config.armed = value;
  }

  get color(): string {
    return this._config.color;
  }

  set color(value: string) {
    this._config.color = value;
  }

  get clips(): Clip[] {
    return this._config.clips;
  }

  set clips(value: Clip[]) {
    this._config.clips = value;
  }

  get effects(): Effect[] {
    return this._effects;
  }

  get effectConfigs(): { type: EffectType; config: any; bypassed: boolean }[] {
    return this._config.effects;
  }

  get output(): AudioNode {
    return this._analyser;
  }

  get analyser(): AnalyserNode {
    return this._analyser;
  }

  getLevel(): number {
    const dataArray = new Uint8Array(this._analyser.frequencyBinCount);
    this._analyser.getByteTimeDomainData(dataArray);
    
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const v = (dataArray[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / dataArray.length);
  }

  addClip(clip: Clip): void {
    this._config.clips.push(clip);
  }

  removeClip(clipId: string): void {
    this._config.clips = this._config.clips.filter((c) => c.id !== clipId);
  }

  addEffect(type: EffectType): void {
    const effect = this._createEffect(type);
    if (effect) {
      this._effects.push(effect);
      this._config.effects.push({ type, config: {}, bypassed: false });
      this._reconnectEffects();
    }
  }

  removeEffect(index: number): void {
    if (index >= 0 && index < this._effects.length) {
      this._effects[index].disconnect();
      this._effects[index].dispose();
      this._effects.splice(index, 1);
      this._config.effects.splice(index, 1);
      this._reconnectEffects();
    }
  }

  getEffect(index: number): Effect | null {
    return this._effects[index] || null;
  }

  setEffectBypassed(index: number, bypassed: boolean): void {
    if (this._effects[index]) {
      this._effects[index].setBypassed(bypassed);
      if (this._config.effects[index]) {
        this._config.effects[index].bypassed = bypassed;
      }
    }
  }

  noteOn(midiNote: number, velocity: number, time: number): void {
    if (this._instrument && !this._config.muted) {
      this._instrument.noteOn(midiNote, velocity, time);
    }
  }

  noteOff(midiNote: number, time: number): void {
    if (this._instrument) {
      this._instrument.noteOff(midiNote, time);
    }
  }

  allNotesOff(time: number): void {
    if (this._instrument) {
      this._instrument.allNotesOff(time);
    }
  }

  toConfig(): TrackConfig {
    return JSON.parse(JSON.stringify(this._config));
  }

  dispose(): void {
    if (this._instrument) {
      this._instrument.dispose();
    }
    this._effects.forEach((effect) => effect.dispose());
    this._inputGain.disconnect();
    this._volumeNode.disconnect();
    this._pannerNode.disconnect();
    this._analyser.disconnect();
  }
}
