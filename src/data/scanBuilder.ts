import type {
  DailyItemDefinition,
  ItemIntroSpec,
  ItemMultilingualLexicon,
  ItemPartSpec,
  PartBlueprint,
  ScanItemBlueprint,
  ScanModelConfig,
} from './types.ts';

function buildPartSpec(itemName: string, p: PartBlueprint): ItemPartSpec {
  const toddlerName = p.toddlerName ?? p.name;
  const scientistName = p.scientistName ?? p.name;
  return {
    id: p.id,
    color: p.color,
    content: {
      toddler: {
        name: toddlerName,
        nickname: p.nickname,
        structure: p.toddlerDesc,
        nutrition: p.lifeTip,
        funFact: p.funFact,
        narration: `这是${itemName}的${toddlerName}，${p.nickname}！${p.toddlerDesc}`,
      },
      explorer: {
        name: p.name,
        nickname: p.nickname,
        structure: p.explorerDesc,
        nutrition: p.lifeTip,
        funFact: p.funFact,
        narration: `${p.name}就像${p.nickname}。${p.explorerDesc}${p.lifeTip}`,
      },
      scientist: {
        name: scientistName,
        nickname: p.nickname,
        structure: p.scientistDesc,
        nutrition: p.lifeTip,
        funFact: p.funFact,
        narration: `${scientistName}：${p.scientistDesc}${p.funFact}`,
      },
    },
  };
}

/** 将一站式蓝图编译为前端页面所需的 DailyItemDefinition */
export function buildItemDefinition(bp: ScanItemBlueprint): DailyItemDefinition {
  const canSplit = bp.model.splitAxis !== 'none';
  const [p0, p1, p2] = bp.parts;

  const action0 = canSplit ? `切开看${bp.name}里面` : `近看${p1.name}`;
  const action1 = canSplit ? `拆出${p2.name}` : `再看${p2.name}`;
  const action2 = canSplit ? `合拢/再拆解${bp.name}` : `回到整体外观`;

  return {
    id: bp.id,
    name: bp.name,
    categoryId: bp.categoryId,
    category: bp.categoryLabel,
    aliases: bp.aliases,
    valueTabTitle: bp.valueTabTitle,
    stages: [
      {
        id: 'whole',
        shortName: '认识外观',
        instruction: {
          toddler: {
            title: bp.name,
            actionLabel: action0,
            hint: canSplit
              ? `转一转看真实的${bp.name}，点下面按钮或拖动拆解滑块切开看看！`
              : `转一转、拉近看真实的${bp.name}，再点下面按钮继续探索！`,
            tvHint: '方向键旋转观察，确认键推进。',
            narration: bp.intros.toddler,
          },
          explorer: {
            title: bp.name,
            actionLabel: action0,
            hint: canSplit
              ? `观察真实的${bp.name}外观，点击按钮或滑动下方滑块切开剖析内部结构。`
              : `仔细观察实拍扫描的${bp.name}外观细节，点击按钮深入探索构成。`,
            tvHint: '方向键旋转观察，确认键推进。',
            narration: bp.intros.explorer,
          },
          scientist: {
            title: bp.name,
            actionLabel: action0,
            hint: canSplit
              ? `观察真实模型外观，点击剖切或拖动拆解滑块进行分层生物学解剖。`
              : `多角度观察摄影测量级真实模型，点击进入下一步结构与原理解析。`,
            tvHint: '方向键旋转，确认键推进。',
            narration: bp.intros.scientist,
          },
        },
      },
      {
        id: 'inside',
        shortName: canSplit ? '切开剖面' : p1.name.slice(0, 4),
        instruction: {
          toddler: {
            title: `认识${p1.toddlerName ?? p1.name}`,
            actionLabel: action1,
            hint: canSplit
              ? `${p1.toddlerName ?? p1.name}露出来啦，再点一下把里面的核心拆出来！`
              : `${p1.toddlerName ?? p1.name}露出来啦，点一点听讲解！`,
            tvHint: '确认键继续探索。',
            narration: `哇，看到${p1.toddlerName ?? p1.name}啦！${p1.toddlerDesc}`,
          },
          explorer: {
            title: `${canSplit ? '剖开观察' : '近距离观察'}${p1.name}`,
            actionLabel: action1,
            hint: canSplit
              ? `观察真实的${p1.name}，可切换纵切/横切对比，或继续立体拆出${p2.name}！`
              : `观察真实的${p1.name}，点击继续聚焦${p2.name}。`,
            tvHint: '确认键继续。',
            narration: `来看看${bp.name}的${p1.name}：${p1.explorerDesc}`,
          },
          scientist: {
            title: `结构解析：${p1.scientistName ?? p1.name}`,
            actionLabel: action1,
            hint: canSplit
              ? `结合剖切面与生物学解剖档案观察，可切换纵/横切面或拆出${p2.scientistName ?? p2.name}。`
              : `结合真实扫描表面与解剖结构观察，点击聚焦${p2.scientistName ?? p2.name}。`,
            tvHint: '确认键聚焦核心。',
            narration: `现在解析${bp.name}的${p1.scientistName ?? p1.name}：${p1.scientistDesc}`,
          },
        },
      },
      {
        id: 'core',
        shortName: canSplit ? '立体拆解' : `探秘${p2.name.slice(0, 4)}`,
        instruction: {
          toddler: {
            title: `认识${p2.toddlerName ?? p2.name}啦`,
            actionLabel: action2,
            hint: `点选不同部位听讲解，或切换英语、粤语、潮汕话跟读！`,
            tvHint: '左右键切换部位。',
            narration: `这就是${bp.name}的${p2.toddlerName ?? p2.name}！${p2.toddlerDesc}`,
          },
          explorer: {
            title: `${bp.name}构成与知识全览`,
            actionLabel: action2,
            hint: `点选各部位或切到「${bp.valueTabTitle}」和「趣味问答」巩固知识。`,
            tvHint: '左右键切换部位，X 键透视。',
            narration: `${p2.name}是关键部分：${p2.explorerDesc}快去「趣味问答」挑战一下吧！`,
          },
          scientist: {
            title: `${bp.name}结构与科学总结`,
            actionLabel: action2,
            hint: `可自由旋转特写、开启半透明透视或切换四语科学词卡学习。`,
            tvHint: '左右键切换部位，X 键透视。',
            narration: `${p2.scientistName ?? p2.name}总结：${p2.scientistDesc}`,
          },
        },
      },
    ],
    parts: [buildPartSpec(bp.name, p0), buildPartSpec(bp.name, p1), buildPartSpec(bp.name, p2)],
    nutrition: bp.nutrition,
    quizzes: bp.quizzes,
  };
}

/** 提取普通话初识介绍词卡 */
export function buildZhIntro(bp: ScanItemBlueprint): ItemIntroSpec {
  return {
    word: bp.name,
    phonetic: bp.pinyin,
    lookAndFeel: bp.lookAndFeel,
    introByAge: bp.intros,
  };
}

/** 提取完整三语（英语 / 粤语 / 潮汕话）物品与全部部位词卡 */
export function buildMultilingualLexicon(bp: ScanItemBlueprint): ItemMultilingualLexicon {
  const parts: Record<string, Record<'en' | 'yue' | 'teochew', { word: string; phonetic: string; sentence: string }>> = {};
  for (const p of bp.parts) {
    parts[p.id] = {
      en: p.en,
      yue: p.yue,
      teochew: p.teochew,
    };
  }
  return {
    item: {
      en: bp.en,
      yue: bp.yue,
      teochew: bp.teochew,
    },
    parts,
  };
}

/** 提取 RealScanScene 所需的 3D 场景配置 */
export function buildScanModelConfig(bp: ScanItemBlueprint): ScanModelConfig {
  const anchors: Record<string, [number, number, number]> = {};
  for (const p of bp.parts) {
    anchors[p.id] = p.anchor;
  }
  return {
    ...bp.model,
    partOrder: [bp.parts[0].id, bp.parts[1].id, bp.parts[2].id],
    anchors,
  };
}
