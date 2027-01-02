import type { AgeGroup, NutritionHighlight, PartContent, QuizItem, StageInstruction } from './eggKnowledge.ts';
import type { CutFaceKind } from '../scene/cutFaceTextures.ts';

export type ItemCategoryId = 'all' | 'fruit' | 'ingredient' | 'bakery' | 'science' | 'nature' | 'art' | 'life';

export const ITEM_CATEGORIES: Array<{ id: ItemCategoryId; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'fruit', label: '水果' },
  { id: 'ingredient', label: '食材蔬菜' },
  { id: 'bakery', label: '烘焙美食' },
  { id: 'science', label: '科学探索' },
  { id: 'nature', label: '自然玩趣' },
  { id: 'art', label: '音乐与益智' },
  { id: 'life', label: '生活与身体' },
];

export type LanguageId = 'zh' | 'en' | 'yue' | 'teochew';

export interface WordTranslation {
  word: string;
  phonetic: string;
  sentence: string;
}

export interface ItemPartSpec {
  id: string;
  color: string;
  content: Record<AgeGroup, PartContent>;
}

export interface ItemStageSpec {
  id: string;
  shortName: string;
  instruction: Record<AgeGroup, StageInstruction>;
}

export interface DailyItemDefinition {
  id: string;
  name: string;
  categoryId: Exclude<ItemCategoryId, 'all'>;
  category: string;
  aliases: string[];
  valueTabTitle: string;
  hasVarietyToggle?: boolean;
  stages: ItemStageSpec[];
  parts: ItemPartSpec[];
  nutrition: Record<
    AgeGroup,
    {
      headline: string;
      dailyTip: string;
      highlights: NutritionHighlight[];
    }
  >;
  quizzes: Record<AgeGroup, QuizItem[]>;
}

export interface ItemIntroSpec {
  word: string;
  phonetic: string;
  lookAndFeel: string;
  introByAge: Record<AgeGroup, string>;
}

export interface ItemMultilingualLexicon {
  item: Record<Exclude<LanguageId, 'zh'>, WordTranslation>;
  parts: Record<string, Record<Exclude<LanguageId, 'zh'>, WordTranslation>>;
}

/** 实拍扫描 3D 模型场景配置（纯数据，便于跨端导出与自动注册） */
export interface ScanModelConfig {
  url: string;
  targetSize: number;
  /** 接影地面高度微调；缺省自动根据包围盒底面精准贴合 */
  standY?: number;
  /** 模型初始展示欧拉旋转角 [rx, ry, rz]（弧度） */
  defaultRotation?: [number, number, number];
  /** 若源 glTF 包含多个散落变体（如 5 颗梨/瘪球/多株草），仅保留指定节点名称作为主角 */
  onlyNodes?: string[];
  /** 隐藏源 glTF 中的冗余辅助配件（如过长挂绳） */
  hideNodes?: string[];
  splitAxis: 'none' | 'x' | 'y' | 'z';
  /** 是否支持在舞台实时切换「纵切 / 横切」双方向生物解剖面（仅限 x/y 植物类） */
  dualCutAxis?: boolean;
  cutFace?: CutFaceKind;
  partOrder: [string, string, string];
  anchors: Record<string, [number, number, number]>;
}

/** 单个部位的完整分龄与四语声明 */
export interface PartBlueprint {
  id: string;
  color: string;
  anchor: [number, number, number];
  name: string;
  toddlerName?: string;
  scientistName?: string;
  nickname: string;
  /** 2-4 岁：感官拟人短句 */
  toddlerDesc: string;
  /** 5-7 岁：生活观察与因果 */
  explorerDesc: string;
  /** 8-10 岁：准确科学/物理/生物原理 */
  scientistDesc: string;
  /** 食用、使用或安全常识 */
  lifeTip: string;
  /** 真实小发现（面向所有年龄的可读亮点） */
  funFact: string;
  /** 完整三语部位词卡（禁止模板占位） */
  en: WordTranslation;
  yue: WordTranslation;
  teochew: WordTranslation;
}

/** 一站式实拍扫描早教物品蓝图：新增物品只需编写 1 份蓝图并注册进 Pack */
export interface ScanItemBlueprint {
  id: string;
  name: string;
  pinyin: string;
  categoryId: Exclude<ItemCategoryId, 'all'>;
  categoryLabel: string;
  valueTabTitle: string;
  aliases: string[];
  model: Omit<ScanModelConfig, 'partOrder' | 'anchors'>;
  lookAndFeel: string;
  intros: Record<AgeGroup, string>;
  parts: [PartBlueprint, PartBlueprint, PartBlueprint];
  nutrition: Record<
    AgeGroup,
    {
      headline: string;
      dailyTip: string;
      highlights: NutritionHighlight[];
    }
  >;
  quizzes: Record<AgeGroup, QuizItem[]>;
  en: WordTranslation;
  yue: WordTranslation;
  teochew: WordTranslation;
}
