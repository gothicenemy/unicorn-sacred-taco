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
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D context unavailable');
  }

  // Render internal buffer at 2x..3x HiDPI so text & UI borders stay razor-sharp on any monitor scaling
  const syncCanvasDpi = (): number => {
    const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
    const targetW = Math.round(VIRTUAL_WIDTH * dpr);
    const targetH = Math.round(VIRTUAL_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return dpr;
  };
  syncCanvasDpi();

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
      const dpr = syncCanvasDpi();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      scenes.render(ctx, alpha, loop.telemetry, particles.count);
    }
  );

  loop.start();
}

bootstrap();
