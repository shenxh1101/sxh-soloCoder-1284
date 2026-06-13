import { Transport } from '../audio/Transport';

export class TransportUI {
  private _container: HTMLElement;
  private _transport: Transport;
  private _playBtn: HTMLButtonElement | null = null;
  private _stopBtn: HTMLButtonElement | null = null;
  private _recordBtn: HTMLButtonElement | null = null;
  private _loopBtn: HTMLButtonElement | null = null;
  private _bpmInput: HTMLInputElement | null = null;
  private _positionDisplay: HTMLElement | null = null;
  private _rafId: number | null = null;
  private _onBpmChange: ((bpm: number) => void) | null = null;
  private _onLoopChange: ((looping: boolean) => void) | null = null;

  constructor(container: HTMLElement, transport: Transport) {
    this._container = container;
    this._transport = transport;
    this._buildUI();
    this._startPositionUpdate();
  }

  set onBpmChange(callback: ((bpm: number) => void) | null) {
    this._onBpmChange = callback;
  }

  set onLoopChange(callback: ((looping: boolean) => void) | null) {
    this._onLoopChange = callback;
  }

  private _buildUI(): void {
    this._container.innerHTML = '';
    this._container.style.display = 'flex';
    this._container.style.alignItems = 'center';
    this._container.style.gap = '12px';
    this._container.style.padding = '8px 16px';
    this._container.style.backgroundColor = '#0f0f1a';
    this._container.style.borderBottom = '1px solid #2a2a4a';

    const transportGroup = document.createElement('div');
    transportGroup.style.display = 'flex';
    transportGroup.style.gap = '6px';

    this._playBtn = this._createButton('▶', 'Play', () => {
      if (this._transport.state === 'playing') {
        this._transport.pause();
      } else {
        this._transport.play();
      }
      this._updatePlayButton();
    });
    this._playBtn.style.backgroundColor = '#22c55e';
    this._playBtn.style.color = '#fff';
    this._playBtn.style.minWidth = '44px';
    transportGroup.appendChild(this._playBtn);

    this._stopBtn = this._createButton('■', 'Stop', () => {
      this._transport.stop();
      this._updatePlayButton();
    });
    this._stopBtn.style.backgroundColor = '#ef4444';
    this._stopBtn.style.color = '#fff';
    transportGroup.appendChild(this._stopBtn);

    this._recordBtn = this._createButton('●', 'Record', () => {
      this._transport.record();
      this._updateRecordButton();
    });
    this._recordBtn.style.minWidth = '44px';
    transportGroup.appendChild(this._recordBtn);

    this._container.appendChild(transportGroup);

    const separator1 = document.createElement('div');
    separator1.style.width = '1px';
    separator1.style.height = '24px';
    separator1.style.backgroundColor = '#2a2a4a';
    this._container.appendChild(separator1);

    this._loopBtn = this._createButton('⟲', 'Loop', () => {
      this._transport.isLooping = !this._transport.isLooping;
      this._updateLoopButton();
      if (this._onLoopChange) {
        this._onLoopChange(this._transport.isLooping);
      }
    });
    this._loopBtn.style.width = '40px';
    this._container.appendChild(this._loopBtn);

    const separator2 = document.createElement('div');
    separator2.style.width = '1px';
    separator2.style.height = '24px';
    separator2.style.backgroundColor = '#2a2a4a';
    this._container.appendChild(separator2);

    const bpmGroup = document.createElement('div');
    bpmGroup.style.display = 'flex';
    bpmGroup.style.alignItems = 'center';
    bpmGroup.style.gap = '6px';

    const bpmLabel = document.createElement('label');
    bpmLabel.textContent = 'BPM';
    bpmLabel.style.fontSize = '11px';
    bpmLabel.style.color = '#888';
    bpmLabel.style.textTransform = 'uppercase';
    bpmLabel.style.fontWeight = 'bold';
    bpmGroup.appendChild(bpmLabel);

    this._bpmInput = document.createElement('input');
    this._bpmInput.type = 'number';
    this._bpmInput.value = String(this._transport.bpm);
    this._bpmInput.min = '20';
    this._bpmInput.max = '300';
    this._bpmInput.step = '1';
    this._bpmInput.style.width = '60px';
    this._bpmInput.style.padding = '4px 8px';
    this._bpmInput.style.fontSize = '14px';
    this._bpmInput.style.fontWeight = 'bold';
    this._bpmInput.style.textAlign = 'center';
    this._bpmInput.style.backgroundColor = '#1a1a2e';
    this._bpmInput.style.color = '#fff';
    this._bpmInput.style.border = '1px solid #3a3a5a';
    this._bpmInput.style.borderRadius = '4px';

    this._bpmInput.addEventListener('change', () => {
      const bpm = parseFloat(this._bpmInput?.value || '120');
      this._transport.bpm = Math.max(20, Math.min(300, bpm));
      if (this._onBpmChange) {
        this._onBpmChange(this._transport.bpm);
      }
    });

    bpmGroup.appendChild(this._bpmInput);
    this._container.appendChild(bpmGroup);

    const separator3 = document.createElement('div');
    separator3.style.width = '1px';
    separator3.style.height = '24px';
    separator3.style.backgroundColor = '#2a2a4a';
    this._container.appendChild(separator3);

    this._positionDisplay = document.createElement('div');
    this._positionDisplay.style.fontFamily = 'monospace';
    this._positionDisplay.style.fontSize = '18px';
    this._positionDisplay.style.fontWeight = 'bold';
    this._positionDisplay.style.color = '#6366f1';
    this._positionDisplay.style.padding = '4px 12px';
    this._positionDisplay.style.backgroundColor = '#0a0a14';
    this._positionDisplay.style.borderRadius = '4px';
    this._positionDisplay.style.minWidth = '120px';
    this._positionDisplay.style.textAlign = 'center';
    this._container.appendChild(this._positionDisplay);

    const spacer = document.createElement('div');
    spacer.style.flexGrow = '1';
    this._container.appendChild(spacer);

    const timeSigLabel = document.createElement('div');
    timeSigLabel.textContent = `${this._transport.timeSignature[0]}/${this._transport.timeSignature[1]}`;
    timeSigLabel.style.fontSize = '14px';
    timeSigLabel.style.color = '#888';
    timeSigLabel.style.fontWeight = 'bold';
    timeSigLabel.style.padding = '4px 12px';
    timeSigLabel.style.backgroundColor = '#1a1a2e';
    timeSigLabel.style.borderRadius = '4px';
    this._container.appendChild(timeSigLabel);
  }

  private _createButton(icon: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.innerHTML = icon;
    btn.title = title;
    btn.style.width = '36px';
    btn.style.height = '32px';
    btn.style.border = 'none';
    btn.style.borderRadius = '4px';
    btn.style.backgroundColor = '#2a2a4a';
    btn.style.color = '#ccc';
    btn.style.cursor = 'pointer';
    btn.style.fontSize = '14px';
    btn.style.display = 'flex';
    btn.style.alignItems = 'center';
    btn.style.justifyContent = 'center';
    btn.style.transition = 'all 0.15s';
    
    btn.addEventListener('click', onClick);
    
    btn.addEventListener('mouseenter', () => {
      btn.style.backgroundColor = '#3a3a5a';
    });
    btn.addEventListener('mouseleave', () => {
      if (!btn.classList.contains('active')) {
        btn.style.backgroundColor = '#2a2a4a';
      }
    });

    return btn;
  }

  private _updatePlayButton(): void {
    if (!this._playBtn) return;
    
    if (this._transport.state === 'playing' || this._transport.state === 'recording') {
      this._playBtn.innerHTML = '⏸';
      this._playBtn.style.backgroundColor = '#f59e0b';
    } else {
      this._playBtn.innerHTML = '▶';
      this._playBtn.style.backgroundColor = '#22c55e';
    }
  }

  private _updateRecordButton(): void {
    if (!this._recordBtn) return;
    
    if (this._transport.state === 'recording') {
      this._recordBtn.style.backgroundColor = '#ef4444';
      this._recordBtn.style.color = '#fff';
      this._recordBtn.classList.add('active');
    } else {
      this._recordBtn.style.backgroundColor = '#2a2a4a';
      this._recordBtn.style.color = '#ccc';
      this._recordBtn.classList.remove('active');
    }
  }

  private _updateLoopButton(): void {
    if (!this._loopBtn) return;
    
    if (this._transport.isLooping) {
      this._loopBtn.style.backgroundColor = '#8b5cf6';
      this._loopBtn.style.color = '#fff';
      this._loopBtn.classList.add('active');
    } else {
      this._loopBtn.style.backgroundColor = '#2a2a4a';
      this._loopBtn.style.color = '#ccc';
      this._loopBtn.classList.remove('active');
    }
  }

  private _startPositionUpdate(): void {
    const update = () => {
      this._updatePositionDisplay();
      this._rafId = requestAnimationFrame(update);
    };
    update();
  }

  private _updatePositionDisplay(): void {
    if (!this._positionDisplay) return;

    const position = this._transport.position;
    const beats = Math.floor(position);
    const bars = Math.floor(beats / 4) + 1;
    const beatInBar = (beats % 4) + 1;
    const ticks = Math.floor((position % 1) * 4);
    
    this._positionDisplay.textContent = 
      `${String(bars).padStart(2, '0')}:${String(beatInBar).padStart(2, '0')}:${String(ticks + 1).padStart(2, '0')}`;
  }

  updateBpmDisplay(): void {
    if (this._bpmInput) {
      this._bpmInput.value = String(this._transport.bpm);
    }
  }

  dispose(): void {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
    }
  }
}
