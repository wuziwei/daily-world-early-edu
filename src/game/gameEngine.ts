import { AgeGroup } from '../data/eggKnowledge';
import {
  ALL_DAILY_ITEMS,
  DailyItemDefinition,
  ITEM_CATEGORIES,
  ItemCategoryId,
} from '../data/itemsCatalog';
import { LanguageId, MULTILINGUAL_LEXICON, ZH_ITEM_INTROS } from '../data/languages';

export type GameModeId = 'silhouette' | 'listen' | 'sort' | 'rush' | 'pk';
export type CoreRoundMode = Exclude<GameModeId, 'rush' | 'pk'>;
export type PkPlayerRole = 'kid' | 'parent';

export const PK_TOTAL_ROUNDS = 6;

export interface GameModeMeta {
  id: GameModeId;
  label: string;
  shortLabel: string;
  icon: string;
  desc: string;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'silhouette',
    label: '3D 影子猜猜乐',
    shortLabel: '影子猜猜',
    icon: '🌑',
    desc: '360° 拖动观察立体剪影，猜猜它是哪种日常万物！',
  },
  {
    id: 'listen',
    label: '四语听音认词',
    shortLabel: '听音认词',
    icon: '🎧',
    desc: '听一听普通话、英语、粤语或潮汕话读音，找到对应的宝贝！',
  },
  {
    id: 'sort',
    label: '生活分类小管家',
    shortLabel: '生活分类',
    icon: '🧺',
    desc: '看看台上的 3D 实物，帮它找到回家的生活大分类吧！',
  },
  {
    id: 'rush',
    label: '60 秒寻宝大闯关',
    shortLabel: '60秒闯关',
    icon: '⏱️',
    desc: '60 秒混合挑战剪影、听音与分类，冲刺日常万物超级博士勋章！',
  },
  {
    id: 'pk',
    label: '亲子 3D 大 PK',
    shortLabel: '亲子 PK',
    icon: '⚔️',
    desc: '宝宝与家长轮流挑战 6 轮混合 3D 题目（家长自动高难让分），看看谁是万物小博士！',
  },
];

export type RealCategoryId = Exclude<ItemCategoryId, 'all'>;

export const CATEGORY_META: Record<RealCategoryId, { icon: string; desc: string }> = {
  fruit: { icon: '🍎', desc: '果园里香甜多汁的新鲜水果' },
  ingredient: { icon: '🥕', desc: '厨房里营养丰富的蔬菜、蛋与坚果' },
  bakery: { icon: '🥐', desc: '烤箱里香喷喷的面包与甜点' },
  science: { icon: '🔬', desc: '帮助观察、测量、计时与安全的科学工具' },
  nature: { icon: '🐚', desc: '森林、花园、运动场与海洋里的自然玩趣' },
  art: { icon: '🎸', desc: '会唱歌的乐器、棋艺、书籍与手工艺术' },
  life: { icon: '🏡', desc: '日常居家好帮手与爱护身体的小知识' },
};

const LANG_LABEL: Record<LanguageId, string> = {
  zh: '普通话',
  en: 'English',
  yue: '粤语',
  teochew: '潮汕话',
};

export interface GameOption {
  id: string;
  primaryLabel: string;
  secondaryLabel: string;
  revealLabel?: string;
  isCorrect: boolean;
}

export interface GameRound {
  roundId: number;
  /** 实际题型（60 秒闯关与亲子 PK 模式下会轮流生成 silhouette / listen / sort） */
  mode: CoreRoundMode;
  isRushRound: boolean;
  isPkRound: boolean;
  ageGroup: AgeGroup;
  language: LanguageId;
  targetItem: DailyItemDefinition;
  useSilhouette: boolean;
  autoSpeakWord: boolean;
  promptTitle: string;
  promptSubtitle: string;
  hintText: string;
  successNote: string;
  options: GameOption[];
  solved: boolean;
  /** 亲子 PK 单次抢答制下，答错即结束本轮并揭晓谜底 */
  failed: boolean;
  hintUsed: boolean;
  wrongOptionIds: Set<string>;
}

export interface ProgressSnapshot {
  exploredCount: number;
  totalCount: number;
  stars: number;
  bestStreak: number;
  bestRushScore: number;
  missedCount: number;
}

interface PersistedProgress {
  exploredIds: string[];
  stars: number;
  bestStreak: number;
  bestRushScore: number;
  missedIds: string[];
  quizStarKeys: string[];
}

const PROGRESS_STORAGE_KEY = 'daily_world_progress_v1';

/** 本地持久化探索图鉴进度、星星徽章、60 秒闯关最高分与错词复习本（兼容无痕浏览降级） */
export class ProgressStore {
  private exploredIds = new Set<string>();
  private quizStarKeys = new Set<string>();
  private missedIds = new Set<string>();
  private stars = 0;
  private bestStreak = 0;
  private bestRushScore = 0;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
      const validIds = new Set(ALL_DAILY_ITEMS.map((it) => it.id));
      if (Array.isArray(parsed.exploredIds)) {
        for (const id of parsed.exploredIds) {
          if (typeof id === 'string' && validIds.has(id)) this.exploredIds.add(id);
        }
      }
      if (Array.isArray(parsed.missedIds)) {
        for (const id of parsed.missedIds) {
          if (typeof id === 'string' && validIds.has(id)) this.missedIds.add(id);
        }
      }
      if (Array.isArray(parsed.quizStarKeys)) {
        for (const k of parsed.quizStarKeys) {
          if (typeof k === 'string') this.quizStarKeys.add(k);
        }
      }
      if (typeof parsed.stars === 'number' && Number.isFinite(parsed.stars)) {
        this.stars = Math.max(0, Math.floor(parsed.stars));
      }
      if (typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)) {
        this.bestStreak = Math.max(0, Math.floor(parsed.bestStreak));
      }
      if (typeof parsed.bestRushScore === 'number' && Number.isFinite(parsed.bestRushScore)) {
        this.bestRushScore = Math.max(0, Math.floor(parsed.bestRushScore));
      }
    } catch {
      // 隐私模式下忽略 localStorage 读取错误
    }
  }

  private save(): void {
    try {
      const payload: PersistedProgress = {
        exploredIds: Array.from(this.exploredIds),
        stars: this.stars,
        bestStreak: this.bestStreak,
        bestRushScore: this.bestRushScore,
        missedIds: Array.from(this.missedIds),
        quizStarKeys: Array.from(this.quizStarKeys),
      };
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 隐私模式下静默降级为内存态
    }
  }

  public markExplored(itemId: string): boolean {
    if (this.exploredIds.has(itemId)) return false;
    this.exploredIds.add(itemId);
    this.save();
    return true;
  }

  public isExplored(itemId: string): boolean {
    return this.exploredIds.has(itemId);
  }

  public recordMistake(itemId: string): void {
    if (!this.missedIds.has(itemId)) {
      this.missedIds.add(itemId);
      this.save();
    }
  }

  public clearMistake(itemId: string): void {
    if (this.missedIds.delete(itemId)) {
      this.save();
    }
  }

  public isMissed(itemId: string): boolean {
    return this.missedIds.has(itemId);
  }

  public getMissedIds(): string[] {
    return Array.from(this.missedIds);
  }

  public recordGameWin(streak: number): void {
    this.stars += 1;
    if (streak > this.bestStreak) {
      this.bestStreak = streak;
    }
    this.save();
  }

  public recordRushScore(score: number): boolean {
    if (score > this.bestRushScore) {
      this.bestRushScore = score;
      this.save();
      return true;
    }
    return false;
  }

  public recordQuizStar(quizKey: string): boolean {
    if (this.quizStarKeys.has(quizKey)) return false;
    this.quizStarKeys.add(quizKey);
    this.stars += 1;
    this.save();
    return true;
  }

  public addBonusStars(delta: number): void {
    if (delta <= 0) return;
    this.stars += Math.floor(delta);
    this.save();
  }

  public getSnapshot(): ProgressSnapshot {
    return {
      exploredCount: this.exploredIds.size,
      totalCount: ALL_DAILY_ITEMS.length,
      stars: this.stars,
      bestStreak: this.bestStreak,
      bestRushScore: this.bestRushScore,
      missedCount: this.missedIds.size,
    };
  }
}

/** 根据 60 秒大闯关答对题数授予儿童鼓励勋章 */
export function getRushMedal(score: number): { icon: string; title: string; tip: string } {
  if (score >= 12) {
    return {
      icon: '👑',
      title: '日常万物超级博士',
      tip: '眼疾手快、观察力与四语反应全部满分，太惊艳啦！',
    };
  }
  if (score >= 7) {
    return {
      icon: '🏆',
      title: '闪电探索小达人',
      tip: '节奏超稳！继续多认识图鉴里的新宝贝，下一次冲刺 12 题大关！',
    };
  }
  if (score >= 3) {
    return {
      icon: '🌟',
      title: '勇敢好奇观察家',
      tip: '表现非常棒！每多探索几个 3D 实物，答得就会越来越快！',
    };
  }
  return {
    icon: '🌱',
    title: '小小启蒙探险员',
    tip: '不着急！先去探索图鉴看看各种好玩的 3D 实物，再回来挑战吧！',
  };
}

/** 根据亲子 PK 6 轮比分生成温馨有爱的颁奖结果与鼓励星星 */
export function getPkOutcome(
  kidScore: number,
  parentScore: number
): { icon: string; title: string; scoreLine: string; tip: string; bonusStars: number } {
  if (kidScore > parentScore) {
    return {
      icon: '👑',
      title: '宝宝队大获全胜！',
      scoreLine: `最终比分：👦 宝宝 ${kidScore} : ${parentScore} 家长 👨‍👩‍👧（额外奖励 +3 颗星星！）`,
      tip: '太厉害啦！宝宝的 3D 观察力与四语反应力已经超过爸爸妈妈，不愧是家里的小小万物博士！',
      bonusStars: 3,
    };
  }
  if (kidScore === parentScore) {
    return {
      icon: '🤝',
      title: '亲子默契平手！',
      scoreLine: `最终比分：👦 宝宝 ${kidScore} : ${parentScore} 家长 👨‍👩‍👧（额外奖励 +2 颗星星！）`,
      tip: '难分伯仲、心有灵犀！你们是最棒的亲子探索拍档，再来一局决出冠军吧！',
      bonusStars: 2,
    };
  }
  return {
    icon: '🌟',
    title: '家长险胜，宝宝也很棒！',
    scoreLine: `最终比分：👦 宝宝 ${kidScore} : ${parentScore} 家长 👨‍👩‍👧（送给宝宝 +1 颗勇气星！）`,
    tip: '刚才的 3D 题目已经悄悄解锁到图鉴里啦！熟悉之后再来挑战一次，一定能反超爸爸妈妈！',
    bonusStars: 1,
  };
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCategoryLabel(catId: ItemCategoryId): string {
  return ITEM_CATEGORIES.find((c) => c.id === catId)?.label ?? '日常万物';
}

function pickDistractorItems(
  target: DailyItemDefinition,
  count: number,
  ageGroup: AgeGroup
): DailyItemDefinition[] {
  const others = ALL_DAILY_ITEMS.filter((it) => it.id !== target.id);
  const sameCat = shuffleArray(others.filter((it) => it.categoryId === target.categoryId));
  const diffCat = shuffleArray(others.filter((it) => it.categoryId !== target.categoryId));

  const picked: DailyItemDefinition[] = [];
  if (ageGroup === 'toddler') {
    picked.push(...diffCat.slice(0, count));
  } else if (ageGroup === 'explorer') {
    if (sameCat.length > 0) picked.push(sameCat[0]);
    picked.push(...diffCat.slice(0, count - picked.length));
  } else {
    picked.push(...sameCat.slice(0, Math.min(2, count)));
    picked.push(...diffCat.slice(0, count - picked.length));
  }

  if (picked.length < count) {
    const pickedIds = new Set(picked.map((p) => p.id));
    for (const candidate of shuffleArray(others)) {
      if (!pickedIds.has(candidate.id)) {
        picked.push(candidate);
        pickedIds.add(candidate.id);
        if (picked.length >= count) break;
      }
    }
  }
  return picked.slice(0, count);
}

let roundSeq = 1;
const MIXED_SUBMODES: CoreRoundMode[] = ['silhouette', 'listen', 'sort'];

/** 生成一轮适配当前游戏模式、年龄段（2-10 岁）与语言（普/英/粤/潮）的互动题目，可选优先抽考错词列表 */
export function createGameRound(
  requestedMode: GameModeId,
  ageGroup: AgeGroup,
  language: LanguageId,
  recentItemIds: string[],
  preferItemIds?: string[]
): GameRound {
  const isRushRound = requestedMode === 'rush';
  const isPkRound = requestedMode === 'pk';
  const mode: CoreRoundMode =
    isRushRound || isPkRound
      ? MIXED_SUBMODES[(roundSeq - 1) % MIXED_SUBMODES.length]
      : requestedMode;

  const recentSet = new Set(recentItemIds.slice(-14));
  let candidates: DailyItemDefinition[] = [];

  if (preferItemIds && preferItemIds.length > 0) {
    const prefSet = new Set(preferItemIds);
    const prefFresh = ALL_DAILY_ITEMS.filter((it) => prefSet.has(it.id) && !recentSet.has(it.id));
    const prefAny = ALL_DAILY_ITEMS.filter((it) => prefSet.has(it.id));
    candidates = prefFresh.length > 0 ? prefFresh : prefAny;
  }

  if (candidates.length === 0) {
    const pool = ALL_DAILY_ITEMS.filter((it) => !recentSet.has(it.id));
    candidates = pool.length > 0 ? pool : ALL_DAILY_ITEMS;
  }

  const targetItem = candidates[Math.floor(Math.random() * candidates.length)];

  const optionCount = ageGroup === 'toddler' ? 3 : 4;
  const zhTarget = ZH_ITEM_INTROS[targetItem.id];
  const langTarget = language === 'zh' ? null : MULTILINGUAL_LEXICON[targetItem.id].item[language];
  const targetDisplay = langTarget ? `${langTarget.word}（${zhTarget.word}）` : `${zhTarget.word}（${zhTarget.phonetic}）`;
  const targetCatLabel = getCategoryLabel(targetItem.categoryId);

  if (mode === 'silhouette') {
    const distractors = pickDistractorItems(targetItem, optionCount - 1, ageGroup);
    const items = shuffleArray([targetItem, ...distractors]);
    const options: GameOption[] = items.map((it) => {
      const zh = ZH_ITEM_INTROS[it.id];
      if (language === 'zh') {
        return {
          id: it.id,
          primaryLabel: zh.word,
          secondaryLabel: ageGroup === 'scientist' ? getCategoryLabel(it.categoryId) : zh.phonetic,
          isCorrect: it.id === targetItem.id,
        };
      }
      const lex = MULTILINGUAL_LEXICON[it.id].item[language];
      return {
        id: it.id,
        primaryLabel: lex.word,
        secondaryLabel: `${lex.phonetic} · ${zh.word}`,
        isCorrect: it.id === targetItem.id,
      };
    });

    return {
      roundId: roundSeq++,
      mode,
      isRushRound,
      isPkRound,
      ageGroup,
      language,
      targetItem,
      useSilhouette: true,
      autoSpeakWord: false,
      promptTitle: '转一转 3D 影子，猜猜它是谁？',
      promptSubtitle:
        ageGroup === 'toddler'
          ? '用手指转一转这个黑蓝色的立体影子，选出正确的名字吧！'
          : '360° 拖动观察立体轮廓、把手与细节形状，猜中就能解锁真实原色！',
      hintText: `小提示：它属于「${targetCatLabel}」。${zhTarget.lookAndFeel}`,
      successNote: `答对啦！这就是 ${targetDisplay}！`,
      options,
      solved: false,
      failed: false,
      hintUsed: false,
      wrongOptionIds: new Set<string>(),
    };
  }

  if (mode === 'listen') {
    const distractors = pickDistractorItems(targetItem, optionCount - 1, ageGroup);
    const items = shuffleArray([targetItem, ...distractors]);
    const hideBehindSilhouette = ageGroup !== 'toddler';

    const options: GameOption[] = items.map((it) => {
      const zh = ZH_ITEM_INTROS[it.id];
      const lex = language === 'zh' ? null : MULTILINGUAL_LEXICON[it.id].item[language];

      if (language === 'zh') {
        return {
          id: it.id,
          primaryLabel: zh.word,
          secondaryLabel: ageGroup === 'scientist' ? getCategoryLabel(it.categoryId) : zh.phonetic,
          revealLabel: `${zh.word}（${zh.phonetic}）`,
          isCorrect: it.id === targetItem.id,
        };
      }

      if (ageGroup === 'toddler') {
        return {
          id: it.id,
          primaryLabel: lex!.word,
          secondaryLabel: zh.word,
          revealLabel: `${lex!.word} (${lex!.phonetic})`,
          isCorrect: it.id === targetItem.id,
        };
      }

      return {
        id: it.id,
        primaryLabel: zh.word,
        secondaryLabel: getCategoryLabel(it.categoryId),
        revealLabel: `${lex!.word} · ${lex!.phonetic}`,
        isCorrect: it.id === targetItem.id,
      };
    });

    const langName = LANG_LABEL[language];
    return {
      roundId: roundSeq++,
      mode,
      isRushRound,
      isPkRound,
      ageGroup,
      language,
      targetItem,
      useSilhouette: hideBehindSilhouette,
      autoSpeakWord: true,
      promptTitle: `听听${langName}读音，找到对应的宝贝！`,
      promptSubtitle: hideBehindSilhouette
        ? `先仔细听「${langName}」读出的是什么物品（随时可点再听一遍），选对就能揭开 3D 谜底！`
        : `看看台上的 3D 实物，再听听「${langName}」怎么读它，选出正确词卡吧！`,
      hintText: `小提示：它是「${targetCatLabel}」里的宝贝，再点一次「再听一遍」仔细听发音哦！`,
      successNote: `太棒了！${langName}读作 ${langTarget ? `${langTarget.word}（${langTarget.phonetic}）` : `${zhTarget.word}（${zhTarget.phonetic}）`}，就是「${zhTarget.word}」！`,
      options,
      solved: false,
      failed: false,
      hintUsed: false,
      wrongOptionIds: new Set<string>(),
    };
  }

  const realCategories = ITEM_CATEGORIES.filter((c): c is { id: RealCategoryId; label: string } => c.id !== 'all');
  const correctCat = realCategories.find((c) => c.id === targetItem.categoryId) ?? realCategories[0];
  const otherCats = shuffleArray(realCategories.filter((c) => c.id !== correctCat.id)).slice(0, optionCount - 1);
  const chosenCats = shuffleArray([correctCat, ...otherCats]);

  const options: GameOption[] = chosenCats.map((cat) => ({
    id: cat.id,
    primaryLabel: `${CATEGORY_META[cat.id].icon} ${cat.label}`,
    secondaryLabel: CATEGORY_META[cat.id].desc,
    isCorrect: cat.id === targetItem.categoryId,
  }));

  return {
    roundId: roundSeq++,
    mode,
    isRushRound,
    isPkRound,
    ageGroup,
    language,
    targetItem,
    useSilhouette: false,
    autoSpeakWord: true,
    promptTitle: `帮「${zhTarget.word}」找到回家的分类篮子！`,
    promptSubtitle: langTarget
      ? `台上的 3D 实物是 ${langTarget.word}（${zhTarget.word}），它平时属于哪一类呢？`
      : `仔细看看台上的 3D「${zhTarget.word}」，想一想它在生活中属于哪一类？`,
    hintText: `小提示：${zhTarget.lookAndFeel}`,
    successNote: `分类小能手！「${zhTarget.word}」正好属于「${CATEGORY_META[correctCat.id].icon} ${correctCat.label}」！`,
    options,
    solved: false,
    failed: false,
    hintUsed: false,
    wrongOptionIds: new Set<string>(),
  };
}
