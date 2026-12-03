import { AssetLoader } from './engine/AssetLoader';
import { AudioEngine } from './engine/AudioEngine';
import { GameLoop } from './engine/GameLoop';
import { InputManager, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './engine/InputManager';
import { ParticleSystem } from './engine/ParticleSystem';
import { SaveManager } from './engine/SaveManager';
import { SceneManager } from './engine/SceneManager';
import { MenuScene } from './game/scenes/MenuScene';
import { PlayScene } from './game/scenes/PlayScene';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas #game-canvas not found');
  }

  // alpha: false unlocks hardware DirectFlip / opaque GPU swapchain in Chromium
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('2D context unavailable');
  }

  let currentDpr = 1;
  const updateCanvasDpi = () => {
    const rect = canvas.getBoundingClientRect();
    const nativeDpr = window.devicePixelRatio || 1;
    // Match physical display size cleanly without over-rendering unused pixels
    const displayW = rect.width > 0 ? rect.width * nativeDpr : VIRTUAL_WIDTH * nativeDpr;
    currentDpr = Math.max(1, Math.min(2, displayW / VIRTUAL_WIDTH));
    const targetW = Math.round(VIRTUAL_WIDTH * currentDpr);
    const targetH = Math.round(VIRTUAL_HEIGHT * currentDpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  };
  updateCanvasDpi();
  window.addEventListener('resize', updateCanvasDpi);

  const save = new SaveManager();
  const audio = new AudioEngine();
  audio.sfxVolume = save.data.settings.sfxVolume;
  audio.musicVolume = save.data.settings.musicVolume;

  const input = new InputManager(canvas);
  input.onFirstGesture(() => {
    audio.unlock();
  });

  const particles = new ParticleSystem();
  const scenes = new SceneManager();
  scenes.showProfiler = save.data.settings.showProfiler;

  const assets = new AssetLoader();
  await assets.preloadAll();

  const openMenu = () => {
    scenes.transitionTo(
      new MenuScene(input, audio, save, assets, particles, scenes, (levelId) => {
        startLevel(levelId);
      })
    );
  };

  const startLevel = (levelId: number) => {
    scenes.transitionTo(
      new PlayScene(
        levelId,
        input,
        audio,
        save,
        assets,
        particles,
        scenes,
        () => openMenu(),
        (nextId) => startLevel(nextId)
      )
    );
  };

  scenes.switchImmediate(
    new MenuScene(input, audio, save, assets, particles, scenes, (levelId) => {
      startLevel(levelId);
    })
  );

  const loop = new GameLoop(
    (dt) => {
      if (input.wasPressed('F2')) {
        scenes.showHitboxes = !scenes.showHitboxes;
      }
      if (input.wasPressed('F3')) {
        scenes.showProfiler = !scenes.showProfiler;
        save.data.settings.showProfiler = scenes.showProfiler;
        save.save();
      }
      if (input.wasPressed('F4')) {
        save.data.unlockedLevel = 4;
        save.data.unlockedElements = ['rainbow', 'chili', 'guac', 'cheese'];
        save.data.goldenTacos = Math.max(save.data.goldenTacos, 18);
        save.save();
        if (scenes.activeScene instanceof PlayScene) {
          scenes.activeScene.syncUnlockedElements();
        }
        audio.playSacredUnlock();
      }
      scenes.update(dt);
      input.endStep();
    },
    (alpha) => {
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      scenes.render(ctx, alpha, loop.telemetry, particles.count);
    }
  );

  loop.start();
}

bootstrap();
