export interface Instrument {
  output: AudioNode;
  noteOn(midiNote: number, velocity: number, time: number): void;
  noteOff(midiNote: number, time: number): void;
  allNotesOff(time: number): void;
  setVolume(value: number): void;
  getVolume(): number;
  connect(node: AudioNode): void;
  disconnect(): void;
  dispose(): void;
}
