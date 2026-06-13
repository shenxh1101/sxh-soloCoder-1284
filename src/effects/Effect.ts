export interface Effect {
  type: string;
  input: AudioNode;
  output: AudioNode;
  wet: number;
  bypassed: boolean;
  setWet(value: number): void;
  setBypassed(value: boolean): void;
  connect(node: AudioNode): void;
  disconnect(): void;
  dispose(): void;
}
