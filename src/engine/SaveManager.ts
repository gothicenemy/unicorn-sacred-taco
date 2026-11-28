import { TacoElement } from './Types';

export interface UpgradeState {
  maxHpBonus: number;       // 0..3 (+1 серце за рівень)
  hornPowerBonus: number;   // 0..3 (+25% шкоди рогом/стихіями за рівень)
  fiestaDurationBonus: number; // 0..3 (+1.5с тривалості Супер-Фієсти)
}

export interface GameSettings {
  sfxVolume: number;
  musicVolume: number;
  screenShake: boolean;
  showProfiler: boolean;
}

export interface SaveData {
  unlockedLevel: number; // 1..4
  unlockedElements: TacoElement[];
  goldenTacos: number;
  totalGoldenTacosFound: number;
  collectedTacoIds: string[];
  upgrades: UpgradeState;
  bestTimesSec: Record<number, number>;
  gameCompleted: boolean;
  settings: GameSettings;
}

const STORAGE_KEY = 'unicorn_sacred_taco_save_v1';

export function createDefaultSave(): SaveData {
  return {
    unlockedLevel: 1,
    unlockedElements: ['rainbow'],
    goldenTacos: 0,
    totalGoldenTacosFound: 0,
    collectedTacoIds: [],
    upgrades: {
      maxHpBonus: 0,
      hornPowerBonus: 0,
      fiestaDurationBonus: 0,
    },
    bestTimesSec: {},
    gameCompleted: false,
    settings: {
      sfxVolume: 0.65,
      musicVolume: 0.35,
      screenShake: true,
      showProfiler: false,
    },
  };
}

// LocalStorage persistence with in-memory fallback for unit tests
export class SaveManager {
  public data: SaveData;
  private memoryStore: string | null = null;

  constructor() {
    this.data = this.load();
  }

  private readRaw(): string | null {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(STORAGE_KEY);
      }
    } catch {
      // ignore sandbox errors
    }
    return this.memoryStore;
  }

  private writeRaw(val: string): void {
    this.memoryStore = val;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, val);
      }
    } catch {
      // ignore sandbox errors
    }
  }

  public load(): SaveData {
    const raw = this.readRaw();
    const defaults = createDefaultSave();
    if (!raw) return defaults;
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...defaults,
        ...parsed,
        unlockedElements: Array.isArray(parsed.unlockedElements) && parsed.unlockedElements.length > 0
          ? parsed.unlockedElements
          : ['rainbow'],
        collectedTacoIds: Array.isArray(parsed.collectedTacoIds) ? parsed.collectedTacoIds : [],
        upgrades: {
          ...defaults.upgrades,
          ...(parsed.upgrades ?? {}),
        },
        settings: {
          ...defaults.settings,
          ...(parsed.settings ?? {}),
        },
      };
    } catch {
      return defaults;
    }
  }

  public save(): void {
    this.writeRaw(JSON.stringify(this.data));
  }

  public resetProgress(): void {
    const keepSettings = { ...this.data.settings };
    this.data = createDefaultSave();
    this.data.settings = keepSettings;
    this.save();
  }

  public unlockElement(el: TacoElement): boolean {
    if (!this.data.unlockedElements.includes(el)) {
      this.data.unlockedElements.push(el);
      this.save();
      return true;
    }
    return false;
  }

  public collectGoldenTaco(uniqueId: string, amount = 1): void {
    this.data.goldenTacos += amount;
    if (!this.data.collectedTacoIds.includes(uniqueId)) {
      this.data.collectedTacoIds.push(uniqueId);
      this.data.totalGoldenTacosFound += amount;
    }
    this.save();
  }

  public getUpgradeCost(key: keyof UpgradeState): number {
    const current = this.data.upgrades[key];
    if (current >= 3) return 999;
    return (current + 1) * 3; // 3, 6, 9 Золотих Тако
  }

  public buyUpgrade(key: keyof UpgradeState): boolean {
    const current = this.data.upgrades[key];
    if (current >= 3) return false;
    const cost = this.getUpgradeCost(key);
    if (this.data.goldenTacos < cost) return false;
    this.data.goldenTacos -= cost;
    this.data.upgrades[key] = current + 1;
    this.save();
    return true;
  }

  public completeLevel(levelId: number, elapsedSec: number): void {
    if (levelId >= this.data.unlockedLevel && levelId < 4) {
      this.data.unlockedLevel = levelId + 1;
    }
    if (levelId === 4) {
      this.data.gameCompleted = true;
    }
    const prev = this.data.bestTimesSec[levelId];
    if (prev === undefined || elapsedSec < prev) {
      this.data.bestTimesSec[levelId] = Number(elapsedSec.toFixed(1));
    }
    this.save();
  }
}
