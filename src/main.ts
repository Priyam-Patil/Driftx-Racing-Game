import './style.css';
import { Game } from './game/Game';
import { audio } from './game/audio/SoundManager';
import { motion } from './game/systems/motionControls';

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

const settingsButton = document.querySelector<HTMLButtonElement>('#control-settings');
const settingsDialog = document.querySelector<HTMLDialogElement>('#motion-dialog');
const buttonMode = document.querySelector<HTMLButtonElement>('#button-mode');
const tiltMode = document.querySelector<HTMLButtonElement>('#tilt-mode');
const sensitivity = document.querySelector<HTMLInputElement>('#tilt-sensitivity');
const autoAcceleration = document.querySelector<HTMLInputElement>('#auto-acceleration');
const motionMessage = document.querySelector<HTMLElement>('#motion-message');
function refreshMotionSettings(): void {
  buttonMode?.setAttribute('aria-pressed', String(motion.preferences.mode === 'buttons'));
  tiltMode?.setAttribute('aria-pressed', String(motion.preferences.mode === 'tilt'));
  if (sensitivity) sensitivity.value = String(motion.preferences.sensitivity);
  if (autoAcceleration) autoAcceleration.checked = motion.preferences.autoAccelerate;
  if (motionMessage) motionMessage.textContent = motion.message;
  document.documentElement.classList.toggle('tilt-steering', motion.preferences.mode === 'tilt');
}
settingsButton?.addEventListener('click', () => {
  window.dispatchEvent(new Event('driftx:opensettings'));
  settingsDialog?.showModal();
});
buttonMode?.addEventListener('click', () => motion.selectButtons());
tiltMode?.addEventListener('click', () => {
  void motion.selectTilt().then(refreshMotionSettings);
});
sensitivity?.addEventListener('input', () => motion.setSensitivity(Number(sensitivity.value)));
autoAcceleration?.addEventListener('change', () =>
  motion.setAutoAccelerate(autoAcceleration.checked),
);
document.querySelector('#tilt-calibrate')?.addEventListener('click', () => motion.recalibrate());
window.addEventListener('driftx:controlchange', refreshMotionSettings);
refreshMotionSettings();
