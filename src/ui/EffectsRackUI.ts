import { Mixer } from '../audio/Mixer';
import { Track } from '../audio/Track';
import { Effect } from '../effects/Effect';
import type { EffectType } from '../types';

export class EffectsRackUI {
  private _container: HTMLElement;
  private _mixer: Mixer;
  private _trackId: string | null = null;
  private _onEffectChange: (() => void) | null = null;

  constructor(container: HTMLElement, mixer: Mixer) {
    this._container = container;
    this._mixer = mixer;
    this._buildUI();
  }

  set trackId(value: string | null) {
    this._trackId = value;
    this._rebuildRack();
  }

  set onEffectChange(callback: (() => void) | null) {
    this._onEffectChange = callback;
  }

  private _buildUI(): void {
    this._container.innerHTML = '';
    this._container.style.backgroundColor = '#0f0f1a';
    this._container.style.borderLeft = '1px solid #2a2a4a';
    this._container.style.overflow = 'auto';
    this._container.style.display = 'flex';
    this._container.style.flexDirection = 'column';

    const header = document.createElement('div');
    header.style.padding = '8px 12px';
    header.style.borderBottom = '1px solid #2a2a4a';
    header.style.backgroundColor = '#0a0a14';
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';

    const title = document.createElement('span');
    title.textContent = 'Effects Rack';
    title.style.fontSize = '12px';
    title.style.fontWeight = 'bold';
    title.style.color = '#888';
    title.style.textTransform = 'uppercase';
    header.appendChild(title);

    const addBtn = document.createElement('button');
    addBtn.innerHTML = '+ Add';
    addBtn.style.fontSize = '11px';
    addBtn.style.padding = '3px 8px';
    addBtn.style.backgroundColor = '#6366f1';
    addBtn.style.color = '#fff';
    addBtn.style.border = 'none';
    addBtn.style.borderRadius = '4px';
    addBtn.style.cursor = 'pointer';
    addBtn.addEventListener('click', () => this._addEffectDialog());
    header.appendChild(addBtn);

    this._container.appendChild(header);

    const effectsContainer = document.createElement('div');
    effectsContainer.className = 'effects-container';
    effectsContainer.style.flex = '1';
    effectsContainer.style.padding = '8px';
    effectsContainer.style.display = 'flex';
    effectsContainer.style.flexDirection = 'column';
    effectsContainer.style.gap = '8px';
    this._container.appendChild(effectsContainer);

    this._rebuildRack();
  }

  private _rebuildRack(): void {
    const container = this._container.querySelector('.effects-container');
    if (!container) return;

    container.innerHTML = '';

    if (!this._trackId) {
      const placeholder = document.createElement('div');
      placeholder.textContent = 'Select a track to view effects';
      placeholder.style.color = '#555';
      placeholder.style.fontSize = '12px';
      placeholder.style.textAlign = 'center';
      placeholder.style.padding = '20px';
      container.appendChild(placeholder);
      return;
    }

    const track = this._mixer.getTrack(this._trackId);
    if (!track) return;

    track.effects.forEach((effect, index) => {
      const effectCard = this._createEffectCard(effect, index, track);
      container.appendChild(effectCard);
    });

    if (track.effects.length === 0) {
      const placeholder = document.createElement('div');
      placeholder.textContent = 'No effects. Click + Add to add one.';
      placeholder.style.color = '#555';
      placeholder.style.fontSize = '12px';
      placeholder.style.textAlign = 'center';
      placeholder.style.padding = '20px';
      container.appendChild(placeholder);
    }
  }

  private _createEffectCard(effect: Effect, index: number, track: Track): HTMLElement {
    const card = document.createElement('div');
    card.style.backgroundColor = '#1a1a2e';
    card.style.border = '1px solid #2a2a4a';
    card.style.borderRadius = '6px';
    card.style.padding = '10px';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.marginBottom = '8px';

    const leftSide = document.createElement('div');
    leftSide.style.display = 'flex';
    leftSide.style.alignItems = 'center';
    leftSide.style.gap = '8px';

    const bypassBtn = document.createElement('button');
    bypassBtn.textContent = effect.bypassed ? 'OFF' : 'ON';
    bypassBtn.style.fontSize = '10px';
    bypassBtn.style.padding = '2px 6px';
    bypassBtn.style.border = 'none';
    bypassBtn.style.borderRadius = '3px';
    bypassBtn.style.cursor = 'pointer';
    bypassBtn.style.fontWeight = 'bold';
    bypassBtn.style.backgroundColor = effect.bypassed ? '#444' : '#22c55e';
    bypassBtn.style.color = '#fff';
    
    bypassBtn.addEventListener('click', () => {
      track.setEffectBypassed(index, !effect.bypassed);
      bypassBtn.textContent = effect.bypassed ? 'OFF' : 'ON';
      bypassBtn.style.backgroundColor = effect.bypassed ? '#444' : '#22c55e';
      if (this._onEffectChange) {
        this._onEffectChange();
      }
    });
    
    leftSide.appendChild(bypassBtn);

    const nameSpan = document.createElement('span');
    nameSpan.textContent = this._getEffectName(effect.type);
    nameSpan.style.color = '#ddd';
    nameSpan.style.fontSize = '12px';
    nameSpan.style.fontWeight = 'bold';
    leftSide.appendChild(nameSpan);

    header.appendChild(leftSide);

    const removeBtn = document.createElement('button');
    removeBtn.textContent = '×';
    removeBtn.style.background = 'none';
    removeBtn.style.border = 'none';
    removeBtn.style.color = '#666';
    removeBtn.style.fontSize = '16px';
    removeBtn.style.cursor = 'pointer';
    removeBtn.style.padding = '0 4px';
    removeBtn.addEventListener('click', () => {
      track.removeEffect(index);
      this._rebuildRack();
      if (this._onEffectChange) {
        this._onEffectChange();
      }
    });
    header.appendChild(removeBtn);

    card.appendChild(header);

    const controls = this._createEffectControls(effect);
    if (controls) {
      card.appendChild(controls);
    }

    return card;
  }

  private _createEffectControls(effect: Effect): HTMLElement | null {
    const controls = document.createElement('div');
    controls.style.display = 'flex';
    controls.style.flexDirection = 'column';
    controls.style.gap = '6px';

    const wetSlider = this._createSlider('Wet', effect.wet, 0, 1, 0.01, (value) => {
      effect.setWet(value);
    });
    controls.appendChild(wetSlider);

    switch (effect.type) {
      case 'reverb': {
        const reverb = effect as any;
        controls.appendChild(this._createSlider('Decay', 2, 0.1, 10, 0.1, (value) => {
          if (typeof reverb.setDecay === 'function') reverb.setDecay(value);
        }));
        controls.appendChild(this._createSlider('Pre-Delay', 0.01, 0, 1, 0.01, (value) => {
          if (typeof reverb.setPreDelay === 'function') reverb.setPreDelay(value);
        }));
        break;
      }
      case 'delay': {
        const delay = effect as any;
        controls.appendChild(this._createSlider('Time', 0.25, 0.01, 2, 0.01, (value) => {
          if (typeof delay.setTime === 'function') delay.setTime(value);
        }));
        controls.appendChild(this._createSlider('Feedback', 0.4, 0, 0.99, 0.01, (value) => {
          if (typeof delay.setFeedback === 'function') delay.setFeedback(value);
        }));
        controls.appendChild(this._createSlider('High Cut', 5000, 200, 20000, 100, (value) => {
          if (typeof delay.setHighCut === 'function') delay.setHighCut(value);
        }));
        break;
      }
      case 'distortion': {
        const dist = effect as any;
        controls.appendChild(this._createSlider('Amount', 50, 0, 100, 1, (value) => {
          if (typeof dist.setAmount === 'function') dist.setAmount(value);
        }));
        controls.appendChild(this._createSlider('Tone', 3000, 200, 20000, 100, (value) => {
          if (typeof dist.setTone === 'function') dist.setTone(value);
        }));
        break;
      }
      case 'compressor': {
        const comp = effect as any;
        controls.appendChild(this._createSlider('Threshold', -24, -60, 0, 1, (value) => {
          if (typeof comp.setThreshold === 'function') comp.setThreshold(value);
        }));
        controls.appendChild(this._createSlider('Ratio', 4, 1, 20, 0.5, (value) => {
          if (typeof comp.setRatio === 'function') comp.setRatio(value);
        }));
        controls.appendChild(this._createSlider('Attack', 0.01, 0.001, 0.1, 0.001, (value) => {
          if (typeof comp.setAttack === 'function') comp.setAttack(value);
        }));
        controls.appendChild(this._createSlider('Release', 0.25, 0.05, 1, 0.01, (value) => {
          if (typeof comp.setRelease === 'function') comp.setRelease(value);
        }));
        break;
      }
      case 'eq': {
        const eq = effect as any;
        const bandCount = eq.bandCount || 5;
        for (let i = 0; i < Math.min(bandCount, 3); i++) {
          const bandConfig = eq.getBandConfig?.(i);
          if (bandConfig) {
            const bandDiv = document.createElement('div');
            bandDiv.style.display = 'flex';
            bandDiv.style.gap = '4px';
            bandDiv.style.alignItems = 'center';
            
            const label = document.createElement('span');
            label.textContent = `EQ${i + 1}`;
            label.style.fontSize = '10px';
            label.style.color = '#888';
            label.style.width = '30px';
            bandDiv.appendChild(label);
            
            const gainSlider = document.createElement('input');
            gainSlider.type = 'range';
            gainSlider.min = '-12';
            gainSlider.max = '12';
            gainSlider.step = '0.5';
            gainSlider.value = String(bandConfig.gain);
            gainSlider.style.flex = '1';
            gainSlider.style.accentColor = '#8b5cf6';
            gainSlider.style.height = '4px';
            gainSlider.addEventListener('input', () => {
              eq.setBandGain(i, parseFloat(gainSlider.value));
            });
            bandDiv.appendChild(gainSlider);
            
            controls.appendChild(bandDiv);
          }
        }
        break;
      }
    }

    return controls;
  }

  private _createSlider(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void
  ): HTMLElement {
    const container = document.createElement('div');
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.gap = '8px';

    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.fontSize = '11px';
    labelEl.style.color = '#999';
    labelEl.style.width = '60px';
    container.appendChild(labelEl);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    slider.value = String(value);
    slider.style.flex = '1';
    slider.style.accentColor = '#6366f1';
    slider.style.height = '4px';
    slider.style.cursor = 'pointer';
    slider.addEventListener('input', () => {
      onChange(parseFloat(slider.value));
    });
    container.appendChild(slider);

    const valueEl = document.createElement('span');
    valueEl.textContent = value.toFixed(step < 1 ? 2 : 0);
    valueEl.style.fontSize = '10px';
    valueEl.style.color = '#888';
    valueEl.style.width = '40px';
    valueEl.style.textAlign = 'right';
    valueEl.style.fontFamily = 'monospace';
    
    slider.addEventListener('input', () => {
      const v = parseFloat(slider.value);
      valueEl.textContent = v.toFixed(step < 1 ? 2 : 0);
    });
    
    container.appendChild(valueEl);

    return container;
  }

  private _getEffectName(type: string): string {
    const names: Record<string, string> = {
      reverb: 'Reverb',
      delay: 'Delay',
      distortion: 'Distortion',
      compressor: 'Compressor',
      eq: 'EQ',
      sidechain: 'Sidechain',
    };
    return names[type] || type;
  }

  private _addEffectDialog(): void {
    if (!this._trackId) return;

    const types: EffectType[] = ['reverb', 'delay', 'distortion', 'compressor', 'eq', 'sidechain'];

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

    const title = document.createElement('h3');
    title.textContent = 'Add Effect';
    title.style.margin = '0 0 16px 0';
    title.style.color = '#fff';
    title.style.fontSize = '16px';
    dialog.appendChild(title);

    types.forEach((type) => {
      const btn = document.createElement('button');
      btn.textContent = this._getEffectName(type);
      btn.style.display = 'block';
      btn.style.width = '100%';
      btn.style.padding = '8px 12px';
      btn.style.marginBottom = '6px';
      btn.style.backgroundColor = '#2a2a4a';
      btn.style.color = '#fff';
      btn.style.border = 'none';
      btn.style.borderRadius = '4px';
      btn.style.cursor = 'pointer';
      btn.style.textAlign = 'left';
      btn.style.fontSize = '13px';
      
      btn.addEventListener('click', () => {
        const track = this._mixer.getTrack(this._trackId!);
        if (track) {
          track.addEffect(type);
          this._rebuildRack();
          if (this._onEffectChange) {
            this._onEffectChange();
          }
        }
        dialog.remove();
        overlay.remove();
      });

      dialog.appendChild(btn);
    });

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

  refresh(): void {
    this._rebuildRack();
  }
}
