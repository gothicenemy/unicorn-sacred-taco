import { PortraitId } from '../../engine/AssetLoader';
import { MusicMood } from '../../engine/AudioEngine';
import { TacoElement, TilemapData, Vec2 } from '../../engine/Types';
import {
  CollectibleTaco,
  ElectricGenerator,
  Enemy,
  FoodTruckCheckpoint,
  SacredAltar,
} from '../entities/EnemiesAndObjects';
import { MegaBlenderBoss } from '../entities/MegaBlenderBoss';

export interface DialogueLine {
  speakerUk: string;
  portrait: PortraitId;
  textUk: string;
  accentColor: string;
}

export interface DecorProp {
  x: number;
  y: number;
  propCol: number; // 0=bush, 1=cactus, 2=crystal in tileset row 2
}

export interface LevelBlueprint {
  id: number;
  titleUk: string;
  subtitleUk: string;
  biomeIndex: 0 | 1 | 2 | 3; // 0=meadow, 1=cavern, 2=factory, 3=boss
  music: MusicMood;
  skyTop: string;
  skyBottom: string;
  mountainFar: string;
  mountainNear: string;
  initialColorRestore: number;
  rowsAscii: string[];
  introDialogue: DialogueLine[];
  altarElement?: TacoElement;
  altarDialogue?: DialogueLine[];
  victoryDialogue?: DialogueLine[];
}

export interface BuiltLevel {
  blueprint: LevelBlueprint;
  tilemap: TilemapData;
  props: DecorProp[];
  playerStart: Vec2;
  enemies: Enemy[];
  collectibles: CollectibleTaco[];
  altars: SacredAltar[];
  checkpoints: FoodTruckCheckpoint[];
  generators: ElectricGenerator[];
  exitPortal: Vec2 | null;
  boss: MegaBlenderBoss | null;
}

export const TILE_SIZE = 48;

// 20-row multi-tier stages (960px tall world with vertical & horizontal scrolling)
export const LEVEL_BLUEPRINTS: LevelBlueprint[] = [
  {
    id: 1,
    titleUk: 'Рівень 1: Знебарвлені Луки',
    subtitleUk: 'Поверни рецепт Вогняного Чилі-Тако та проб’єш шлях уперед',
    biomeIndex: 0,
    music: 'meadow',
    skyTop: '#1d2b53',
    skyBottom: '#29366f',
    mountainFar: '#1f2438',
    mountainNear: '#262b44',
    initialColorRestore: 0.35,
    rowsAscii: [
      '....................................................................',
      '....................................................................',
      '....................................................................',
      '....................................................................',
      '....................................................................',
      '....................................................................',
      '...........................................*..*.....................',
      '.........................................========...................',
      '..................*.................................................',
      '................====...............A...B............................',
      '.................................######B..................*.........',
      '..........*..............*.............B..........*.....====........',
      '........====...........=====...........B........====...........*....',
      '.....P........S...................S....B.....F........C......====.X.',
      '##########..######...L..#####..################..##########..#######',
      '##########^^######..#########^^################^^##########^^#######',
      '####################################################################',
      '####################################################################',
      '####################################################################',
      '####################################################################',
    ],
    altarElement: 'chili',
    introDialogue: [
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Іскророже! Корпорація «Сіра Вівсянка» забрала Священне Тако й залила долину прісною кашею.',
        accentColor: '#f4b41b',
      },
      {
        speakerUk: 'Іскроріг',
        portrait: 0,
        textUk: 'Мій ріг ще тримає світло. Де шукати першу частину рецепта?',
        accentColor: '#29adff',
      },
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'На кам’яному вівтарі попереду лежить Вогняне Чилі-Тако. Використовуй подвійний стрибок [Space] і удар рогом [J].',
        accentColor: '#f4b41b',
      },
    ],
    altarDialogue: [
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Чудово! Вогняне Чилі-Тако [2] відкрито. Натисни [K] або [Shift], щоб пробити дерев’яну барикаду праворуч!',
        accentColor: '#ff7700',
      },
    ],
  },
  {
    id: 2,
    titleUk: 'Рівень 2: Печери Гуакамоле',
    subtitleUk: 'Заморожуй киплячу вівсянку та ворогів морозними сферами',
    biomeIndex: 1,
    music: 'cavern',
    skyTop: '#14182e',
    skyBottom: '#1d2b53',
    mountainFar: '#181425',
    mountainNear: '#20283d',
    initialColorRestore: 0.45,
    rowsAscii: [
      '########################################################################',
      '#......................................................................#',
      '#......................................................................#',
      '#......................................................................#',
      '#......................................................................#',
      '#......................................................................#',
      '#.......................................*...*..........................#',
      '#.....................................========.........................#',
      '#...........A........*.................................................#',
      '#.........#####....====................T.....................*.........#',
      '#........................T........................B..H.....=====.......#',
      '#.....*................====.......................B====.........T......#',
      '#...====.................................*........B....................#',
      '#...P....S.........................F...=====......B.........C........X.#',
      '############^^^^^^######^^^^^^######################^^^^^#####...#######',
      '############^^^^^^######^^^^^^######################^^^^^#####^^^#######',
      '########################################################################',
      '########################################################################',
      '########################################################################',
      '########################################################################',
    ],
    altarElement: 'guac',
    introDialogue: [
      {
        speakerUk: 'Іскроріг',
        portrait: 0,
        textUk: 'Унизу цілі озера гарячої вівсянки. Перестрибнути всі поспіль буде непросто.',
        accentColor: '#29adff',
      },
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Заберися на верхній карниз — там лежить Кріо-Гуакамоле. Воно заморожує і ворогів, і поверхню каші!',
        accentColor: '#38b764',
      },
    ],
    altarDialogue: [
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Кріо-Гуакамоле [3] у тебе! Наведи курсор миші на шипи або ворога та вистріли [K / ПКМ], щоб заморозити їх.',
        accentColor: '#29adff',
      },
    ],
  },
  {
    id: 3,
    titleUk: 'Рівень 3: Хмарна Фабрика',
    subtitleUk: 'Увімкни генератор Зірковим Сиром, щоб відкрити енерго-ворота',
    biomeIndex: 2,
    music: 'factory',
    skyTop: '#181425',
    skyBottom: '#262b44',
    mountainFar: '#141020',
    mountainNear: '#1f2438',
    initialColorRestore: 0.4,
    rowsAscii: [
      '................................................................#...........',
      '................................................................#...........',
      '................................................................#...........',
      '................................................................#...........',
      '................................................................#...........',
      '.....................................................*...*......#...........',
      '...................................................========.....G...........',
      '........................A.......................................G...........',
      '......................#####..............T......................G...........',
      '..................*....................................E........G...........',
      '..........*.....====..............B......H...........#####......G.....*.....',
      '........====......T.....*.........B..=====......................G...====....',
      '......................====........B................====.........G...........',
      '....P...........S.........L.......B..F.......C...............S..G.........X.',
      '########..>>>>######..########..#####..<<<<######^^^^^##########G###########',
      '########^^##########^^########^^#################^^^^^######################',
      '############################################################################',
      '############################################################################',
      '############################################################################',
      '############################################################################',
    ],
    altarElement: 'cheese',
    introDialogue: [
      {
        speakerUk: 'Директор Мега-Блендер',
        portrait: 2,
        textUk: 'Увага охороні цеху! Заблокувати сектор енергетичними воротами й запустити конвеєри!',
        accentColor: '#e43b44',
      },
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'На верхній платформі лежить Зіркове Сирне Тако. Його електро-імпульс зарядить генератор воріт!',
        accentColor: '#f4b41b',
      },
    ],
    altarDialogue: [
      {
        speakerUk: 'Іскроріг',
        portrait: 0,
        textUk: 'Зірковий Сир [4] активовано! Тепер дам розряд [K / Shift] біля генератора справа.',
        accentColor: '#f4b41b',
      },
    ],
  },
  {
    id: 4,
    titleUk: 'Фінал: Цитадель Блендера',
    subtitleUk: 'Трифазний бій із Директором Мега-Блендером',
    biomeIndex: 3,
    music: 'boss',
    skyTop: '#181425',
    skyBottom: '#2d1b2e',
    mountainFar: '#120d1d',
    mountainNear: '#21162b',
    initialColorRestore: 0.3,
    rowsAscii: [
      '################################',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#......=====........=====......#',
      '#......................M.......#',
      '#............======............#',
      '#..............................#',
      '#....=====....H.....=====......#',
      '#..............................#',
      '#..P........................*..#',
      '###L######^^^^####^^^^######L###',
      '##########^^^^####^^^^##########',
      '################################',
      '################################',
      '################################',
      '################################',
    ],
    introDialogue: [
      {
        speakerUk: 'Директор Мега-Блендер',
        portrait: 2,
        textUk: 'Смак і спеції порушують дисципліну! Зараз я перемелю твої тако на однорідну сіру вівсянку!',
        accentColor: '#e43b44',
      },
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Коли він вмикає синій щит — пробивай його Вогняним Чилі [2] або розрядом Зіркового Сиру [4]!',
        accentColor: '#f4b41b',
      },
    ],
    victoryDialogue: [
      {
        speakerUk: 'Директор Мега-Блендер',
        portrait: 2,
        textUk: 'Перевантаження спеціями... система переходить у режим приготування фруктового смузі...',
        accentColor: '#29adff',
      },
      {
        speakerUk: 'Шеф Халапеньйо',
        portrait: 1,
        textUk: 'Перемога! Священне Тако відновлено, а всі кольори повернулися у Веселкову Долину!',
        accentColor: '#f4b41b',
      },
    ],
  },
];

export function buildLevel(
  levelId: number,
  alreadyCollectedIds: string[],
  unlockedElements: TacoElement[]
): BuiltLevel {
  const blueprint = LEVEL_BLUEPRINTS.find((b) => b.id === levelId) ?? LEVEL_BLUEPRINTS[0];
  const rows = blueprint.rowsAscii.length;
  const cols = blueprint.rowsAscii[0].trimEnd().length;
  const tiles: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  const props: DecorProp[] = [];

  let playerStart: Vec2 = { x: TILE_SIZE * 3, y: TILE_SIZE * 12 };
  const enemies: Enemy[] = [];
  const collectibles: CollectibleTaco[] = [];
  const altars: SacredAltar[] = [];
  const checkpoints: FoodTruckCheckpoint[] = [];
  const generators: ElectricGenerator[] = [];
  let exitPortal: Vec2 | null = null;
  let boss: MegaBlenderBoss | null = null;

  for (let r = 0; r < rows; r++) {
    const line = blueprint.rowsAscii[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '.';
      const worldX = c * TILE_SIZE;
      const worldY = r * TILE_SIZE;

      switch (ch) {
        case '#':
          tiles[r][c] = 1;
          break;
        case '=':
          tiles[r][c] = 2;
          break;
        case '^':
          tiles[r][c] = 3;
          break;
        case 'B':
          tiles[r][c] = 4;
          break;
        case 'L':
          tiles[r][c] = 5;
          break;
        case '<':
          tiles[r][c] = 6;
          break;
        case '>':
          tiles[r][c] = 7;
          break;
        case 'G':
          tiles[r][c] = 8;
          break;
        case 'P':
          playerStart = { x: worldX + 6, y: worldY + 2 };
          break;
        case 'S':
          enemies.push(new Enemy('slime', worldX + 6, worldY + 18));
          break;
        case 'T':
          enemies.push(new Enemy('toaster', worldX + 6, worldY + 6));
          break;
        case 'C':
          enemies.push(new Enemy('shieldChef', worldX + 6, worldY));
          break;
        case '*': {
          const tacoId = `L${levelId}_taco_${r}_${c}`;
          collectibles.push({
            id: tacoId,
            x: worldX + TILE_SIZE * 0.5,
            y: worldY + TILE_SIZE * 0.5,
            collected: alreadyCollectedIds.includes(tacoId),
            kind: 'goldenTaco',
          });
          break;
        }
        case 'H': {
          collectibles.push({
            id: `L${levelId}_pepper_${r}_${c}`,
            x: worldX + TILE_SIZE * 0.5,
            y: worldY + TILE_SIZE * 0.5,
            collected: false,
            kind: 'chiliPepper',
          });
          break;
        }
        case 'A':
          if (blueprint.altarElement) {
            altars.push({
              x: worldX + TILE_SIZE * 0.5,
              y: worldY + TILE_SIZE * 0.5,
              element: blueprint.altarElement,
              claimed: unlockedElements.includes(blueprint.altarElement),
            });
          }
          break;
        case 'F':
          checkpoints.push({
            id: `L${levelId}_truck_${c}`,
            x: worldX,
            y: worldY,
            activated: false,
          });
          break;
        case 'E':
          generators.push({
            id: `L${levelId}_gen_${c}`,
            x: worldX + TILE_SIZE * 0.5,
            y: worldY + TILE_SIZE * 0.5,
            powered: false,
          });
          break;
        case 'X':
          exitPortal = { x: worldX + TILE_SIZE * 0.5, y: worldY + TILE_SIZE };
          break;
        case 'M':
          boss = new MegaBlenderBoss(TILE_SIZE * 2, TILE_SIZE * 4);
          break;
      }
    }
  }

  // Place subtle pixel vegetation / crystals along empty ground tops (avoid interactive objects)
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 2; c < cols - 2; c++) {
      const ch = blueprint.rowsAscii[r][c] ?? '.';
      if (ch === '.' && tiles[r][c] === 0 && tiles[r + 1][c] === 1 && (c * 7 + r * 3) % 5 === 0) {
        const propCol =
          blueprint.biomeIndex === 0
            ? c % 2
            : blueprint.biomeIndex === 1
              ? 2
              : -1;
        if (propCol >= 0) {
          props.push({ x: c * TILE_SIZE, y: r * TILE_SIZE, propCol });
        }
      }
    }
  }

  return {
    blueprint,
    tilemap: { tileSize: TILE_SIZE, cols, rows, tiles },
    props,
    playerStart,
    enemies,
    collectibles,
    altars,
    checkpoints,
    generators,
    exitPortal,
    boss,
  };
}
