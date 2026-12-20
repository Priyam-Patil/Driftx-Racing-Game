export function countdownLabel(elapsedSeconds: number): '3' | '2' | '1' | 'GO' | 'DRIVE' {
  if (elapsedSeconds >= 3.45) return 'DRIVE';
  if (elapsedSeconds >= 3) return 'GO';
  if (elapsedSeconds >= 2) return '1';
  if (elapsedSeconds >= 1) return '2';
  return '3';
}
