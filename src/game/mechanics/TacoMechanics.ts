import { TacoElement } from '../../engine/Types';

export interface TacoSpec {
  id: TacoElement;
  hotkey: string;
  nameUk: string;
  shortUk: string;
  abilityNameUk: string;
  descriptionUk: string;
  tacticalTipUk: string;
  cooldownSec: number;
  primaryColor: string;
  iconCol: number;   // col in ui_icons.png row 0
  spriteRow: number; // row in entities.png (0..3)
}

export const TACO_SPECS: Record<TacoElement, TacoSpec> = {
  rainbow: {
    id: 'rainbow',
    hotkey: '1',
    nameUk: 'Веселкове Тако',
    shortUk: 'Веселка',
    abilityNameUk: 'Світловий імпульс',
    descriptionUk: 'Базова форма Іскророга. Кругова хвиля світла відштовхує ворогів поруч.',
    tacticalTipUk: 'Швидка перезарядка для захисту у тісних коридорах.',
    cooldownSec: 0.75,
    primaryColor: '#e43b44',
    iconCol: 4,
    spriteRow: 0,
  },
  chili: {
    id: 'chili',
    hotkey: '2',
    nameUk: 'Вогняне Чилі-Тако',
    shortUk: 'Чилі',
    abilityNameUk: 'Вогняний ривок',
    descriptionUk: 'Горизонтальний ривок без гравітації. Руйнує дерев’яні ящики та пробиває щити.',
    tacticalTipUk: 'Пробиває дерев’яні барикади та сталеві кришки кухарів.',
    cooldownSec: 1.05,
    primaryColor: '#ff7700',
    iconCol: 5,
    spriteRow: 1,
  },
  guac: {
    id: 'guac',
    hotkey: '3',
    nameUk: 'Кріо-Гуакамоле',
    shortUk: 'Гуакамоле',
    abilityNameUk: 'Морозна сфера',
    descriptionUk: 'Випускає морозну сферу в напрямку курсора миші. Заморожує ворогів у куби-платформи та будує мости.',
    tacticalTipUk: 'Наведи курсор на сіру вівсянку й натисни [K / ПКМ], щоб створити крижаний міст.',
    cooldownSec: 0.9,
    primaryColor: '#29adff',
    iconCol: 6,
    spriteRow: 2,
  },
  cheese: {
    id: 'cheese',
    hotkey: '4',
    nameUk: 'Зіркове Сирне Тако',
    shortUk: 'Зірко-Сир',
    abilityNameUk: 'Електро-стрибок',
    descriptionUk: 'Зменшує гравітацію на 22%, підкидає вгору та запускає електромагнітний розряд.',
    tacticalTipUk: 'Живить генератори енергетичних воріт та знімає щит боса.',
    cooldownSec: 1.25,
    primaryColor: '#f4b41b',
    iconCol: 7,
    spriteRow: 3,
  },
};

export const ELEMENT_ORDER: TacoElement[] = ['rainbow', 'chili', 'guac', 'cheese'];

export class TacoElementSystem {
  public activeElement: TacoElement = 'rainbow';
  public cooldowns: Record<TacoElement, number> = {
    rainbow: 0,
    chili: 0,
    guac: 0,
    cheese: 0,
  };

  public fiestaMeter = 0;
  public fiestaActive = false;
  public fiestaTimer = 0;

  constructor(private unlocked: TacoElement[]) {
    if (!this.unlocked.includes('rainbow')) {
      this.unlocked.unshift('rainbow');
    }
  }

  public setUnlocked(list: TacoElement[]): void {
    this.unlocked = list.length > 0 ? [...list] : ['rainbow'];
    if (!this.unlocked.includes(this.activeElement)) {
      this.activeElement = 'rainbow';
    }
  }

  public getUnlocked(): TacoElement[] {
    return this.unlocked;
  }

  public selectElement(el: TacoElement): boolean {
    if (!this.unlocked.includes(el) || this.activeElement === el) return false;
    this.activeElement = el;
    return true;
  }

  public cycle(delta: 1 | -1): TacoElement {
    const available = ELEMENT_ORDER.filter((e) => this.unlocked.includes(e));
    const idx = available.indexOf(this.activeElement);
    this.activeElement = available[(idx + delta + available.length) % available.length];
    return this.activeElement;
  }

  public canUseSkill(): boolean {
    return this.cooldowns[this.activeElement] <= 0;
  }

  public triggerSkillCooldown(): void {
    const baseCd = TACO_SPECS[this.activeElement].cooldownSec;
    this.cooldowns[this.activeElement] = this.fiestaActive ? baseCd * 0.38 : baseCd;
  }

  public addFiestaCharge(amount: number): void {
    if (this.fiestaActive) return;
    this.fiestaMeter = Math.min(100, this.fiestaMeter + amount);
  }

  public tryActivateFiesta(bonusLevel: number): boolean {
    if (this.fiestaActive || this.fiestaMeter < 100) return false;
    this.fiestaMeter = 0;
    this.fiestaActive = true;
    this.fiestaTimer = 6.0 + bonusLevel * 1.5;
    for (const key of ELEMENT_ORDER) {
      this.cooldowns[key] = 0;
    }
    return true;
  }

  public update(dt: number): void {
    for (const key of ELEMENT_ORDER) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      }
    }
    if (this.fiestaActive) {
      this.fiestaTimer -= dt;
      if (this.fiestaTimer <= 0) {
        this.fiestaActive = false;
        this.fiestaTimer = 0;
      }
    }
  }
}
