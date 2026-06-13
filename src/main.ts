import { DAWApp } from './App';
import './style.css';

const appContainer = document.getElementById('app');

if (appContainer) {
  const daw = new DAWApp(appContainer);

  const startBtn = document.createElement('button');
  startBtn.textContent = 'Click to Start Web DAW';
  startBtn.style.position = 'fixed';
  startBtn.style.top = '50%';
  startBtn.style.left = '50%';
  startBtn.style.transform = 'translate(-50%, -50%)';
  startBtn.style.padding = '20px 40px';
  startBtn.style.fontSize = '20px';
  startBtn.style.backgroundColor = '#6366f1';
  startBtn.style.color = '#fff';
  startBtn.style.border = 'none';
  startBtn.style.borderRadius = '12px';
  startBtn.style.cursor = 'pointer';
  startBtn.style.zIndex = '9999';
  startBtn.style.boxShadow = '0 4px 20px rgba(99, 102, 241, 0.5)';
  startBtn.style.transition = 'transform 0.2s, box-shadow 0.2s';

  startBtn.addEventListener('mouseenter', () => {
    startBtn.style.transform = 'translate(-50%, -50%) scale(1.05)';
    startBtn.style.boxShadow = '0 6px 30px rgba(99, 102, 241, 0.6)';
  });

  startBtn.addEventListener('mouseleave', () => {
    startBtn.style.transform = 'translate(-50%, -50%)';
    startBtn.style.boxShadow = '0 4px 20px rgba(99, 102, 241, 0.5)';
  });

  startBtn.addEventListener('click', async () => {
    startBtn.textContent = 'Loading...';
    startBtn.disabled = true;
    
    try {
      await daw.init();
      startBtn.remove();
    } catch (e) {
      console.error('Failed to initialize DAW:', e);
      startBtn.textContent = 'Failed to start. Check console.';
      startBtn.style.backgroundColor = '#ef4444';
    }
  });

  document.body.appendChild(startBtn);
} else {
  console.error('App container not found');
}
