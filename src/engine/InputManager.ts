export const VIRTUAL_WIDTH = 1280;
export const VIRTUAL_HEIGHT = 720;

// Buffered keyboard & mouse input mapped to virtual 1280x720 coordinates
export class InputManager {
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  private keysJustReleased = new Set<string>();

  public mouseX = VIRTUAL_WIDTH / 2;
  public mouseY = VIRTUAL_HEIGHT / 2;
  public mouseLeftDown = false;
  public mouseRightDown = false;
  public mouseLeftClicked = false;
  public mouseRightClicked = false;

  private onFirstGestureCallback?: () => void;
  private gestureTriggered = false;

  constructor(private readonly canvas?: HTMLCanvasElement) {
    if (typeof window !== 'undefined') {
      this.bindEvents();
    }
  }

  public onFirstGesture(cb: () => void): void {
    this.onFirstGestureCallback = cb;
  }

  private notifyGesture(): void {
    if (!this.gestureTriggered && this.onFirstGestureCallback) {
      this.gestureTriggered = true;
      this.onFirstGestureCallback();
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.notifyGesture();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keysDown.has(e.code)) {
        this.keysJustPressed.add(e.code);
      }
      this.keysDown.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
      this.keysJustReleased.add(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
    });

    if (this.canvas) {
      const updateMousePos = (clientX: number, clientY: number) => {
        const rect = this.canvas!.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          this.mouseX = ((clientX - rect.left) / rect.width) * VIRTUAL_WIDTH;
          this.mouseY = ((clientY - rect.top) / rect.height) * VIRTUAL_HEIGHT;
        }
      };

      this.canvas.addEventListener('mousemove', (e) => {
        updateMousePos(e.clientX, e.clientY);
      });

      this.canvas.addEventListener('mousedown', (e) => {
        this.notifyGesture();
        updateMousePos(e.clientX, e.clientY);
        if (e.button === 0) {
          this.mouseLeftDown = true;
          this.mouseLeftClicked = true;
        } else if (e.button === 2) {
          this.mouseRightDown = true;
          this.mouseRightClicked = true;
        }
      });

      this.canvas.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseLeftDown = false;
        if (e.button === 2) this.mouseRightDown = false;
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  public isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.keysJustPressed.has(code);
  }

  public wasReleased(code: string): boolean {
    return this.keysJustReleased.has(code);
  }

  // Високорівневі ігрові осі та дії
  public get moveAxisX(): number {
    const left = this.isDown('KeyA') || this.isDown('ArrowLeft') ? -1 : 0;
    const right = this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0;
    return left + right;
  }

  public get isCrouchDown(): boolean {
    return this.isDown('KeyS') || this.isDown('ArrowDown');
  }

  public get dropDownPressed(): boolean {
    return this.wasPressed('KeyS') || this.wasPressed('ArrowDown');
  }

  public get jumpPressed(): boolean {
    return this.wasPressed('Space') || this.wasPressed('KeyW') || this.wasPressed('ArrowUp');
  }

  public get jumpHeld(): boolean {
    return this.isDown('Space') || this.isDown('KeyW') || this.isDown('ArrowUp');
  }

  public get attackPressed(): boolean {
    return this.wasPressed('KeyJ') || this.wasPressed('KeyZ') || this.mouseLeftClicked;
  }

  public get tacoSkillPressed(): boolean {
    return (
      this.wasPressed('KeyK') ||
      this.wasPressed('ShiftLeft') ||
      this.wasPressed('ShiftRight') ||
      this.wasPressed('KeyX') ||
      this.mouseRightClicked
    );
  }

  public get fiestaPressed(): boolean {
    return this.wasPressed('KeyF');
  }

  public get interactPressed(): boolean {
    return this.wasPressed('KeyU') || this.wasPressed('Enter');
  }

  public get pausePressed(): boolean {
    return this.wasPressed('Escape') || this.wasPressed('KeyP');
  }

  /** Очищує одноразові події після фіксованого кроку оновлення */
  public endStep(): void {
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.mouseLeftClicked = false;
    this.mouseRightClicked = false;
  }
}
