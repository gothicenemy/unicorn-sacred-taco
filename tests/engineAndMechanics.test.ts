import { describe, expect, it } from 'vitest';
import { AssetLoader } from '../src/engine/AssetLoader';
import { AudioEngine } from '../src/engine/AudioEngine';
import { InputManager } from '../src/engine/InputManager';
import { ParticleSystem } from '../src/engine/ParticleSystem';
import { SceneManager } from '../src/engine/SceneManager';
import {
  JUMP_BUFFER_TIME,
  PhysicsBody,
  rectsOverlap,
  stepPhysicsBody,
  tryConsumeJump,
} from '../src/engine/Physics';
import { SaveManager } from '../src/engine/SaveManager';
import { TilemapData } from '../src/engine/Types';
import { Enemy, IceBridge, Projectile, updateProjectiles } from '../src/game/entities/EnemiesAndObjects';
import { UnicornPlayer } from '../src/game/entities/UnicornPlayer';
import { PlayScene } from '../src/game/scenes/PlayScene';
import { MegaBlenderBoss } from '../src/game/entities/MegaBlenderBoss';
import { LEVEL_BLUEPRINTS, buildLevel } from '../src/game/levels/LevelsData';
import { TacoElementSystem } from '../src/game/mechanics/TacoMechanics';

function createFlatTilemap(): TilemapData {
  // 10x8 карта, де рядок 6 — суцільна підлога
  const tiles = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 10 }, () => (r === 6 ? 1 : 0))
  );
  return { tileSize: 48, cols: 10, rows: 8, tiles };
}

function createTestBody(x: number, y: number): PhysicsBody {
  return {
    x,
    y,
    w: 38,
    h: 46,
    vx: 0,
    vy: 0,
    grounded: false,
    onWallLeft: false,
    onWallRight: false,
    dropThroughTimer: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    gravityScale: 1,
  };
}

describe('Етап 2: Ігровий рушій TacoEngine — Фізика та Колізії', () => {
  it('коректно виявляє перетин AABB-прямокутників', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 40, h: 40 }, { x: 20, y: 20, w: 40, h: 40 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, w: 40, h: 40 }, { x: 50, y: 0, w: 40, h: 40 })).toBe(false);
  });

  it('приземляє фізичне тіло на тверді тайли та активує Coyote Time', () => {
    const map = createFlatTilemap();
    const body = createTestBody(96, 6 * 48 - 50);

    for (let i = 0; i < 15; i++) {
      stepPhysicsBody(body, map, 1 / 60);
    }

    expect(body.grounded).toBe(true);
    expect(body.y + body.h).toBeCloseTo(6 * 48, 2);
    expect(body.coyoteTimer).toBeGreaterThan(0);
  });

  it('виконує стрибок завдяки Coyote Time та Jump Buffering', () => {
    const body = createTestBody(100, 100);
    body.grounded = false;
    body.coyoteTimer = 0.08; // Гравець щойно зійшов з краю платформи
    body.jumpBufferTimer = JUMP_BUFFER_TIME;

    const jumped = tryConsumeJump(body, 595);
    expect(jumped).toBe(true);
    expect(body.vy).toBe(-595);
    expect(body.coyoteTimer).toBe(0);
  });

  it('дозволяє безпечно стояти на Крижаному Містку поверх кислотних шипів (Tile 3)', () => {
    const map = createFlatTilemap();
    map.tiles[6][3] = 3; // Кислотна вівсянка
    const body = createTestBody(3 * 48 + 4, 6 * 48 - 56);
    const iceBridge = [{ x: 3 * 48 - 10, y: 6 * 48 - 4, w: 96, h: 16 }];

    let hazardTouched = false;
    for (let i = 0; i < 15; i++) {
      const rep = stepPhysicsBody(body, map, 1 / 60, { dynamicSolids: iceBridge });
      if (rep.touchedHazard) hazardTouched = true;
    }

    expect(body.grounded).toBe(true);
    expect(hazardTouched).toBe(false);
  });
});

describe('Етап 4: Ігрові механіки — Стихійні Тако та Супер-Фієста', () => {
  it('перемикає лише розблоковані стихії Тако та циклічно гортає їх', () => {
    const sys = new TacoElementSystem(['rainbow', 'chili']);
    expect(sys.selectElement('guac')).toBe(false);
    expect(sys.activeElement).toBe('rainbow');

    expect(sys.selectElement('chili')).toBe(true);
    expect(sys.activeElement).toBe('chili');

    expect(sys.cycle(1)).toBe('rainbow');
  });

  it('заряджає та активує режим Супер-Фієста зі скиданням кулдаунів', () => {
    const sys = new TacoElementSystem(['rainbow', 'chili', 'guac', 'cheese']);
    sys.selectElement('chili');
    sys.triggerSkillCooldown();
    expect(sys.cooldowns.chili).toBeGreaterThan(0);

    sys.addFiestaCharge(100);
    const activated = sys.tryActivateFiesta(2); // +3с бонусу від прокачки
    expect(activated).toBe(true);
    expect(sys.fiestaActive).toBe(true);
    expect(sys.fiestaTimer).toBeCloseTo(9.0, 2);
    expect(sys.cooldowns.chili).toBe(0);
  });

  it('створює Крижаний Місток, коли сфера Кріо-Гуакамоле летить над кислотою (Tile 3)', () => {
    const map = createFlatTilemap();
    map.tiles[6][4] = 3;
    const projectiles: Projectile[] = [
      {
        x: 4 * 48 + 12,
        y: 5 * 48 + 10,
        vx: 300,
        vy: 0,
        radius: 10,
        fromPlayer: true,
        kind: 'cryo',
        life: 1.5,
        damage: 18,
      },
    ];
    const bridges: IceBridge[] = [];
    updateProjectiles(projectiles, bridges, map, 1 / 60, new ParticleSystem(), new AudioEngine());

    expect(bridges.length).toBe(1);
    expect(projectiles.length).toBe(0);
  });

  it('Броньований Кухар блокує звичайні удари спереду, але пробивається Чилі-Ривком', () => {
    const chef = new Enemy('shieldChef', 200, 200);
    chef.facing = -1; // Дивиться вліво (на гравця з x=150)
    const audio = new AudioEngine();
    const particles = new ParticleSystem();

    const blocked = chef.takeHit(25, 150, false, audio, particles);
    expect(blocked).toBe('blocked');
    expect(chef.hp).toBe(chef.maxHp);

    const pierced = chef.takeHit(35, 150, true, audio, particles);
    expect(pierced).toBe('hit');
    expect(chef.hp).toBe(chef.maxHp - 35);
  });

  it('Директор Мега-Блендер вмикає Титан-Щит на Фазі 2 та знімає його від стихійного пробиття', () => {
    const boss = new MegaBlenderBoss(96, 96);
    const audio = new AudioEngine();
    const particles = new ParticleSystem();

    // Наносимо урон до переходу у Фазу 2 (<66% HP)
    boss.takeDamage(180, false, audio, particles);
    expect(boss.phase).toBe(2);
    expect(boss.shieldActive).toBe(true);

    // Звичайний удар блокується щитом
    const shielded = boss.takeDamage(30, false, audio, particles);
    expect(shielded).toBe('shielded');

    // Стихійна атака (Чилі-Ривок / Зірковий Сир) знімає щит!
    const broken = boss.takeDamage(40, true, audio, particles);
    expect(broken).toBe('damaged');
    expect(boss.shieldActive).toBe(false);
  });

  it('дозволяє зістрибнути з односторонньої платформи (Tile 2) натисканням вниз (S / ↓)', () => {
    const map = createFlatTilemap();
    map.tiles[4][2] = 2; // Дерев'яна платформа на рядку 4 (y = 192)
    const player = new UnicornPlayer(2 * 48 + 4, 4 * 48 - 44, new TacoElementSystem(['rainbow']));
    const fakeInput = {
      wasPressed: (c: string) => c === 'KeyS',
      isDown: (c: string) => c === 'KeyS',
      isCrouchDown: true,
      dropDownPressed: true,
      jumpPressed: false,
      jumpHeld: false,
      moveAxisX: 0,
      attackPressed: false,
      tacoSkillPressed: false,
      fiestaPressed: false,
    } as unknown as InputManager;

    // Приземляємо гравця на платформу
    player.body.grounded = true;
    player.update(1 / 60, fakeInput, map, false, [], new AudioEngine(), new ParticleSystem());

    expect(player.body.dropThroughTimer).toBeGreaterThan(0);
    expect(player.body.y + player.body.h).toBeGreaterThan(4 * 48);
  });

  it('випускає снаряд Кріо-Гуакамоле точно за вектором курсора миші', () => {
    const map = createFlatTilemap();
    const tacoSys = new TacoElementSystem(['rainbow', 'guac']);
    tacoSys.selectElement('guac');
    const player = new UnicornPlayer(100, 100, tacoSys);

    const fakeInput = {
      wasPressed: () => false,
      isDown: () => false,
      isCrouchDown: false,
      dropDownPressed: false,
      jumpPressed: false,
      jumpHeld: false,
      moveAxisX: 0,
      attackPressed: false,
      tacoSkillPressed: true,
      fiestaPressed: false,
    } as unknown as InputManager;

    // Цілимося курсором по діагоналі вправо-вниз від героя
    const target = { x: player.centerX + 300, y: player.centerY - 6 + 400 };
    const events = player.update(
      1 / 60,
      fakeInput,
      map,
      false,
      [],
      new AudioEngine(),
      new ParticleSystem(),
      target
    );

    expect(events.spawnCryoOrb).toBeDefined();
    // Пропорція 3:4:5 -> vx = 520 * 0.6 = 312, vy = 520 * 0.8 = 416
    expect(events.spawnCryoOrb!.vx).toBeCloseTo(312, 0);
    expect(events.spawnCryoOrb!.vy).toBeCloseTo(416, 0);
  });
});

describe('Етап 3: Контент рівнів та Збереження прогресу', () => {
  it('усі 4 рівні коректно збираються, мають спавн героя та фініш/боса', () => {
    expect(LEVEL_BLUEPRINTS.length).toBe(4);
    for (const bp of LEVEL_BLUEPRINTS) {
      const rowLengths = new Set(bp.rowsAscii.map((r) => r.length));
      expect(rowLengths.size).toBe(1); // Усі рядки карти мають однакову ширину

      const built = buildLevel(bp.id, [], ['rainbow']);
      expect(built.playerStart.x).toBeGreaterThan(0);
      if (bp.id < 4) {
        expect(built.exitPortal).not.toBeNull();
        expect(built.altars.length).toBe(1);
      } else {
        expect(built.boss).not.toBeNull();
      }
    }
  });

  it('SaveManager коректно нараховує Золоті Тако та купує покращення фудтрака', () => {
    const save = new SaveManager();
    save.resetProgress();
    save.collectGoldenTaco('test_taco_1', 5);
    expect(save.data.goldenTacos).toBe(5);

    const bought = save.buyUpgrade('maxHpBonus'); // коштує 3
    expect(bought).toBe(true);
    expect(save.data.upgrades.maxHpBonus).toBe(1);
    expect(save.data.goldenTacos).toBe(2);
  });

  it('коректно завершує гру після перемоги над Мега-Блендером без зависання та виходить у меню', () => {
    const save = new SaveManager();
    save.resetProgress();
    save.data.unlockedLevel = 4;
    save.data.unlockedElements = ['rainbow', 'chili', 'guac', 'cheese'];

    let pressedEnter = false;
    let attackNow = false;
    const fakeInput = {
      mouseX: 640,
      mouseY: 360,
      mouseLeftClicked: false,
      wasPressed: (c: string) => (c === 'Enter' || c === 'Space' ? pressedEnter : false),
      isDown: () => false,
      isCrouchDown: false,
      dropDownPressed: false,
      jumpPressed: false,
      jumpHeld: false,
      moveAxisX: 0,
      get attackPressed() {
        return attackNow;
      },
      tacoSkillPressed: false,
      fiestaPressed: false,
      interactPressed: false,
      pausePressed: false,
    } as unknown as InputManager;

    let exitedToMenu = false;
    const play = new PlayScene(
      4,
      fakeInput,
      new AudioEngine(),
      save,
      new AssetLoader(),
      new ParticleSystem(),
      new SceneManager(),
      () => {
        exitedToMenu = true;
      },
      () => {}
    );

    // Пропускаємо стартовий діалог (2 репліки по 2 кліки Enter)
    for (let i = 0; i < 6; i++) {
      pressedEnter = true;
      play.update(1 / 60);
      pressedEnter = false;
      play.update(0.1);
    }

    // Доводимо боса до останнього удару і наносимо фінальний удар рогом впритул
    const internal = play as unknown as {
      level: { boss: MegaBlenderBoss };
      player: UnicornPlayer;
      victoryState: string;
    };
    internal.level.boss.shieldActive = false;
    internal.level.boss.hp = 10;
    internal.player.body.x = internal.level.boss.x - 20;
    internal.player.body.y = internal.level.boss.y + 20;
    internal.player.facing = 1;

    attackNow = true;
    play.update(1 / 60);
    attackNow = false;

    expect(internal.level.boss.alive).toBe(false);
    expect(save.data.gameCompleted).toBe(true);

    // Прокручуємо 0.8с святкової паузи перед фінальним діалогом
    for (let i = 0; i < 60; i++) {
      play.update(1 / 60);
    }

    // Проходимо 2 фінальні репліки діалогу перемоги
    for (let i = 0; i < 6; i++) {
      pressedEnter = true;
      play.update(1 / 60);
      pressedEnter = false;
      play.update(0.1);
    }

    expect(internal.victoryState).toBe('gameWon');

    // Натискаємо Enter на екрані перемоги для виходу у Головне меню
    pressedEnter = true;
    play.update(1 / 60);
    expect(exitedToMenu).toBe(true);
  });
});
