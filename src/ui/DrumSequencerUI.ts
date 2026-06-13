import { DrumMachine } from '../instruments/DrumMachine';
import type { DrumPadConfig } from '../types';

export class DrumSequencerUI {
  private _container: HTMLElement;
  private _drumMachine: DrumMachine;
  private _stepCount: number = 16;
  private _currentStep: number = -1;
  private _onStepChange: ((step: number) => void) | null = null;
  private _onPatternChange: (() => void) | null = null;
  private _stepElements: HTMLElement[][] = [];
  private _padLabels: HTMLElement[] = [];

  constructor(container: HTMLElement, drumMachine: DrumMachine) {
    this._container = container;
    this._drumMachine = drumMachine;
    this._buildUI();
  }

  get drumMachine(): DrumMachine {
    return this._drumMachine;
  }

  set onStepChange(callback: ((step: number) => void) | null) {
    this._onStepChange = callback;
  }

  set onPatternChange(callback: (() => void) | null) {
    this._onPatternChange = callback;
  }

  set currentStep(step: number) {
    this._currentStep = step;
    this._updateStepHighlight();
  }

  private _buildUI(): void {
    this._container.innerHTML = '';
    this._container.style.display = 'flex';
    this._container.style.flexDirection = 'column';
    this._container.style.gap = '4px';
    this._container.style.padding = '8px';
    this._container.style.backgroundColor = '#1a1a2e';
    this._container.style.overflow = 'auto';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.padding = '4px 8px';
    
    const title = document.createElement('span');
    title.textContent = 'Drum Sequencer';
    title.style.color = '#aaa';
    title.style.fontSize = '12px';
    title.style.fontWeight = 'bold';
    title.style.textTransform = 'uppercase';
    header.appendChild(title);

    const stepNumbers = document.createElement('div');
    stepNumbers.style.display = 'grid';
    stepNumbers.style.gridTemplateColumns = `repeat(${this._stepCount}, 1fr)`;
    stepNumbers.style.gap = '2px';
    stepNumbers.style.width = `${this._stepCount * 24}px`;
    
    for (let i = 0; i < this._stepCount; i++) {
      const num = document.createElement('span');
      num.textContent = `${i + 1}`;
      num.style.textAlign = 'center';
      num.style.fontSize = '9px';
      num.style.color = i % 4 === 0 ? '#888' : '#555';
      num.style.width = '20px';
      stepNumbers.appendChild(num);
    }
    header.appendChild(stepNumbers);

    this._container.appendChild(header);

    const padsContainer = document.createElement('div');
    padsContainer.style.display = 'flex';
    padsContainer.style.flexDirection = 'column';
    padsContainer.style.gap = '3px';

    this._drumMachine.pads.forEach((pad, padIndex) => {
      const padRow = document.createElement('div');
      padRow.style.display = 'flex';
      padRow.style.alignItems = 'center';
      padRow.style.gap = '6px';

      const padLabel = document.createElement('div');
      padLabel.textContent = pad.name;
      padLabel.style.width = '70px';
      padLabel.style.fontSize = '11px';
      padLabel.style.color = '#ccc';
      padLabel.style.textAlign = 'right';
      padLabel.style.flexShrink = '0';
      padLabel.style.paddingRight = '4px';
      this._padLabels.push(padLabel);
      padRow.appendChild(padLabel);

      const stepsRow = document.createElement('div');
      stepsRow.style.display = 'flex';
      stepsRow.style.gap = '2px';
      this._stepElements[padIndex] = [];

      for (let step = 0; step < this._stepCount; step++) {
        const stepBtn = document.createElement('button');
        stepBtn.style.width = '20px';
        stepBtn.style.height = '20px';
        stepBtn.style.border = 'none';
        stepBtn.style.borderRadius = '2px';
        stepBtn.style.cursor = 'pointer';
        stepBtn.style.flexShrink = '0';
        
        this._updateStepButtonStyle(stepBtn, padIndex, step);
        
        stepBtn.addEventListener('click', () => {
          this._drumMachine.toggleStep(padIndex, step);
          this._updateStepButtonStyle(stepBtn, padIndex, step);
          if (this._onPatternChange) {
            this._onPatternChange();
          }
        });

        stepsRow.appendChild(stepBtn);
        this._stepElements[padIndex][step] = stepBtn;
      }

      padRow.appendChild(stepsRow);
      padsContainer.appendChild(padRow);
    });

    this._container.appendChild(padsContainer);
  }

  private _updateStepButtonStyle(btn: HTMLElement, padIndex: number, step: number): void {
    const active = this._drumMachine.getStep(padIndex, step);
    const isCurrentStep = step === this._currentStep;
    const isDownbeat = step % 4 === 0;

    if (active) {
      btn.style.backgroundColor = isCurrentStep ? '#818cf8' : '#6366f1';
      btn.style.boxShadow = isCurrentStep ? '0 0 8px #818cf8' : 'none';
    } else {
      btn.style.backgroundColor = isDownbeat ? '#3a3a5a' : '#2a2a4a';
      if (isCurrentStep) {
        btn.style.boxShadow = 'inset 0 0 4px #6366f1';
      } else {
        btn.style.boxShadow = 'none';
      }
    }
  }

  private _updateStepHighlight(): void {
    this._drumMachine.pads.forEach((_, padIndex) => {
      for (let step = 0; step < this._stepCount; step++) {
        const btn = this._stepElements[padIndex]?.[step];
        if (btn) {
          this._updateStepButtonStyle(btn, padIndex, step);
        }
      }
    });
  }

  updatePatternDisplay(): void {
    this._drumMachine.pads.forEach((_, padIndex) => {
      for (let step = 0; step < this._stepCount; step++) {
        const btn = this._stepElements[padIndex]?.[step];
        if (btn) {
          this._updateStepButtonStyle(btn, padIndex, step);
        }
      }
    });
  }

  clearPattern(): void {
    this._drumMachine.pads.forEach((_, padIndex) => {
      for (let step = 0; step < this._stepCount; step++) {
        this._drumMachine.setStep(padIndex, step, false);
      }
    });
    this.updatePatternDisplay();
    if (this._onPatternChange) {
      this._onPatternChange();
    }
  }
}
