import { Mixer } from '../audio/Mixer';
import { Track } from '../audio/Track';
import type { InstrumentType } from '../types';

export class TrackListUI {
  private _container: HTMLElement;
  private _mixer: Mixer;
  private _selectedTrackId: string | null = null;
  private _trackElements: Map<string, HTMLElement> = new Map();
  private _onTrackSelect: ((trackId: string) => void) | null = null;
  private _onTrackChange: (() => void) | null = null;
  private _rafId: number | null = null;

  constructor(container: HTMLElement, mixer: Mixer) {
    this._container = container;
    this._mixer = mixer;
    this._buildUI();
    this._startLevelMeter();
  }

  set onTrackSelect(callback: ((trackId: string) => void) | null) {
    this._onTrackSelect = callback;
  }

  set onTrackChange(callback: (() => void) | null) {
    this._onTrackChange = callback;
  }

  get selectedTrackId(): string | null {
    return this._selectedTrackId;
  }

  selectTrack(trackId: string): void {
    this._selectedTrackId = trackId;
    this._updateSelection();
    if (this._onTrackSelect) {
      this._onTrackSelect(trackId);
    }
  }

  private _buildUI(): void {
    this._container.innerHTML = '';
    this._container.style.display = 'flex';
    this._container.style.flexDirection = 'column';
    this._container.style.backgroundColor = '#0f0f1a';
    this._container.style.borderRight = '1px solid #2a2a4a';
    this._container.style.overflow = 'auto';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.padding = '8px 12px';
    header.style.borderBottom = '1px solid #2a2a4a';
    header.style.backgroundColor = '#0a0a14';

    const title = document.createElement('span');
    title.textContent = 'Tracks';
    title.style.fontSize = '12px';
    title.style.fontWeight = 'bold';
    title.style.color = '#888';
    title.style.textTransform = 'uppercase';
    header.appendChild(title);

    const addBtn = document.createElement('button');
    addBtn.innerHTML = '+ Add Track';
    addBtn.style.fontSize = '11px';
    addBtn.style.padding = '4px 8px';
    addBtn.style.backgroundColor = '#6366f1';
    addBtn.style.color = '#fff';
    addBtn.style.border = 'none';
    addBtn.style.borderRadius = '4px';
    addBtn.style.cursor = 'pointer';
    addBtn.addEventListener('click', () => this._addTrackDialog());
    header.appendChild(addBtn);

    this._container.appendChild(header);

    this._rebuildTrackList();
  }

  private _addTrackDialog(): void {
    const types: { type: InstrumentType; name: string }[] = [
      { type: 'subtractive', name: 'Subtractive Synth' },
      { type: 'drumMachine', name: 'Drum Machine' },
      { type: 'sampler', name: 'Sampler' },
    ];

    const dialog = document.createElement('div');
    dialog.style.position = 'fixed';
    dialog.style.top = '50%';
    dialog.style.left = '50%';
    dialog.style.transform = 'translate(-50%, -50%)';
    dialog.style.backgroundColor = '#1a1a2e';
    dialog.style.border = '1px solid #3a3a5a';
    dialog.style.borderRadius = '8px';
    dialog.style.padding = '20px';
    dialog.style.zIndex = '1000';
    dialog.style.boxShadow = '0 10px 40px rgba(0,0,0,0.5)';

    const dialogTitle = document.createElement('h3');
    dialogTitle.textContent = 'Add Track';
    dialogTitle.style.margin = '0 0 16px 0';
    dialogTitle.style.color = '#fff';
    dialogTitle.style.fontSize = '16px';
    dialog.appendChild(dialogTitle);

    const typeList = document.createElement('div');
    typeList.style.display = 'flex';
    typeList.style.flexDirection = 'column';
    typeList.style.gap = '8px';

    types.forEach(({ type, name }) => {
      const btn = document.createElement('button');
      btn.textContent = name;
      btn.style.padding = '10px 16px';
      btn.style.backgroundColor = '#2a2a4a';
      btn.style.color = '#fff';
      btn.style.border = '1px solid #3a3a5a';
      btn.style.borderRadius = '4px';
      btn.style.cursor = 'pointer';
      btn.style.fontSize = '13px';
      btn.style.textAlign = 'left';
      
      btn.addEventListener('mouseenter', () => {
        btn.style.backgroundColor = '#3a3a5a';
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.backgroundColor = '#2a2a4a';
      });
      
      btn.addEventListener('click', () => {
        this._mixer.addTrack({
          name: `${name} ${this._mixer.tracks.length + 1}`,
          instrumentType: type,
        });
        dialog.remove();
        this._rebuildTrackList();
        if (this._onTrackChange) {
          this._onTrackChange();
        }
      });

      typeList.appendChild(btn);
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.marginTop = '12px';
    cancelBtn.style.padding = '6px 12px';
    cancelBtn.style.backgroundColor = 'transparent';
    cancelBtn.style.color = '#888';
    cancelBtn.style.border = '1px solid #3a3a5a';
    cancelBtn.style.borderRadius = '4px';
    cancelBtn.style.cursor = 'pointer';
    cancelBtn.style.fontSize = '12px';
    cancelBtn.style.width = '100%';
    cancelBtn.addEventListener('click', () => dialog.remove());
    typeList.appendChild(cancelBtn);

    dialog.appendChild(typeList);

    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
    overlay.style.zIndex = '999';
    overlay.addEventListener('click', () => {
      overlay.remove();
      dialog.remove();
    });

    document.body.appendChild(overlay);
    document.body.appendChild(dialog);
  }

  private _rebuildTrackList(): void {
    const existing = this._container.querySelector('.tracks-container');
    if (existing) existing.remove();

    const tracksContainer = document.createElement('div');
    tracksContainer.className = 'tracks-container';
    tracksContainer.style.display = 'flex';
    tracksContainer.style.flexDirection = 'column';
    tracksContainer.style.flex = '1';
    tracksContainer.style.overflow = 'auto';

    this._trackElements.clear();

    this._mixer.tracks.forEach((track) => {
      const trackEl = this._createTrackElement(track);
      tracksContainer.appendChild(trackEl);
      this._trackElements.set(track.id, trackEl);
    });

    this._container.appendChild(tracksContainer);
    this._updateSelection();
  }

  private _createTrackElement(track: Track): HTMLElement {
    const el = document.createElement('div');
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.padding = '8px';
    el.style.borderBottom = '1px solid #2a2a4a';
    el.style.cursor = 'pointer';
    el.style.transition = 'background-color 0.15s';
    el.style.position = 'relative';
    
    const colorStripe = document.createElement('div');
    colorStripe.style.position = 'absolute';
    colorStripe.style.left = '0';
    colorStripe.style.top = '0';
    colorStripe.style.bottom = '0';
    colorStripe.style.width = '3px';
    colorStripe.style.backgroundColor = track.color;
    el.appendChild(colorStripe);

    const headerRow = document.createElement('div');
    headerRow.style.display = 'flex';
    headerRow.style.alignItems = 'center';
    headerRow.style.gap = '6px';
    headerRow.style.paddingLeft = '8px';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = track.name;
    nameInput.style.flex = '1';
    nameInput.style.background = 'transparent';
    nameInput.style.border = 'none';
    nameInput.style.color = '#fff';
    nameInput.style.fontSize = '13px';
    nameInput.style.fontWeight = '500';
    nameInput.style.padding = '2px 4px';
    nameInput.style.borderRadius = '3px';
    nameInput.style.minWidth = '0';
    
    nameInput.addEventListener('change', () => {
      track.name = nameInput.value;
      if (this._onTrackChange) {
        this._onTrackChange();
      }
    });
    nameInput.addEventListener('focus', () => {
      nameInput.style.backgroundColor = '#2a2a4a';
    });
    nameInput.addEventListener('blur', () => {
      nameInput.style.backgroundColor = 'transparent';
    });
    
    headerRow.appendChild(nameInput);
    el.appendChild(headerRow);

    const controlsRow = document.createElement('div');
    controlsRow.style.display = 'flex';
    controlsRow.style.alignItems = 'center';
    controlsRow.style.gap = '4px';
    controlsRow.style.paddingLeft = '8px';
    controlsRow.style.marginTop = '4px';

    const muteBtn = this._createSmallButton('M', track.muted, () => {
      track.muted = !track.muted;
      muteBtn.classList.toggle('active', track.muted);
      muteBtn.style.backgroundColor = track.muted ? '#ef4444' : '#2a2a4a';
    });
    muteBtn.style.backgroundColor = track.muted ? '#ef4444' : '#2a2a4a';
    controlsRow.appendChild(muteBtn);

    const soloBtn = this._createSmallButton('S', track.solo, () => {
      track.solo = !track.solo;
      this._mixer.updateSolo();
      soloBtn.classList.toggle('active', track.solo);
      soloBtn.style.backgroundColor = track.solo ? '#f59e0b' : '#2a2a4a';
    });
    soloBtn.style.backgroundColor = track.solo ? '#f59e0b' : '#2a2a4a';
    controlsRow.appendChild(soloBtn);

    const armBtn = this._createSmallButton('R', track.armed, () => {
      track.armed = !track.armed;
      armBtn.classList.toggle('active', track.armed);
      armBtn.style.backgroundColor = track.armed ? '#ef4444' : '#2a2a4a';
    });
    armBtn.style.backgroundColor = track.armed ? '#ef4444' : '#2a2a4a';
    controlsRow.appendChild(armBtn);

    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.01';
    volSlider.value = String(track.volume);
    volSlider.style.flex = '1';
    volSlider.style.height = '4px';
    volSlider.style.accentColor = '#6366f1';
    volSlider.style.cursor = 'pointer';
    volSlider.addEventListener('input', () => {
      track.volume = parseFloat(volSlider.value);
    });
    controlsRow.appendChild(volSlider);

    const levelMeter = document.createElement('div');
    levelMeter.style.width = '6px';
    levelMeter.style.height = '16px';
    levelMeter.style.backgroundColor = '#1a1a2e';
    levelMeter.style.borderRadius = '2px';
    levelMeter.style.position = 'relative';
    levelMeter.style.overflow = 'hidden';
    
    const levelFill = document.createElement('div');
    levelFill.className = 'level-fill';
    levelFill.style.position = 'absolute';
    levelFill.style.bottom = '0';
    levelFill.style.left = '0';
    levelFill.style.right = '0';
    levelFill.style.height = '0%';
    levelFill.style.backgroundColor = '#22c55e';
    levelFill.style.transition = 'height 0.05s';
    levelMeter.appendChild(levelFill);
    controlsRow.appendChild(levelMeter);

    el.appendChild(controlsRow);

    const panRow = document.createElement('div');
    panRow.style.display = 'flex';
    panRow.style.alignItems = 'center';
    panRow.style.gap = '6px';
    panRow.style.paddingLeft = '8px';
    panRow.style.marginTop = '4px';

    const panLabel = document.createElement('span');
    panLabel.textContent = 'PAN';
    panLabel.style.fontSize = '10px';
    panLabel.style.color = '#666';
    panLabel.style.width = '24px';
    panRow.appendChild(panLabel);

    const panSlider = document.createElement('input');
    panSlider.type = 'range';
    panSlider.min = '-1';
    panSlider.max = '1';
    panSlider.step = '0.01';
    panSlider.value = String(track.pan);
    panSlider.style.flex = '1';
    panSlider.style.height = '3px';
    panSlider.style.accentColor = '#8b5cf6';
    panSlider.style.cursor = 'pointer';
    panSlider.addEventListener('input', () => {
      track.pan = parseFloat(panSlider.value);
    });
    panRow.appendChild(panSlider);

    el.appendChild(panRow);

    el.addEventListener('click', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      this.selectTrack(track.id);
    });

    el.dataset.trackId = track.id;

    return el;
  }

  private _createSmallButton(label: string, _active: boolean, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.style.width = '22px';
    btn.style.height = '20px';
    btn.style.border = 'none';
    btn.style.borderRadius = '3px';
    btn.style.backgroundColor = '#2a2a4a';
    btn.style.color = '#ccc';
    btn.style.cursor = 'pointer';
    btn.style.fontSize = '10px';
    btn.style.fontWeight = 'bold';
    btn.style.display = 'flex';
    btn.style.alignItems = 'center';
    btn.style.justifyContent = 'center';
    
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });

    return btn;
  }

  private _updateSelection(): void {
    this._trackElements.forEach((el, id) => {
      if (id === this._selectedTrackId) {
        el.style.backgroundColor = '#1e1e3a';
      } else {
        el.style.backgroundColor = 'transparent';
      }
    });
  }

  private _startLevelMeter(): void {
    const update = () => {
      this._mixer.tracks.forEach((track) => {
        const el = this._trackElements.get(track.id);
        if (el) {
          const levelFill = el.querySelector('.level-fill') as HTMLElement;
          if (levelFill) {
            const level = track.getLevel();
            const db = 20 * Math.log10(Math.max(level, 0.0001));
            const percentage = Math.min(100, Math.max(0, (db + 40) / 40 * 100));
            levelFill.style.height = `${percentage}%`;
            
            if (percentage > 90) {
              levelFill.style.backgroundColor = '#ef4444';
            } else if (percentage > 70) {
              levelFill.style.backgroundColor = '#f59e0b';
            } else {
              levelFill.style.backgroundColor = '#22c55e';
            }
          }
        }
      });
      this._rafId = requestAnimationFrame(update);
    };
    update();
  }

  refresh(): void {
    this._rebuildTrackList();
  }

  dispose(): void {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
    }
  }
}
