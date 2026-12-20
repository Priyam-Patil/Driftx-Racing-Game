import './style.css';
import { Game } from './game/Game';
import { audio } from './game/audio/SoundManager';

new Game('game');

const soundToggle = document.querySelector<HTMLButtonElement>('#sound-toggle');
function refreshSoundButton(): void {
  if (!soundToggle) return;
  const label = audio.isEnabled() ? 'SOUND ON' : 'SOUND OFF';
  soundToggle.setAttribute('aria-label', audio.isEnabled() ? 'Sound On' : 'Sound Off');
  soundToggle.setAttribute('aria-pressed', String(audio.isEnabled()));
  soundToggle.querySelector('.sound-label')!.textContent = label;
  soundToggle.classList.toggle('is-off', !audio.isEnabled());
}

soundToggle?.addEventListener('click', () => {
  audio.toggle();
  audio.play('click');
});
window.addEventListener('driftx:soundchange', refreshSoundButton);
refreshSoundButton();
