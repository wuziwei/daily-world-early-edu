import { FRUIT_SCAN_PACK } from './packs/fruitPack.ts';
import { FOOD_LIFE_SCAN_PACK } from './packs/foodLifePack.ts';
import { SCIENCE_SCAN_PACK } from './packs/sciencePack.ts';
import { NATURE_LIFE_SCAN_PACK } from './packs/natureLifePack.ts';
import { ART_PLAY_SCAN_PACK } from './packs/artPlayPack.ts';
import { HOME_TECH_SCAN_PACK } from './packs/homeTechPack.ts';
import { ADVENTURE_LIFE_SCAN_PACK } from './packs/adventureLifePack.ts';
import { TECH_CRAFT_SCAN_PACK } from './packs/techCraftPack.ts';
import { KITCHEN_GARDEN_SCAN_PACK } from './packs/kitchenGardenPack.ts';
import { DAILY_TOOLS_SCAN_PACK } from './packs/dailyToolsPack.ts';
import { FRESH_PRODUCE_SCAN_PACK } from './packs/freshProducePack.ts';
import { BAKERY_TABLE_SCAN_PACK } from './packs/bakeryTablePack.ts';
import { ORCHARD_HARVEST_SCAN_PACK } from './packs/orchardHarvestPack.ts';
import { DAIRY_BAKERY_SCAN_PACK } from './packs/dairyBakeryPack.ts';
import {
  buildItemDefinition,
  buildMultilingualLexicon,
  buildScanModelConfig,
  buildZhIntro,
} from './scanBuilder.ts';
import type {
  DailyItemDefinition,
  ItemIntroSpec,
  ItemMultilingualLexicon,
  ScanItemBlueprint,
  ScanModelConfig,
} from './types.ts';

/**
 * 所有实拍扫描（Poly Haven CC0 + NVIDIA SimReady CC BY 4.0）物品蓝图总注册表
 * 扩展新物品只需在 src/data/packs/ 添加蓝图并在此数组注册，即可自动生效于 3D 场景、四语词卡、分龄科普与语音管线。
 */
export const ALL_SCAN_BLUEPRINTS: readonly ScanItemBlueprint[] = [
  ...FRUIT_SCAN_PACK,
  ...FOOD_LIFE_SCAN_PACK,
  ...SCIENCE_SCAN_PACK,
  ...NATURE_LIFE_SCAN_PACK,
  ...ART_PLAY_SCAN_PACK,
  ...HOME_TECH_SCAN_PACK,
  ...ADVENTURE_LIFE_SCAN_PACK,
  ...TECH_CRAFT_SCAN_PACK,
  ...KITCHEN_GARDEN_SCAN_PACK,
  ...DAILY_TOOLS_SCAN_PACK,
  ...FRESH_PRODUCE_SCAN_PACK,
  ...BAKERY_TABLE_SCAN_PACK,
  ...ORCHARD_HARVEST_SCAN_PACK,
  ...DAIRY_BAKERY_SCAN_PACK,
];

/** 红富士苹果沿用独立精品科普定义，在此统一登记其 CC0 实拍扫描 3D 场景配置 */
export const APPLE_SCAN_MODEL_CONFIG: ScanModelConfig = {
  url: '/models/food_apple_01/food_apple_01_1k.gltf',
  targetSize: 2.38,
  standY: -1.12,
  splitAxis: 'y',
  cutFace: 'apple',
  partOrder: ['skin', 'flesh', 'core'],
  anchors: {
    skin: [0.95, 0.25, 0.25],
    flesh: [-0.52, 0.05, 0.45],
    core: [0.0, 0.06, 0.1],
  },
};

/** 全部 CC0 实拍扫描物品的 3D 场景配置映射（含 apple + 全部 Pack） */
export const REAL_SCAN_MODEL_CONFIGS: Record<string, ScanModelConfig> = {
  apple: APPLE_SCAN_MODEL_CONFIG,
  ...Object.fromEntries(ALL_SCAN_BLUEPRINTS.map((bp) => [bp.id, buildScanModelConfig(bp)])),
};

export function getRealScanModelConfig(itemId: string): ScanModelConfig | undefined {
  return REAL_SCAN_MODEL_CONFIGS[itemId];
}

export function isRealScanItem(itemId: string): boolean {
  return Object.prototype.hasOwnProperty.call(REAL_SCAN_MODEL_CONFIGS, itemId);
}

export const REAL_SCAN_ITEMS: DailyItemDefinition[] = ALL_SCAN_BLUEPRINTS.map(buildItemDefinition);

export const REAL_SCAN_ZH_INTROS: Record<string, ItemIntroSpec> = Object.fromEntries(
  ALL_SCAN_BLUEPRINTS.map((bp) => [bp.id, buildZhIntro(bp)])
);

export const REAL_SCAN_LEXICON: Record<string, ItemMultilingualLexicon> = Object.fromEntries(
  ALL_SCAN_BLUEPRINTS.map((bp) => [bp.id, buildMultilingualLexicon(bp)])
);
