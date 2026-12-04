import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { InputManager, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../../engine/InputManager';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { SaveManager } from '../../engine/SaveManager';
import { SceneManager } from '../../engine/SceneManager';
import { Rect, Scene } from '../../engine/Types';
import { LEVEL_BLUEPRINTS } from '../levels/LevelsData';
import { ELEMENT_ORDER, TACO_SPECS } from '../mechanics/TacoMechanics';
import { drawPixelButton, drawPixelPanel, pointInRect, wrapText } from '../ui/GameUI';

type MenuTab = 'main' | 'levels' | 'tacopedia' | 'settings';

export class MenuScene implements Scene {
  public readonly name = 'MenuScene';
  private tab: MenuTab = 'main';
  private animTime = 0;
  private selectedIndex = 0;
  private prevMouseX = -1;
  private prevMouseY = -1;

  constructor(
    private readonly input: InputManager,
    private readonly audio: AudioEngine,
    private readonly save: SaveManager,
    private readonly assets: AssetLoader,
    private readonly particles: ParticleSystem,
    private readonly scenes: SceneManager,
    private readonly onStartLevel: (levelId: number) => void
  ) {}

  public onEnter(): void {
    this.audio.setMusicMood('menu');
  }

  private getMainActions(): { label: string; accent: string; action: () => void }[] {
    const continueLvl = this.save.data.unlockedLevel;
    return [
      {
        label: continueLvl > 1 ? `Продовжити (Рівень ${continueLvl})` : 'Почати гру',
        accent: '#38b764',
        action: () => this.onStartLevel(continueLvl),
      },
      {
        label: 'Вибір рівня',
        accent: '#29adff',
        action: () => (this.tab = 'levels'),
      },
      {
        label: 'Такопедія (Довідник)',
        accent: '#f4b41b',
        action: () => (this.tab = 'tacopedia'),
      },
      {
        label: 'Налаштування',
        accent: '#e43b44',
        action: () => (this.tab = 'settings'),
      },
    ];
  }

  private getSettingsActions(): { label: string; action: () => void }[] {
    const s = this.save.data.settings;
    return [
      {
        label: `Гучність звуків (SFX): ${Math.round(s.sfxVolume * 100)}%`,
        action: () => {
          s.sfxVolume = Number(((s.sfxVolume + 0.25) % 1.25).toFixed(2));
          if (s.sfxVolume > 1) s.sfxVolume = 0;
          this.audio.sfxVolume = s.sfxVolume;
          this.save.save();
          this.audio.playTacoCollect();
        },
      },
      {
        label: `Гучність музики: ${Math.round(s.musicVolume * 100)}%`,
        action: () => {
          s.musicVolume = Number(((s.musicVolume + 0.2) % 1.0).toFixed(2));
          this.audio.musicVolume = s.musicVolume;
          this.save.save();
        },
      },
      {
        label: `Трясіння камери: ${s.screenShake ? 'УВІМК' : 'ВИМК'}`,
        action: () => {
          s.screenShake = !s.screenShake;
          this.save.save();
        },
      },
      {
        label: `Відображення хітбоксів [F2]: ${this.scenes.showHitboxes ? 'УВІМК' : 'ВИМК'}`,
        action: () => {
          this.scenes.showHitboxes = !this.scenes.showHitboxes;
        },
      },
      {
        label: `Оверлей FPS та фізики [F3]: ${this.scenes.showProfiler ? 'УВІМК' : 'ВИМК'}`,
        action: () => {
          this.scenes.showProfiler = !this.scenes.showProfiler;
          s.showProfiler = this.scenes.showProfiler;
          this.save.save();
        },
      },
      {
        label: 'Скинути збережений прогрес',
        action: () => {
          this.save.resetProgress();
          this.audio.playHurt();
        },
      },
    ];
  }

  // All input handled deterministically in update() before input.endStep()!
  public update(dt: number): void {
    this.animTime += dt;
    this.particles.update(dt);

    if (this.input.pausePressed && this.tab !== 'main') {
      this.tab = 'main';
      this.selectedIndex = 0;
      return;
    }

    const mouseMoved =
      Math.abs(this.input.mouseX - this.prevMouseX) > 1 ||
      Math.abs(this.input.mouseY - this.prevMouseY) > 1;
    this.prevMouseX = this.input.mouseX;
    this.prevMouseY = this.input.mouseY;

    if (this.tab === 'main') {
      const items = this.getMainActions();
      if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
        this.selectedIndex = (this.selectedIndex + 1) % items.length;
        this.audio.playSwitchElement(0);
      }
      if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
        this.selectedIndex = (this.selectedIndex + items.length - 1) % items.length;
        this.audio.playSwitchElement(0);
      }

      items.forEach((item, idx) => {
        const rect: Rect = { x: 72, y: 266 + idx * 62, w: 380, h: 50 };
        const hovered = pointInRect(this.input.mouseX, this.input.mouseY, rect);
        if (hovered && mouseMoved) {
          this.selectedIndex = idx;
        }
        if (hovered && this.input.mouseLeftClicked) {
          this.selectedIndex = idx;
          this.audio.playTacoCollect();
          item.action();
        }
      });

      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        this.audio.playTacoCollect();
        items[this.selectedIndex]?.action();
      }
    } else if (this.tab === 'levels') {
      if (this.input.mouseLeftClicked) {
        LEVEL_BLUEPRINTS.forEach((lvl, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cardX = 96 + col * 552;
          const cardY = 122 + row * 212;
          const playBtn: Rect = { x: cardX + 22, y: cardY + 130, w: 210, h: 42 };
          const unlocked = lvl.id <= this.save.data.unlockedLevel;
          if (unlocked && pointInRect(this.input.mouseX, this.input.mouseY, playBtn)) {
            this.audio.playTacoCollect();
            this.onStartLevel(lvl.id);
          }
        });

        const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: VIRTUAL_HEIGHT - 106, w: 240, h: 44 };
        if (pointInRect(this.input.mouseX, this.input.mouseY, backBtn)) {
          this.tab = 'main';
        }
      }
    } else if (this.tab === 'tacopedia') {
      const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: VIRTUAL_HEIGHT - 94, w: 240, h: 44 };
      if (this.input.mouseLeftClicked && pointInRect(this.input.mouseX, this.input.mouseY, backBtn)) {
        this.tab = 'main';
      }
    } else if (this.tab === 'settings') {
      if (this.input.mouseLeftClicked) {
        const rows = this.getSettingsActions();
        rows.forEach((r, idx) => {
          const btn: Rect = { x: 350, y: 158 + idx * 58, w: 580, h: 46 };
          if (pointInRect(this.input.mouseX, this.input.mouseY, btn)) {
            r.action();
          }
        });

        const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: 572, w: 240, h: 46 };
        if (pointInRect(this.input.mouseX, this.input.mouseY, backBtn)) {
          this.tab = 'main';
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    this.renderLivePixelDiorama(ctx);

    if (this.tab === 'main') {
      this.renderMainTab(ctx);
    } else if (this.tab === 'levels') {
      this.renderLevelsTab(ctx);
    } else if (this.tab === 'tacopedia') {
      this.renderTacopediaTab(ctx);
    } else {
      this.renderSettingsTab(ctx);
    }
  }

  private renderLivePixelDiorama(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#181425';
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    ctx.fillStyle = '#5a6988';
    for (let i = 0; i < 32; i++) {
      const sx = Math.round(((i * 173 - this.animTime * 12) % VIRTUAL_WIDTH + VIRTUAL_WIDTH) % VIRTUAL_WIDTH);
      const sy = (i * 67) % 360;
      ctx.fillRect(sx, sy, 3, 3);
    }

    const scroll = this.animTime * 45;
    ctx.fillStyle = '#20243a';
    ctx.beginPath();
    ctx.moveTo(0, VIRTUAL_HEIGHT);
    for (let x = 0; x <= VIRTUAL_WIDTH + 32; x += 32) {
      const h = 180 + Math.floor(Math.sin((x + scroll * 0.4) * 0.006) * 48);
      ctx.lineTo(x, VIRTUAL_HEIGHT - h);
    }
    ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#262b44';
    ctx.beginPath();
    ctx.moveTo(0, VIRTUAL_HEIGHT);
    for (let x = 0; x <= VIRTUAL_WIDTH + 32; x += 32) {
      const h = 128 + Math.floor(Math.cos((x + scroll * 0.8) * 0.01) * 28);
      ctx.lineTo(x, VIRTUAL_HEIGHT - h);
    }
    ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    const offset = Math.floor(scroll * 1.8) % 48;
    for (let c = -1; c <= Math.ceil(VIRTUAL_WIDTH / 48) + 1; c++) {
      const dx = c * 48 - offset;
      const worldCol = c + Math.floor((scroll * 1.8) / 48);
      this.assets.drawRegion(ctx, 'tileset', 0, 0, 16, 16, dx, VIRTUAL_HEIGHT - 96, 48, 48);
      this.assets.drawRegion(ctx, 'tileset', 16, 0, 16, 16, dx, VIRTUAL_HEIGHT - 48, 48, 48);
      if ((worldCol * 13 + 5) % 9 === 0) {
        this.assets.drawRegion(ctx, 'tileset', 16, 32, 16, 16, dx, VIRTUAL_HEIGHT - 141, 48, 48);
      } else if ((worldCol * 7 + 3) % 8 === 0) {
        this.assets.drawRegion(ctx, 'tileset', 0, 32, 16, 16, dx, VIRTUAL_HEIGHT - 141, 48, 48);
      }
    }

    const runFrame = 2 + (Math.floor(this.animTime * 10) % 2);
    this.assets.drawRegion(
      ctx,
      'entities',
      runFrame * 24,
      0,
      24,
      24,
      830,
      VIRTUAL_HEIGHT - 156,
      72,
      72
    );

    for (let i = 0; i < 3; i++) {
      const bob = Math.round(Math.sin(this.animTime * 4 + i) * 6);
      this.assets.drawRegion(
        ctx,
        'icons',
        (4 + i) * 16,
        0,
        16,
        16,
        960 + i * 76,
        VIRTUAL_HEIGHT - 154 + bob,
        36,
        36
      );
    }
  }

  private renderMainTab(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    ctx.fillStyle = '#0d0a14';
    ctx.font = '800 50px "Tektur", sans-serif';
    ctx.fillText('ЄДИНОРІГ ТА', 76, 134);
    ctx.fillText('СВЯЩЕННЕ ТАКО', 76, 192);

    ctx.fillStyle = '#f4b41b';
    ctx.fillText('ЄДИНОРІГ ТА', 72, 130);
    ctx.fillStyle = '#fff1e8';
    ctx.fillText('СВЯЩЕННЕ ТАКО', 72, 188);

    ctx.fillStyle = '#8b9bb4';
    ctx.font = '500 16px "Rubik", sans-serif';
    ctx.fillText('2D екшен-платформер про стихійні рецепти Веселкової Долини', 74, 226);

    const items = this.getMainActions();
    items.forEach((item, idx) => {
      const rect: Rect = { x: 72, y: 266 + idx * 62, w: 380, h: 50 };
      drawPixelButton(ctx, rect, item.label, this.selectedIndex === idx, item.accent);
    });

    drawPixelPanel(ctx, 740, 64, 468, 128, 'rgba(24, 20, 37, 0.92)', '#0d0a14', '#3a4466');
    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 16px "Tektur", sans-serif';
    ctx.fillText('ЖУРНАЛ ПРОХОДЖЕННЯ', 762, 92);

    ctx.fillStyle = '#e6e8f0';
    ctx.font = '500 13.5px "JetBrains Mono", monospace';
    ctx.fillText(`Відкрито рівнів:     ${this.save.data.unlockedLevel} / 4`, 762, 118);
    ctx.fillText(`Стихійних рецептів:  ${this.save.data.unlockedElements.length} / 4`, 762, 142);
    ctx.fillText(`Зібрано Золотих Тако: ${this.save.data.totalGoldenTacosFound}`, 762, 166);

    ctx.restore();
  }

  private renderLevelsTab(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    drawPixelPanel(ctx, 56, 44, VIRTUAL_WIDTH - 112, VIRTUAL_HEIGHT - 88, 'rgba(24, 20, 37, 0.96)', '#0d0a14', '#5a6988');

    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 30px "Tektur", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ВИБІР РІВНЯ', VIRTUAL_WIDTH * 0.5, 92);

    LEVEL_BLUEPRINTS.forEach((lvl, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const card: Rect = {
        x: 96 + col * 552,
        y: 122 + row * 212,
        w: 536,
        h: 190,
      };
      const unlocked = lvl.id <= this.save.data.unlockedLevel;
      const best = this.save.data.bestTimesSec[lvl.id];

      drawPixelPanel(
        ctx,
        card.x,
        card.y,
        card.w,
        card.h,
        unlocked ? '#201b30' : '#161422',
        '#0d0a14',
        unlocked ? '#5a6988' : '#2b3248'
      );

      ctx.fillStyle = unlocked ? '#fff1e8' : '#5a6988';
      ctx.font = '700 19px "Rubik", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(lvl.titleUk, card.x + 22, card.y + 36);

      ctx.fillStyle = '#8b9bb4';
      ctx.font = '400 14px "Rubik", sans-serif';
      wrapText(ctx, lvl.subtitleUk, card.x + 22, card.y + 66, card.w - 44, 20);

      ctx.fillStyle = '#f4b41b';
      ctx.font = '600 12.5px "JetBrains Mono", monospace';
      ctx.fillText(
        best !== undefined ? `Найкращий час: ${best}s` : 'Час: --',
        card.x + 22,
        card.y + 114
      );

      const playBtn: Rect = { x: card.x + 22, y: card.y + 130, w: 210, h: 42 };
      const hov = pointInRect(this.input.mouseX, this.input.mouseY, playBtn);
      drawPixelButton(ctx, playBtn, unlocked ? 'Запустити' : 'Закрито', hov, '#38b764', !unlocked);
    });

    const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: VIRTUAL_HEIGHT - 106, w: 240, h: 44 };
    const backHov = pointInRect(this.input.mouseX, this.input.mouseY, backBtn);
    drawPixelButton(ctx, backBtn, 'Назад [Esc]', backHov, '#e43b44');

    ctx.restore();
  }

  private renderTacopediaTab(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    drawPixelPanel(ctx, 44, 34, VIRTUAL_WIDTH - 88, VIRTUAL_HEIGHT - 68, 'rgba(24, 20, 37, 0.97)', '#0d0a14', '#5a6988');

    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 28px "Tektur", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ТАКОПЕДІЯ: СТИХІЇ ТА ПЕРСОНАЖІ', VIRTUAL_WIDTH * 0.5, 78);

    ELEMENT_ORDER.forEach((el, idx) => {
      const spec = TACO_SPECS[el];
      const cx = 68 + idx * 290;
      const cy = 100;

      drawPixelPanel(ctx, cx, cy, 274, 254, '#201b30', '#0d0a14', spec.primaryColor);
      this.assets.drawRegion(ctx, 'icons', spec.iconCol * 16, 0, 16, 16, cx + 113, cy + 14, 48, 48);

      ctx.fillStyle = spec.primaryColor;
      ctx.font = '700 16.5px "Rubik", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(spec.nameUk, cx + 137, cy + 80);

      ctx.fillStyle = '#f4b41b';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(`[${spec.hotkey}] ${spec.abilityNameUk}`, cx + 137, cy + 101);

      ctx.fillStyle = '#f1f5f9';
      ctx.font = '400 13.5px "Rubik", sans-serif';
      ctx.textAlign = 'left';
      wrapText(ctx, spec.descriptionUk, cx + 16, cy + 128, 242, 19);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 13px "Rubik", sans-serif';
      wrapText(ctx, `Порада: ${spec.tacticalTipUk}`, cx + 16, cy + 198, 242, 18);
    });

    const chars = [
      { id: 0 as const, name: 'Іскроріг', role: 'Головний герой, грива змінює стихію відповідно до Тако.' },
      { id: 1 as const, name: 'Шеф Халапеньйо', role: 'Хранитель стародавніх рецептів та власник фудтраків.' },
      { id: 2 as const, name: 'Директор Мега-Блендер', role: 'Керівник корпорації «Сіра Вівсянка», фінальний бос.' },
    ];

    chars.forEach((c, i) => {
      const bx = 68 + i * 386;
      const by = 372;
      drawPixelPanel(ctx, bx, by, 368, 124, '#1c182b', '#0d0a14', '#3a4466');
      this.assets.drawRegion(ctx, 'portraits', c.id * 32, 0, 32, 32, bx + 14, by + 14, 96, 96);

      ctx.fillStyle = '#f4b41b';
      ctx.font = '700 17px "Rubik", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.name, bx + 124, by + 40);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '400 14px "Rubik", sans-serif';
      wrapText(ctx, c.role, bx + 124, by + 66, 228, 20);
    });

    const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: VIRTUAL_HEIGHT - 94, w: 240, h: 44 };
    const backHov = pointInRect(this.input.mouseX, this.input.mouseY, backBtn);
    drawPixelButton(ctx, backBtn, 'Назад [Esc]', backHov, '#e43b44');

    ctx.restore();
  }

  private renderSettingsTab(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    drawPixelPanel(ctx, 250, 72, 780, 576, 'rgba(24, 20, 37, 0.97)', '#0d0a14', '#5a6988');

    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 28px "Tektur", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('НАЛАШТУВАННЯ', VIRTUAL_WIDTH * 0.5, 124);

    const rows = this.getSettingsActions();
    rows.forEach((r, idx) => {
      const btn: Rect = { x: 350, y: 158 + idx * 58, w: 580, h: 46 };
      const hov = pointInRect(this.input.mouseX, this.input.mouseY, btn);
      drawPixelButton(ctx, btn, r.label, hov, idx === 5 ? '#e43b44' : '#29adff');
    });

    const backBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: 572, w: 240, h: 46 };
    const backHov = pointInRect(this.input.mouseX, this.input.mouseY, backBtn);
    drawPixelButton(ctx, backBtn, 'Назад [Esc]', backHov, '#38b764');

    ctx.restore();
  }
}
