export type ControlAction = 'left' | 'right' | 'accelerate' | 'brake' | 'nitro';

export interface ControlState {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
  nitro: boolean;
}

export const EMPTY_CONTROLS: ControlState = {
  left: false,
  right: false,
  accelerate: false,
  brake: false,
  nitro: false,
};

export class InputState {
  private readonly activePointers = new Map<string | number, ControlAction>();

  press(action: ControlAction, pointerId: string | number): void {
    this.activePointers.set(pointerId, action);
  }

  release(pointerId: string | number): void {
    this.activePointers.delete(pointerId);
  }

  reset(): void {
    this.activePointers.clear();
  }

  isPressed(action: ControlAction): boolean {
    return [...this.activePointers.values()].includes(action);
  }

  combine(keyboard: ControlState): ControlState {
    const result = { ...keyboard };
    for (const action of this.activePointers.values()) result[action] = true;
    return result;
  }
}
