import { beatsToSeconds } from '../utils/audio';

export type TransportState = 'stopped' | 'playing' | 'recording';

export interface TransportStateChangeEvent {
  state: TransportState;
  position: number;
}

export class Transport {
  private _state: TransportState = 'stopped';
  private _position: number = 0;
  private _bpm: number = 120;
  private _timeSignature: [number, number] = [4, 4];
  private _isLooping: boolean = false;
  private _loopStart: number = 0;
  private _loopEnd: number = 4;
  private _startTime: number = 0;
  private _startPosition: number = 0;
  private _audioContext: AudioContext;

  private _listeners: Set<(state: TransportStateChangeEvent) => void> = new Set();

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
  }

  get state(): TransportState {
    return this._state;
  }

  get isPlaying(): boolean {
    return this._state !== 'stopped';
  }

  get bpm(): number {
    return this._bpm;
  }

  set bpm(value: number) {
    const wasPlaying = this.isPlaying;
    if (wasPlaying) {
      this._updatePosition();
    }
    this._bpm = value;
    if (wasPlaying) {
      this._startTime = this._audioContext.currentTime;
      this._startPosition = this._position;
    }
    this._notify();
  }

  get timeSignature(): [number, number] {
    return this._timeSignature;
  }

  set timeSignature(value: [number, number]) {
    this._timeSignature = value;
    this._notify();
  }

  get isLooping(): boolean {
    return this._isLooping;
  }

  set isLooping(value: boolean) {
    this._isLooping = value;
    this._notify();
  }

  get loopStart(): number {
    return this._loopStart;
  }

  set loopStart(value: number) {
    this._loopStart = value;
    if (this._loopEnd < this._loopStart) {
      this._loopEnd = this._loopStart + 1;
    }
    this._notify();
  }

  get loopEnd(): number {
    return this._loopEnd;
  }

  set loopEnd(value: number) {
    this._loopEnd = value;
    if (this._loopStart > this._loopEnd) {
      this._loopStart = this._loopEnd - 1;
    }
    this._notify();
  }

  get position(): number {
    if (this._state === 'stopped') {
      return this._position;
    }
    return this._getCurrentPosition();
  }

  set position(value: number) {
    this._position = value;
    if (this._state !== 'stopped') {
      this._startTime = this._audioContext.currentTime;
      this._startPosition = value;
    }
    this._notify();
  }

  get positionSeconds(): number {
    return beatsToSeconds(this.position, this._bpm);
  }

  private _getCurrentPosition(): number {
    const elapsed = this._audioContext.currentTime - this._startTime;
    let pos = this._startPosition + (elapsed * this._bpm) / 60;
    
    if (this._isLooping && pos >= this._loopEnd) {
      const loopLength = this._loopEnd - this._loopStart;
      pos = this._loopStart + ((pos - this._loopStart) % loopLength);
      this._startPosition = pos;
      this._startTime = this._audioContext.currentTime;
    }
    
    return pos;
  }

  private _updatePosition(): void {
    this._position = this._getCurrentPosition();
  }

  play(): void {
    if (this._state !== 'stopped') return;
    this._state = 'playing';
    this._startTime = this._audioContext.currentTime;
    this._startPosition = this._position;
    this._notify();
  }

  stop(): void {
    if (this._state === 'stopped') return;
    this._updatePosition();
    this._state = 'stopped';
    this._position = 0;
    this._notify();
  }

  pause(): void {
    if (this._state !== 'playing') return;
    this._updatePosition();
    this._state = 'stopped';
    this._notify();
  }

  record(): void {
    if (this._state === 'recording') {
      this._state = 'playing';
    } else if (this._state === 'stopped') {
      this._state = 'recording';
      this._startTime = this._audioContext.currentTime;
      this._startPosition = this._position;
    } else {
      this._state = 'recording';
    }
    this._notify();
  }

  getScheduledTime(beatPosition: number): number {
    const beatOffset = beatPosition - this._startPosition;
    return this._startTime + beatsToSeconds(beatOffset, this._bpm);
  }

  subscribe(callback: (event: TransportStateChangeEvent) => void): () => void {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  private _notify(): void {
    const event: TransportStateChangeEvent = {
      state: this._state,
      position: this.position,
    };
    this._listeners.forEach((cb) => cb(event));
  }
}
