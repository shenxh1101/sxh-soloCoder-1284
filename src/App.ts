import { Mixer } from './audio/Mixer';
import { Transport } from './audio/Transport';
import { AudioScheduler } from './audio/AudioScheduler';
import { ProjectManager } from './audio/ProjectManager';
import { MIDIInputManager, VirtualKeyboard } from './audio/MIDIInput';
import { TransportUI } from './ui/TransportUI';
import { TrackListUI } from './ui/TrackListUI';
import { TimelineEditor } from './ui/TimelineEditor';
import { PianoRollEditor } from './ui/PianoRollEditor';
import { EffectsRackUI } from './ui/EffectsRackUI';
import { DrumSequencerUI } from './ui/DrumSequencerUI';
import { DrumMachine } from './instruments/DrumMachine';
import { generateId } from './utils/audio';
import type { Clip } from './types';

export class DAWApp {
  private _container: HTMLElement;
  private _audioContext: AudioContext | null = null;
  private _transport: Transport | null = null;
  private _scheduler: AudioScheduler | null = null;
  private _mixer: Mixer | null = null;
  private _projectManager: ProjectManager | null = null;
  private _midiInput: MIDIInputManager | null = null;
  private _virtualKeyboard: VirtualKeyboard | null = null;
  
  private _transportUI: TransportUI | null = null;
  private _trackListUI: TrackListUI | null = null;
  private _timelineEditor: TimelineEditor | null = null;
  private _pianoRollEditor: PianoRollEditor | null = null;
  private _effectsRackUI: EffectsRackUI | null = null;
  private _drumSequencerUI: DrumSequencerUI | null = null;
  
  private _selectedTrackId: string | null = null;
  private _selectedClip: Clip | null = null;
  private _isInitialized: boolean = false;

  constructor(container: HTMLElement) {
    this._container = container;
    this._buildLayout();
  }

  private _buildLayout(): void {
    this._container.innerHTML = `
      <div class="daw-app">
        <div class="daw-top-bar">
          <div class="daw-logo">🎹 Web DAW</div>
          <div class="daw-transport" id="transport-container"></div>
          <div class="daw-project-controls">
            <button id="btn-save">Save</button>
            <button id="btn-load">Load</button>
            <button id="btn-export">Export WAV</button>
            <input type="file" id="file-project" accept=".json" style="display:none">
          </div>
        </div>
        <div class="daw-main">
          <div class="daw-sidebar" id="tracklist-container"></div>
          <div class="daw-center">
            <div class="daw-timeline" id="timeline-container">
              <canvas id="timeline-canvas"></canvas>
            </div>
            <div class="daw-editor" id="editor-container">
              <div class="daw-editor-tabs">
                <button class="tab-btn active" data-tab="piano">Piano Roll</button>
                <button class="tab-btn" data-tab="drums">Drum Sequencer</button>
              </div>
              <div class="daw-editor-content">
                <div class="editor-panel active" id="panel-piano">
                  <div class="piano-roll-toolbar">
                    <button id="btn-quantize">Quantize</button>
                    <button id="btn-delete">Delete</button>
                    <label>
                      Velocity:
                      <input type="range" id="velocity-slider" min="0" max="1" step="0.01" value="0.8">
                    </label>
                  </div>
                  <canvas id="piano-canvas"></canvas>
                </div>
                <div class="editor-panel" id="panel-drums">
                  <div id="drum-sequencer-container"></div>
                </div>
              </div>
            </div>
          </div>
          <div class="daw-right-sidebar" id="effects-container"></div>
        </div>
        <div class="daw-bottom">
          <div id="virtual-keyboard"></div>
        </div>
      </div>
    `;

    this._setupEventListeners();
  }

  private _setupEventListeners(): void {
    const tabBtns = this._container.querySelectorAll('.tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = (e.target as HTMLElement).dataset.tab;
        this._switchTab(target || 'piano');
      });
    });

    const saveBtn = this._container.querySelector('#btn-save');
    saveBtn?.addEventListener('click', () => this._saveProject());

    const loadBtn = this._container.querySelector('#btn-load');
    loadBtn?.addEventListener('click', () => {
      this._container.querySelector<HTMLInputElement>('#file-project')?.click();
    });

    const fileInput = this._container.querySelector<HTMLInputElement>('#file-project');
    fileInput?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        this._loadProject(file);
      }
    });

    const exportBtn = this._container.querySelector('#btn-export');
    exportBtn?.addEventListener('click', () => this._exportWAV());

    const quantizeBtn = this._container.querySelector('#btn-quantize');
    quantizeBtn?.addEventListener('click', () => {
      this._pianoRollEditor?.quantizeAll();
    });

    const deleteBtn = this._container.querySelector('#btn-delete');
    deleteBtn?.addEventListener('click', () => {
      this._pianoRollEditor?.deleteSelected();
    });

    const velocitySlider = this._container.querySelector<HTMLInputElement>('#velocity-slider');
    velocitySlider?.addEventListener('input', () => {
      const value = parseFloat(velocitySlider.value);
      this._pianoRollEditor?.setSelectedVelocity(value);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        this._togglePlay();
      }
    });
  }

  private _switchTab(tab: string): void {
    const tabBtns = this._container.querySelectorAll('.tab-btn');
    tabBtns.forEach((btn) => {
      const isActive = (btn as HTMLElement).dataset.tab === tab;
      btn.classList.toggle('active', isActive);
    });

    const panels = this._container.querySelectorAll('.editor-panel');
    panels.forEach((panel) => {
      const isActive = panel.id === `panel-${tab}`;
      panel.classList.toggle('active', isActive);
    });
  }

  async init(): Promise<void> {
    if (this._isInitialized) return;

    this._audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
      sampleRate: 44100,
    });

    this._transport = new Transport(this._audioContext);
    this._scheduler = new AudioScheduler(this._audioContext, this._transport);
    this._mixer = new Mixer(this._audioContext, this._transport, this._scheduler);
    this._projectManager = new ProjectManager(this._audioContext, this._mixer);
    this._midiInput = new MIDIInputManager();

    const masterDest = this._audioContext.createGain();
    masterDest.gain.value = 0.8;
    masterDest.connect(this._audioContext.destination);
    this._mixer.masterOutput.connect(masterDest);

    this._mixer.addTrack({ name: 'Synth 1', instrumentType: 'subtractive' });
    this._mixer.addTrack({ name: 'Drums', instrumentType: 'drumMachine' });
    this._mixer.addTrack({ name: 'Synth 2', instrumentType: 'subtractive' });

    const drumTrack = this._mixer.tracks.find((t) => t.instrumentType === 'drumMachine');
    if (drumTrack) {
      const clip: Clip = {
        id: generateId(),
        name: 'Drum Pattern',
        start: 0,
        duration: 4,
        notes: [],
      };
      drumTrack.addClip(clip);
    }

    this._buildUI();

    this._setupMIDI();

    const firstTrack = this._mixer.tracks[0];
    if (firstTrack) {
      this._selectedTrackId = firstTrack.id;
      this._trackListUI?.selectTrack(firstTrack.id);
      this._effectsRackUI!.trackId = firstTrack.id;
    }

    this._isInitialized = true;

    this._startPlayhead();
  }

  private _buildUI(): void {
    const transportContainer = this._container.querySelector('#transport-container') as HTMLElement;
    this._transportUI = new TransportUI(transportContainer, this._transport!);

    const tracklistContainer = this._container.querySelector('#tracklist-container') as HTMLElement;
    tracklistContainer.style.width = '240px';
    tracklistContainer.style.minWidth = '240px';
    this._trackListUI = new TrackListUI(tracklistContainer, this._mixer!);
    
    this._trackListUI.onTrackSelect = (trackId) => {
      this._selectedTrackId = trackId;
      this._effectsRackUI!.trackId = trackId;
      this._updateDrumSequencer();
    };

    this._trackListUI.onTrackChange = () => {
      this._timelineEditor?.render();
    };

    const timelineCanvas = this._container.querySelector<HTMLCanvasElement>('#timeline-canvas')!;
    const timelineContainer = this._container.querySelector('#timeline-container') as HTMLElement;
    
    const timelineWidth = timelineContainer.clientWidth;
    const timelineHeight = 250;
    timelineCanvas.width = timelineWidth;
    timelineCanvas.height = timelineHeight;
    
    this._timelineEditor = new TimelineEditor(timelineCanvas, this._mixer!);
    
    this._timelineEditor.onClipSelect = (trackId, clip) => {
      this._selectedTrackId = trackId;
      this._selectedClip = clip;
      this._trackListUI?.selectTrack(trackId);
      this._effectsRackUI!.trackId = trackId;
      this._pianoRollEditor!.clip = clip;
      this._updateDrumSequencer();
    };

    const pianoCanvas = this._container.querySelector<HTMLCanvasElement>('#piano-canvas')!;
    const pianoContainer = this._container.querySelector('#panel-piano') as HTMLElement;
    
    const pianoWidth = pianoContainer.clientWidth || 800;
    const pianoHeight = 300;
    pianoCanvas.width = pianoWidth;
    pianoCanvas.height = pianoHeight;
    pianoCanvas.style.width = '100%';
    pianoCanvas.style.height = '300px';
    
    this._pianoRollEditor = new PianoRollEditor(pianoCanvas, {
      width: pianoWidth,
      height: pianoHeight,
      startNote: 36,
      endNote: 84,
    });

    this._pianoRollEditor.onNotePlay = (midiNote, velocity) => {
      if (this._selectedTrackId && this._mixer) {
        this._mixer.noteOn(this._selectedTrackId, midiNote, velocity);
        setTimeout(() => {
          this._mixer?.noteOff(this._selectedTrackId!, midiNote);
        }, 200);
      }
    };

    const effectsContainer = this._container.querySelector('#effects-container') as HTMLElement;
    effectsContainer.style.width = '260px';
    effectsContainer.style.minWidth = '260px';
    this._effectsRackUI = new EffectsRackUI(effectsContainer, this._mixer!);

    const drumContainer = this._container.querySelector('#drum-sequencer-container') as HTMLElement;
    const drumTrack = this._mixer!.tracks.find((t) => t.instrumentType === 'drumMachine');
    if (drumTrack && drumTrack.instrument instanceof DrumMachine) {
      this._drumSequencerUI = new DrumSequencerUI(drumContainer, drumTrack.instrument);
      this._drumSequencerUI.onPatternChange = () => {
      };
    }

    const keyboardContainer = this._container.querySelector('#virtual-keyboard') as HTMLElement;
    this._virtualKeyboard = new VirtualKeyboard({ octaves: 3, startOctave: 4 });
    this._virtualKeyboard.attach(keyboardContainer);

    this._virtualKeyboard.onNoteOn = (note, velocity) => {
      if (this._selectedTrackId && this._mixer && this._audioContext) {
        this._mixer.noteOn(this._selectedTrackId, note, velocity);
      }
    };

    this._virtualKeyboard.onNoteOff = (note) => {
      if (this._selectedTrackId && this._mixer && this._audioContext) {
        this._mixer.noteOff(this._selectedTrackId, note);
      }
    };

    window.addEventListener('resize', () => {
      this._onResize();
    });
  }

  private _onResize(): void {
    const timelineContainer = this._container.querySelector('#timeline-container') as HTMLElement;
    const timelineCanvas = this._container.querySelector<HTMLCanvasElement>('#timeline-canvas');
    
    if (timelineContainer && timelineCanvas) {
      const width = timelineContainer.clientWidth;
      this._timelineEditor?.resize(width, 250);
    }

    const pianoContainer = this._container.querySelector('#panel-piano') as HTMLElement;
    const pianoCanvas = this._container.querySelector<HTMLCanvasElement>('#piano-canvas');
    
    if (pianoContainer && pianoCanvas) {
      const width = pianoContainer.clientWidth;
      this._pianoRollEditor?.resize(width, 300);
    }
  }

  private _setupMIDI(): void {
    if (!this._midiInput) return;

    this._midiInput.init().then((success) => {
      if (success) {
        console.log('MIDI initialized. Inputs:', this._midiInput?.inputCount);
      }
    });

    this._midiInput.subscribe((msg) => {
      if (msg.type === 'noteOn' && msg.note !== undefined && msg.velocity !== undefined) {
        if (this._selectedTrackId && this._mixer) {
          this._mixer.noteOn(this._selectedTrackId, msg.note, msg.velocity);
        }
      } else if (msg.type === 'noteOff' && msg.note !== undefined) {
        if (this._selectedTrackId && this._mixer) {
          this._mixer.noteOff(this._selectedTrackId, msg.note);
        }
      }
    });
  }

  private _updateDrumSequencer(): void {
    const track = this._mixer?.getTrack(this._selectedTrackId || '');
    const drumContainer = this._container.querySelector('#drum-sequencer-container') as HTMLElement;
    
    if (track && drumContainer && track.instrument instanceof DrumMachine) {
      if (!this._drumSequencerUI || this._drumSequencerUI.drumMachine !== track.instrument) {
        drumContainer.innerHTML = '';
        this._drumSequencerUI = new DrumSequencerUI(drumContainer, track.instrument);
      }
    }
  }

  private _startPlayhead(): void {
    const update = () => {
      if (this._transport?.isPlaying) {
        const position = this._transport.position;
        if (this._timelineEditor) {
          this._timelineEditor.render();
        }
        if (this._pianoRollEditor) {
          this._pianoRollEditor.playhead = position;
        }
        
        const currentStep = Math.floor(position * 4) % 16;
        if (this._drumSequencerUI) {
          this._drumSequencerUI.currentStep = currentStep;
        }
      }
      requestAnimationFrame(update);
    };
    update();
  }

  private _togglePlay(): void {
    if (!this._transport) return;
    
    if (this._transport.state === 'stopped') {
      if (this._audioContext?.state === 'suspended') {
        this._audioContext.resume();
      }
      this._transport.play();
    } else {
      this._transport.stop();
      this._mixer?.allNotesOff();
    }
  }

  private _saveProject(): void {
    this._projectManager?.downloadProject();
  }

  private async _loadProject(file: File): Promise<void> {
    try {
      await this._projectManager?.loadFromFile(file);
      this._trackListUI?.refresh();
      this._timelineEditor?.render();
      this._effectsRackUI?.refresh();
      
      if (this._mixer?.tracks.length) {
        const firstTrack = this._mixer.tracks[0];
        this._selectedTrackId = firstTrack.id;
        this._trackListUI?.selectTrack(firstTrack.id);
        this._effectsRackUI!.trackId = firstTrack.id;
      }
    } catch (e) {
      alert('Failed to load project: ' + (e as Error).message);
    }
  }

  private async _exportWAV(): Promise<void> {
    const wasPlaying = this._transport?.isPlaying;
    if (wasPlaying) {
      this._transport?.stop();
    }

    const duration = 16;
    try {
      await this._projectManager?.downloadWAV(duration);
    } catch (e) {
      alert('Failed to export WAV: ' + (e as Error).message);
    }

    if (wasPlaying) {
      this._transport?.play();
    }
  }

  dispose(): void {
    this._mixer?.dispose();
    this._transportUI?.dispose();
    this._trackListUI?.dispose();
    this._virtualKeyboard?.dispose();
    this._midiInput?.dispose();
    this._audioContext?.close();
  }
}
