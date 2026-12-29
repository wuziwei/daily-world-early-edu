import type { AgeGroup, NutritionHighlight, PartContent, QuizItem, StageInstruction } from './eggKnowledge.ts';
import {
  AGE_QUIZZES as EGG_QUIZZES,
  EGG_PARTS,
  NUTRITION_OVERVIEW as EGG_NUTRITION,
  STAGE_INSTRUCTIONS as EGG_STAGE_INSTRUCTIONS,
  STAGE_ORDER as EGG_STAGE_ORDER,
  STAGE_SHORT_NAMES as EGG_STAGE_SHORT_NAMES,
} from './eggKnowledge.ts';

import { REAL_SCAN_ITEMS } from './realScanItems.ts';

export type ItemCategoryId = 'all' | 'fruit' | 'ingredient' | 'bakery' | 'life';

export const ITEM_CATEGORIES: Array<{ id: ItemCategoryId; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'fruit', label: '水果' },
  { id: 'ingredient', label: '食材蔬菜' },
  { id: 'bakery', label: '烘焙美食' },
  { id: 'life', label: '生活与身体' },
];

export type ItemId =
  | 'egg'
  | 'orange'
  | 'walnut'
  | 'apple'
  | 'tooth'
  | 'avocado'
  | 'kiwi'
  | 'pomegranate'
  | 'lemon'
  | 'lime'
  | 'pear'
  | 'lychee'
  | 'banana'
  | 'onion'
  | 'sweet_potato'
  | 'ginger'
  | 'croissant'
  | 'carrot_cake'
  | 'strawberry_cake'
  | 'tea_set'
  | 'pocket_watch'
  | 'wooden_bowl'
  | 'wrench';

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
  id: ItemId;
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

/** 鸡蛋完整定义（复用已有精调内容，保持单一数据源） */
export const EGG_ITEM_DEF: DailyItemDefinition = {
  id: 'egg',
  name: '鸡蛋',
  categoryId: 'ingredient',
  category: '食材蔬菜',
  aliases: ['鸡蛋', '蛋', '水煮蛋', '土鸡蛋', '白壳蛋', 'egg'],
  valueTabTitle: '食用价值',
  hasVarietyToggle: true,
  stages: EGG_STAGE_ORDER.map((id) => ({
    id,
    shortName: EGG_STAGE_SHORT_NAMES[id].replace(/^.{0}/, ''),
    instruction: EGG_STAGE_INSTRUCTIONS[id],
  })),
  parts: (Object.keys(EGG_PARTS) as Array<keyof typeof EGG_PARTS>).map((id) => ({
    id,
    color: EGG_PARTS[id].color,
    content: EGG_PARTS[id].content,
  })),
  nutrition: EGG_NUTRITION,
  quizzes: EGG_QUIZZES,
};

/** 橘子（蜜橘）高拟真 5 阶段分龄科普定义 */
export const ORANGE_ITEM_DEF: DailyItemDefinition = {
  id: 'orange',
  name: '橘子',
  categoryId: 'fruit',
  category: '水果',
  aliases: ['橘子', '桔子', '蜜橘', '橙子', '柑橘', 'orange'],
  valueTabTitle: '食用价值',
  stages: [
    {
      id: 'whole',
      shortName: '观察橘皮',
      instruction: {
        toddler: {
          title: '香喷喷的圆橘子',
          actionLabel: '揪开小绿帽',
          hint: '看看橘子坑坑洼洼的橙色外衣，点一下揪开顶上的小绿帽！',
          tvHint: '方向键转一转，按确认键揪开橘子小绿帽。',
          narration: '哇，一颗香喷喷、圆滚滚的大橘子！头顶还戴着一顶绿绿的小帽子，快来点一下揪开它吧！',
        },
        explorer: {
          title: '先观察橘皮上的小油点',
          actionLabel: '抠开顶部果蒂',
          hint: '拉近看看橘皮上密密麻麻的小凹点，那就是藏着清香的油胞，点击抠开果蒂！',
          tvHint: '方向键旋转观察油胞，按确认键抠开果蒂。',
          narration: '仔细看看橘子表皮，上面布满了一粒粒小小凹点，叫油胞，里面藏着清香的精油！先抠开顶部的绿果蒂吧。',
        },
        scientist: {
          title: '柑橘外果皮与油胞腺体',
          actionLabel: '揭开果蒂萼片',
          hint: '观察橘皮表面数千个下凹油胞与五瓣宿存花萼，点击分离果蒂准备剥皮。',
          tvHint: '方向键观察果蒂与油胞分布，确认键揭开果蒂。',
          narration: '柑橘外果皮表面密布含柠檬烯的油胞腺体，挤压时就会喷出清香精油。现在先分离顶部花萼果蒂。',
        },
      },
    },
    {
      id: 'stem',
      shortName: '抠开果蒂',
      instruction: {
        toddler: {
          title: '小绿帽打开啦',
          actionLabel: '剥开一片橘皮',
          hint: '闻到香香的味道了吗？点橘皮，一瓣一瓣帮橘子脱衣服！',
          tvHint: '连按确认键一瓣一瓣剥开橘子皮。',
          narration: '小绿帽打开啦，好香呀！现在点一下橘子皮，帮它脱掉橙色外套吧！',
        },
        explorer: {
          title: '果蒂松开了，开始剥橘皮',
          actionLabel: '剥下一瓣橘皮',
          hint: '点击橘皮瓣就能一片片向外翻剥，留意橘皮内侧软软的白海绵层。',
          tvHint: '连按确认键逐瓣剥离橘皮。',
          narration: '果蒂已经松开，从这里顺着剥皮最省力！点击每一瓣橘皮，看看里面白色的海绵层。',
        },
        scientist: {
          title: '分离外果皮与海绵状中果皮',
          actionLabel: '剥离外果皮瓣',
          hint: '逐瓣点击剥离橘皮，观察外侧橙色油胞层与内侧白色松软中果皮的清晰分层。',
          tvHint: '按确认键逐瓣剥离果皮。',
          narration: '剥皮时可以清楚看到双层结构：外层是橙色油胞外果皮，内层是松软透气的白色海绵状中果皮。',
        },
      },
    },
    {
      id: 'peeling',
      shortName: '逐瓣剥皮',
      instruction: {
        toddler: {
          title: '剥掉橙色小外套',
          actionLabel: '再剥一片橘皮',
          hint: '点一点剩下的橘皮，马上就能看见里面白丝丝的小网衣啦！',
          tvHint: '继续按确认键剥掉剩余橘皮。',
          narration: '一瓣又一瓣，橘子皮像小花瓣一样翻开啦，继续把剩下的橘皮剥干净吧！',
        },
        explorer: {
          title: '把橘皮一瓣瓣剥干净',
          actionLabel: '剥下一瓣橘皮',
          hint: '继续点击剩余橘皮瓣或一键剥净，露出包裹果瓣的白色橘络网。',
          tvHint: '连按确认键剥净橘皮。',
          narration: '橘皮快剥完啦！注意看紧紧缠在橘子肉外面的那些白色细丝，它们叫橘络哦。',
        },
        scientist: {
          title: '剥净果皮显露维管束橘络',
          actionLabel: '剥离下一瓣',
          hint: '剥除全部果皮瓣后，将完整露出输送水分与糖分的网状白色维管束（橘络）。',
          tvHint: '按确认键完成果皮剥离。',
          narration: '剥离果皮后，紧贴内果皮表面交织的白色细丝正是橘络，它们是果实的营养输送管道。',
        },
      },
    },
    {
      id: 'pith',
      shortName: '认识橘络',
      instruction: {
        toddler: {
          title: '白白的小网衣出现啦',
          actionLabel: '理开白丝掰橘瓣',
          hint: '这些白白细细的小丝叫橘络，点一下就能把橘子瓣掰开啦！',
          tvHint: '按确认键理开白丝并掰开橘子瓣。',
          narration: '看呀，橘子肉外面穿着一件白色的细网衣，叫橘络，它也能吃哦！点一下掰开橘子瓣吧。',
        },
        explorer: {
          title: '理开橘络，准备掰开橘瓣',
          actionLabel: '掰开橘子瓣',
          hint: '白色橘络富含膳食纤维其实很有营养！点击把一瓣瓣月亮般的橘子肉掰开。',
          tvHint: '按确认键掰开橘子果瓣。',
          narration: '很多人吃橘子喜欢撕掉这些白丝，其实橘络富含膳食纤维，一起吃更健康。现在点击掰开橘子瓣吧！',
        },
        scientist: {
          title: '维管束橘络与内果皮瓣膜',
          actionLabel: '展开全部果瓣',
          hint: '橘络负责将叶片光合产物运送到每一瓣果肉中。点击展开 10 瓣果肉并解剖单瓣汁胞。',
          tvHint: '按确认键展开果瓣并观察汁胞与橘籽。',
          narration: '橘络本质是植物维管束网络，富含橙皮苷与膳食纤维。点击即可展开十瓣月牙形果肉并观察内部汁胞与种子。',
        },
      },
    },
    {
      id: 'segments',
      shortName: '掰瓣看汁胞',
      instruction: {
        toddler: {
          title: '哇！弯弯的小月亮果瓣',
          actionLabel: '合上/再展开橘瓣',
          hint: '好多弯弯的橙色小月亮！点一点看里面水灵灵的果粒和橘籽吧。',
          tvHint: '左右键切换部位听讲解，确认键开合果瓣。',
          narration: '哇塞！一瓣一瓣像弯弯的小月亮围成一朵花！咬下去一粒一粒全是甜甜的果汁，但小种子要吐出来哦。',
        },
        explorer: {
          title: '晶莹汁胞与橘籽全现身',
          actionLabel: '开合橘子瓣',
          hint: '拉近看看剖开的果瓣里一颗颗水滴形的橙色汁胞，以及藏在中间的橘籽！',
          tvHint: '左右键切换部位，X 键开启半透明透视。',
          narration: '你看！每一瓣橘子肉其实都是由成百上千颗水滴状的小汁胞挤在一起组成的，咬开就爆出甜甜的维 C 果汁！',
        },
        scientist: {
          title: '囊衣、纺锤形汁胞与种子解剖',
          actionLabel: '开合果瓣剖面',
          hint: '点击 5 大解剖结构或开启透视，观察内果皮囊衣、充满液泡的纺锤汁胞与水滴形橘籽。',
          tvHint: '左右键切换部位，X 键开关半透明透视。',
          narration: '柑橘果肉由无数饱满的纺锤形汁胞紧密排列而成，外覆半透膜状内果皮囊衣，内侧轴心处孕育着橘籽。',
        },
      },
    },
  ],
  parts: [
    {
      id: 'peel',
      color: '#EA580C',
      content: {
        toddler: {
          name: '橘子皮',
          nickname: '香喷喷的橙色外套',
          structure: '橘子皮上有好多小小圆圆的小坑，摸起来软软的，挤一挤会闻到清甜的橘子香。',
          nutrition: '新鲜橘皮有点苦不直接生吃，晒干变成陈皮就能泡水炖汤啦！',
          funFact: '剥完橘子手香香的，就是橘子皮上的小油点送给你的香水。',
          narration: '这是橘子皮，上面有好多小油点，剥开的时候会散发出甜甜的清香！',
        },
        explorer: {
          name: '橘皮与油胞',
          nickname: '自带香水的保护衣',
          structure: '外层橙色布满下凹的油胞小囊，内层是白白软软的海绵层，能防止橘子摔伤。',
          nutrition: '橘皮晒干陈放后叫“陈皮”，是中国传统的香料与食材；但剥完橘皮记得洗洗手，不要揉眼睛。',
          funFact: '如果把新鲜橘皮对着气球挤出一点点油胞汁液，里面的柠檬烯甚至能让气球“啪”地破掉！',
          narration: '橘子皮外层藏满芳香油胞，内层像白色海绵一样减震防撞，晒干后还能做成香喷喷的陈皮。',
        },
        scientist: {
          name: '外果皮与海绵中果皮',
          nickname: '含柠檬烯的双层保护壳',
          structure: '外果皮呈橙黄色并密布分泌腔（油胞），内含挥发性单萜类化合物柠檬烯；中果皮为白色疏松海绵组织，提供缓冲与隔热。',
          nutrition: '富含类黄酮与果胶，经规范清洗晒制陈化为陈皮后用于膳食调味；鲜果皮需避免精油入眼刺激。',
          funFact: '油胞精油中的柠檬烯能溶解乳胶橡胶分子链，这正是橘皮汁能瞬间戳破气球的化学原理。',
          narration: '橘皮由含油胞的外果皮和海绵状中果皮构成，油胞富含柠檬烯精油，既能驱虫防菌，也是柑橘清香的来源。',
        },
      },
    },
    {
      id: 'stem',
      color: '#15803D',
      content: {
        toddler: {
          name: '绿果蒂',
          nickname: '头顶的小绿星星',
          structure: '长在橘子最顶上，像一顶五角星形状的小绿帽子，以前连在橘子树枝上。',
          nutrition: '果蒂越翠绿越新鲜，吃之前揪下来丢进厨余垃圾桶就好。',
          funFact: '小橘子挂在树上晒太阳时，就是靠这根小把儿喝水和长大的！',
          narration: '头顶这颗像小星星一样的绿帽子叫果蒂，橘子长在树上时就是靠它喝水的。',
        },
        explorer: {
          name: '果蒂与花萼',
          nickname: '橘子长大的营养吸管',
          structure: '由五瓣星状宿存花萼和短果梗组成，是橘子从树枝吸收水分和养分的唯一通道。',
          nutrition: '挑橘子的小窍门：果蒂翠绿饱满说明刚摘不久很新鲜；如果发黑干枯就放了比较久。',
          funFact: '橘子开花凋谢后，花托和花萼不会掉，而是一直留下来变成橘子顶上的小绿星。',
          narration: '绿果蒂由五瓣花萼和果梗组成，橘子在树上全靠它输送水分，挑橘子时果蒂越绿越新鲜。',
        },
        scientist: {
          name: '果梗与宿存花萼',
          nickname: '果树维管束总接口',
          structure: '柑橘开花授粉后子房膨大成果实，底部的五裂花萼宿存形成星状果蒂，内部维管束与果心轴脉直接相连。',
          nutrition: '不可食用，但它是判断采后储藏新鲜度的重要感官标志（翠绿柔韧代表失水少）。',
          funFact: '果梗处自然形成的离层会在果实成熟后逐渐松动，使成熟橘子更易采摘。',
          narration: '果蒂由宿存花萼与果梗构成，将枝条养分导入果实内部，其翠绿程度直观反映采摘后的保鲜状态。',
        },
      },
    },
    {
      id: 'pith',
      color: '#F1F5F9',
      content: {
        toddler: {
          name: '白色橘络',
          nickname: '甜甜的白色小网丝',
          structure: '像蛛网一样缠在橘子瓣外面的白色细丝，摸起来软软的。',
          nutrition: '这些小白丝能帮小肚肚做体操，可以和橘子肉一起吃掉哦！',
          funFact: '橘子越大越甜，身上的小白丝帮它运送了好多好多甜汁水。',
          narration: '缠在橘子外面的小白丝叫橘络，能帮小肚子消化，可以和橘子肉一起吃下去哦。',
        },
        explorer: {
          name: '白色橘络',
          nickname: '果肉外面的营养输送网',
          structure: '交织在橘皮与橘瓣之间的白色纤维网，负责把养分送进每一瓣果肉里。',
          nutrition: '橘络里富含膳食纤维和天然橙皮苷，吃橘子时不用一根根挑干净，带着一起吃更健康。',
          funFact: '如果把橘络放到放大镜下看，会发现它们其实是一捆捆极细的中空小吸管！',
          narration: '白色橘络是橘子输送营养的小吸管网，富含膳食纤维，吃橘子时带着一起吃对肠胃特别好。',
        },
        scientist: {
          name: '橘络（维管束网络）',
          nickname: '植物营养运输管道',
          structure: '分布在中果皮与内果皮之间的网状维管束组织，包含木质部导管与韧皮部筛管，向各心皮果瓣输送水分与蔗糖。',
          nutrition: '富含不可溶性膳食纤维与生物类黄酮（芦丁、橙皮苷），有助于延缓果糖吸收速度并支持肠道菌群。',
          funFact: '整果连橘络食用比单纯榨果汁保留了数倍膳食纤维，且血糖上升更平稳。',
          narration: '橘络是柑橘果实的维管束运输网络，富含膳食纤维和生物类黄酮，整果连络食用比纯喝果汁健康得多。',
        },
      },
    },
    {
      id: 'segment',
      color: '#FB923C',
      content: {
        toddler: {
          name: '橘瓣与汁胞',
          nickname: '会爆汁的小月亮',
          structure: '一瓣一瓣像弯弯的小月亮，薄皮里面挤满了水灵灵的小橙粒！',
          nutrition: '吃橘子能补充维生素 C，帮小朋友少感冒、牙龈更健康。',
          funFact: '一颗橘子常常藏着 9 到 12 瓣小月亮，你可以和爸爸妈妈数一数分着吃！',
          narration: '弯弯的橘子瓣里挤满了一粒粒爆汁的小果粒，富含维生素 C，帮你身体棒棒少感冒！',
        },
        explorer: {
          name: '月牙果瓣与汁胞',
          nickname: '装着维 C 果汁的小水滴',
          structure: '半透明的薄囊衣把一瓣瓣果肉包好，里面排列着上百颗晶莹饱满的水滴状汁胞。',
          nutrition: '橘子富含维生素 C、钾和胡萝卜素，能增强抵抗力；但一天吃 1 到 2 个就好，吃太多皮肤可能会暂时变黄哦。',
          funFact: '为什么橘子瓣咬下去粒粒分明？因为每颗汁胞都是一个充满果汁的独立巨型植物囊泡！',
          narration: '每一瓣橘子里都整齐排列着上百颗水滴状汁胞，满载维生素 C 和果糖，但每天吃一两个最合适，吃太多手心会暂时泛黄哦。',
        },
        scientist: {
          name: '内果皮囊衣与纺锤汁胞',
          nickname: '富含抗坏血酸的液泡集群',
          structure: '柑橘属植物特有的“柑果”结构：每个心皮发育为一瓣囊衣，内壁表皮细胞特化膨大形成充满液泡汁液的纺锤状汁胞（Juice Vesicles）。',
          nutrition: '每 100g 柑橘约含 28–35mg 维生素 C、β-隐黄质与柠檬酸，促进铁吸收与胶原合成。过量摄入胡萝卜素可能引起短暂可逆的胡萝卜素血症（手足泛黄）。',
          funFact: '橘子清甜微酸的口感来自柠檬酸与果糖、蔗糖的糖酸比平衡。',
          narration: '柑橘果瓣由内果皮囊衣包裹着密集的纺锤形汁胞，富含维生素 C、柠檬酸与类胡萝卜素，适量食用有助于胶原合成与铁吸收。',
        },
      },
    },
    {
      id: 'seed',
      color: '#FEF3C7',
      content: {
        toddler: {
          name: '橘子籽',
          nickname: '藏在肉里的小水滴种子',
          structure: '藏在橘瓣靠中间的位置，小小滑滑的，像一粒乳黄色的小水滴。',
          nutrition: '吃橘子时要把小籽轻轻吐出来，不能呛进喉咙哦！',
          funFact: '把洗干净的小橘籽种进湿润花盆里，过些天还能长出绿油油的小橘苗！',
          narration: '藏在橘瓣里这颗滑滑的小水滴是橘子籽，吃橘子时记得吐出来，种进土里还能发芽呢！',
        },
        explorer: {
          name: '橘籽（种子）',
          nickname: '未来的小橘子树',
          structure: '呈水滴形，一头圆一头尖，外面包着微滑的种皮，紧紧靠在橘瓣的内侧边缘。',
          nutrition: '橘籽味道发苦且坚硬，食用时吐出即可，不小心吞下一颗也不用害怕，会自然排出。',
          funFact: '柑橘种子常常有“多胚现象”，有时一颗橘子籽甚至能同时冒出两棵双胞胎小苗！',
          narration: '橘籽躲在橘瓣靠中心的一侧，咬起来发苦，吃的时候要吐出来。如果种进泥土里，它还能长成小橘树苗。',
        },
        scientist: {
          name: '柑橘种子（胚珠发育体）',
          nickname: '常具多胚特性的繁殖体',
          structure: '着生于中轴胎座内缘，由光滑革质外种皮、膜质内种皮、子叶与胚构成；部分无核品种通过单性结实或自交不亲和减少了种子形成。',
          nutrition: '不可食用，含苦味柠檬苦素类物质；低龄儿童食用有核橘子时需注意防呛咳。',
          funFact: '柑橘是植物学中著名的“珠心多胚”代表，一粒种子内常同时发育出一个有性胚与多个无性克隆胚。',
          narration: '橘籽着生于果实中轴胎座，由种皮和胚构成。柑橘常具有独特的多胚现象，一粒种子可能萌发出多株幼苗。',
        },
      },
    },
  ],
  nutrition: {
    toddler: {
      headline: '酸甜多汁小橘子，活力满满少感冒',
      dailyTip: '每天吃 1 个剥好去籽的小橘子，甜甜水灵灵，小手吃完记得洗一洗！',
      highlights: [
        { title: '少生病', value: '维生素 C', detail: '像小小护卫队，保护身体抵抗小感冒。' },
        { title: '补水分', value: '满满果汁', detail: '秋冬天吃橘子，喉咙润润不干燥。' },
        { title: '好消化', value: '白色橘络', detail: '软软的小白丝帮小肚肚顺顺畅畅。' },
      ],
    },
    explorer: {
      headline: '天然维 C 补给站，连着橘络吃更棒',
      dailyTip: '5-7 岁每天 1 到 2 个橘子最合适；饭后吃不刺激肠胃，记得把籽吐干净。',
      highlights: [
        { title: '增强抵抗力', value: '维生素 C', detail: '帮助免疫细胞打败病菌，还能保护牙龈不出血。' },
        { title: '保护视力与皮肤', value: '胡萝卜素', detail: '橘子橙黄的颜色藏着类胡萝卜素，但一次别贪吃太多哦。' },
        { title: '肠道小扫帚', value: '膳食纤维', detail: '囊衣和白色橘络里的纤维帮肚子消化通畅。' },
      ],
    },
    scientist: {
      headline: '柑橘核心营养与科学食用原则',
      dailyTip: '每 100g 约含 30mg 维生素 C 与丰富柠檬酸。建议整果连橘络食用，每日 1–2 枚，避免过量引起皮肤短暂泛黄。',
      highlights: [
        { title: '抗氧化与铁吸收', value: '维 C ~30 mg / 100g', detail: '参与胶原蛋白合成，显著提升植物性食物中非血红素铁的吸收率。' },
        { title: '植物活性多酚', value: '橙皮苷与类黄酮', detail: '集中于橘络与囊衣，具抗氧化与微循环保护作用。' },
        { title: '天然矿物质平衡', value: '钾 ~150 mg / 100g', detail: '低钠高钾、约 87% 含水量，清爽补水且热量温和。' },
      ],
    },
  },
  quizzes: {
    toddler: [
      {
        question: '剥橘子皮的时候，香香的味道是从哪里跑出来的呀？',
        options: ['橘子皮上的小油点', '桌子下面', '石头里'],
        correctIndex: 0,
        explanation: '答对啦！橘子皮上密密麻麻的小油点藏着香香的橘子味道！',
      },
      {
        question: '吃橘子瓣的时候，咬到硬硬滑滑的小橘籽应该怎么办？',
        options: ['使劲嚼碎', '轻轻吐出来', '塞进耳朵里'],
        correctIndex: 1,
        explanation: '真聪明！小橘籽苦苦硬硬的，要轻轻吐出来才安全哦。',
      },
    ],
    explorer: [
      {
        question: '橘子肉外面缠着的白色细丝（橘络），下面哪种做法更健康？',
        options: ['一点不剩全部撕掉', '和橘子瓣一起吃，补充膳食纤维', '涂上胶水'],
        correctIndex: 1,
        explanation: '答对了！白色橘络是营养输送网，富含膳食纤维，一起吃对肠道特别好。',
      },
      {
        question: '挑选新鲜橘子时，看头顶的果蒂哪种更好？',
        options: ['翠绿饱满的果蒂', '干枯发黑的果蒂', '完全看不出区别'],
        correctIndex: 0,
        explanation: '真棒！果蒂翠绿说明橘子刚摘不久、水分充足最新鲜。',
      },
    ],
    scientist: [
      {
        question: '为什么整颗橘子连橘络直接吃，比把橘子榨成纯果汁更健康？',
        options: ['榨汁会破坏全部水分', '整果保留了囊衣与橘络中的膳食纤维，能延缓果糖吸收', '果汁里没有任何糖分'],
        correctIndex: 1,
        explanation: '完全正确！完整膳食纤维与类黄酮不仅有益肠道，还能避免游离糖引起的血糖剧烈波动。',
      },
      {
        question: '为什么连续吃很多橘子后，手心和鼻尖可能会暂时微微泛黄？',
        options: ['橘子皮掉色染的', '过量胡萝卜素暂时沉积在皮肤角质层（胡萝卜素血症）', '维生素 C 太多中毒了'],
        correctIndex: 1,
        explanation: '准确！这是短暂可逆的胡萝卜素沉积现象，减少摄入几天后就会自然消退。',
      },
    ],
  },
};

/** 核桃（坚果）高拟真 5 阶段分龄科普定义 */
export const WALNUT_ITEM_DEF: DailyItemDefinition = {
  id: 'walnut',
  name: '核桃',
  categoryId: 'ingredient',
  category: '食材蔬菜',
  aliases: ['核桃', '坚果', '山核桃', '胡桃', 'walnut'],
  valueTabTitle: '食用价值',
  stages: [
    {
      id: 'whole',
      shortName: '观察硬壳',
      instruction: {
        toddler: {
          title: '皱巴巴的小硬核桃',
          actionLabel: '咔哒夹一下',
          hint: '核桃穿了一身硬邦邦的木头盔甲，点一下请核桃夹帮它开条缝！',
          tvHint: '方向键转一转，按确认键咔哒夹裂核桃壳。',
          narration: '哇，这颗核桃穿着一身皱巴巴、硬邦邦的木头铠甲！可不能用牙齿咬，快来点一下帮它咔哒夹开吧！',
        },
        explorer: {
          title: '观察木质皱壳与合缝线',
          actionLabel: '沿缝夹裂核桃',
          hint: '转一转找找核桃正中间那条合缝线，用核桃夹顺着缝隙夹最容易裂开！',
          tvHint: '方向键找到中缝，按确认键夹裂核桃。',
          narration: '仔细看看核桃壳，它像两只扣在一起的小木碗，中间有一条合缝线。点击顺着合缝线夹裂它吧！',
        },
        scientist: {
          title: '高强度木质内果皮与合缝结构',
          actionLabel: '施加夹力破壳',
          hint: '核桃硬壳是高度木质化的内果皮，观察表面沟壑与中缝，点击沿天然合缝线施力裂壳。',
          tvHint: '方向键观察核桃沟壑与合缝线，确认键破壳。',
          narration: '核桃硬壳其实是高度木质化的内果皮，靠极厚的石细胞保护种子。顺着天然双瓣合缝线施力即可高效裂开。',
        },
      },
    },
    {
      id: 'cracked',
      shortName: '沿缝夹裂',
      instruction: {
        toddler: {
          title: '咔嚓！硬壳裂开啦',
          actionLabel: '掰开两半硬壳',
          hint: '硬壳裂出一条大缝啦，点一下把它像小贝壳一样打开！',
          tvHint: '按确认键打开两半硬核桃壳。',
          narration: '咔嚓一声！硬核桃壳裂开一条大缝啦，快来把它像小贝壳一样轻轻掰开吧！',
        },
        explorer: {
          title: '合缝线已经裂开',
          actionLabel: '打开两半核桃壳',
          hint: '核桃壳沿着天然缝隙裂成了两半，点击把它向两边优雅掰开！',
          tvHint: '按确认键向两侧掰开核桃壳。',
          narration: '太顺手了！硬壳沿着合缝线稳稳裂开了，点击把两半木质外壳打开，看看里面藏着什么宝贝。',
        },
        scientist: {
          title: '沿缝断裂，准备分离双瓣壳体',
          actionLabel: '分离两侧外壳',
          hint: '合缝处纤维结合力弱于壳壁，已形成贯通裂隙。点击将两半厚壁木壳向两侧展开。',
          tvHint: '按确认键分离两半木质硬壳。',
          narration: '断裂准确发生在双瓣合缝处，现在将两半厚壁硬壳向两侧展开，观察内部隔膜与核桃仁。',
        },
      },
    },
    {
      id: 'shellOpen',
      shortName: '掰开外壳',
      instruction: {
        toddler: {
          title: '中间有个小木墙！',
          actionLabel: '取出小木片',
          hint: '看！两块核桃肉中间夹着一片薄薄的棕色小木片，点一下拿开它！',
          tvHint: '按确认键取出中间的棕色薄木片。',
          narration: '哇，硬壳打开啦！中间夹着一片薄薄的棕色小木片，叫分心木，点一下把它轻轻拿出来吧！',
        },
        explorer: {
          title: '发现了夹在中间的分心木',
          actionLabel: '取出分心木隔膜',
          hint: '这片薄薄脆脆的棕色隔片叫“分心木”，把核桃仁隔成左右两半。点击取出它！',
          tvHint: '按确认键取出分心木隔膜。',
          narration: '看正中间那片棕色薄片，它叫分心木，就像小房间里的隔断墙！吃核桃前要把它挑出来，点一下拿开吧。',
        },
        scientist: {
          title: '中隔膜（分心木）与种仁固定',
          actionLabel: '移除分心木隔膜',
          hint: '分心木是木质化的心皮隔膜，防止脆嫩子叶在运输震动中碎裂。点击移除它以观察完整核桃仁。',
          tvHint: '按确认键移除分心木。',
          narration: '核桃内腔中央的薄木片称为分心木，是木质化子房隔膜，起到支撑和防震作用。点击移除即可看清完整种仁。',
        },
      },
    },
    {
      id: 'septum',
      shortName: '取出分心木',
      instruction: {
        toddler: {
          title: '露出香香的核桃仁啦',
          actionLabel: '仔细看像不像大脑',
          hint: '核桃仁皱皱的，像不像一朵蝴蝶或小小的大脑呀？点一下近距离看！',
          tvHint: '按确认键拉近观察核桃仁。',
          narration: '小木片拿掉啦！里面藏着两半对称、皱皱香香的核桃仁，看起来是不是特别像小小的大脑呀？',
        },
        explorer: {
          title: '完整露出蝴蝶状核桃仁',
          actionLabel: '展开观察核桃仁',
          hint: '去掉分心木后，金棕色的完整核桃仁现身了！点击分开仔细看看它的皱褶和薄种皮。',
          tvHint: '按确认键展开观察核桃仁与薄种皮。',
          narration: '完整饱满的核桃仁露出来啦！外面那层微微发涩的薄皮其实藏着好多抗氧化营养，现在拉近仔细看看它吧。',
        },
        scientist: {
          title: '双瓣折叠子叶与多酚种皮',
          actionLabel: '微距解析核桃仁',
          hint: '分心木已移除，观察高度折叠增容的左右子叶与琥珀色薄种皮，点击展开深入解析。',
          tvHint: '按确认键展开微距结构解析。',
          narration: '核桃仁实质是两片高度折叠、富含油脂的子叶，折叠形态能在有限壳腔内储存最多发芽能量。',
        },
      },
    },
    {
      id: 'kernel',
      shortName: '探秘核桃仁',
      instruction: {
        toddler: {
          title: '给小脑袋加油的香核桃！',
          actionLabel: '合上/再看核桃仁',
          hint: '点一点外壳、分心木或核桃仁，听听它们有什么神奇本领！',
          tvHint: '左右键切换部位，X 键开关透视。',
          narration: '香喷喷的核桃仁来啦！里面有让小脑袋灵活聪明的健康好油脂，每天吃两三颗就刚刚好哦！',
        },
        explorer: {
          title: '香脆营养的“小大脑”',
          actionLabel: '开合核桃壳对比',
          hint: '点选不同部位查看构造与营养，别忘了去「食用价值」看看每天该吃几颗！',
          tvHint: '左右键切换部位详解，X 键开关透视。',
          narration: '核桃仁富含植物性欧米伽三好油脂，能支持大脑和神经健康发育！记得每天吃两三颗，别一次吃太多哦。',
        },
        scientist: {
          title: '核桃完整结构与脂肪酸营养解析',
          actionLabel: '开合壳仁剖面',
          hint: '可点击 5 大解剖部位或开启半透明透视，了解木质壳、分心木、薄种皮与 Omega-3 营养科学。',
          tvHint: '左右键切换部位，X 键开启半透明透视。',
          narration: '核桃仁约含 65% 优质油脂，其中阿尔法亚麻酸占比在常见坚果中名列前茅，薄种皮则富含天然多酚抗氧化物。',
        },
      },
    },
  ],
  parts: [
    {
      id: 'huskShell',
      color: '#926036',
      content: {
        toddler: {
          name: '核桃硬壳',
          nickname: '皱巴巴的小木头盔甲',
          structure: '核桃壳表面有很多弯弯的纹路，硬邦邦的，一定要用核桃夹打开，千万不能用小牙直接咬哦！',
          nutrition: '硬壳不能吃，吃完要帮妈妈收进垃圾桶。',
          funFact: '核桃长在树上时，硬壳外面其实还包着一层绿油油的大青皮呢！',
          narration: '这是硬邦邦的核桃壳，要请核桃夹帮忙打开，千万不要用小牙齿直接咬哦。',
        },
        explorer: {
          name: '木质核桃壳',
          nickname: '双瓣扣合的坚固铠甲',
          structure: '由左右两半紧密扣合而成，表面沟壑纵横，内部质地厚实，能保护种子安全过冬。',
          nutrition: '不可食用；开核桃要使用专用核桃夹，避免用门夹或牙齿硬咬伤到牙釉质。',
          funFact: '古时候人们还把纹路特别对称漂亮的文玩核桃放在手里盘着玩呢！',
          narration: '核桃壳由两半木质硬壳沿中缝扣合而成，超级结实，开壳一定要用核桃夹保护牙齿。',
        },
        scientist: {
          name: '木质内果皮（核桃壳）',
          nickname: '高密度石细胞复合壳',
          structure: '由极厚壁木质化石细胞交锁构成，抗压强度极高，仅在双心皮融合的中缝处具备相对可控的解理面。',
          nutrition: '不可食用；切勿用牙齿咬壳，以免造成牙釉质隐裂或折断。',
          funFact: '植物学上核桃属于核果类（假核果），我们敲开的硬壳其实是“内果皮”而非果皮最外层，最外层的绿色青皮在采收后已剥除。',
          narration: '核桃硬壳是高度木质化的内果皮，由交锁石细胞构成，具有极强的抗压能力，保护种子越冬萌发。',
        },
      },
    },
    {
      id: 'seam',
      color: '#784A24',
      content: {
        toddler: {
          name: '合缝线',
          nickname: '核桃壳的小拉链',
          structure: '绕着核桃正中间有一条鼓起来的小棱线，就像两片贝壳合在一起的小拉链。',
          nutrition: '顺着这条小拉链夹开，就能取出完整漂亮的核桃肉！',
          funFact: '核桃夹一压这里，两半硬壳就会听话地分开啦。',
          narration: '中间这条鼓鼓的小棱线是合缝线，像小拉链一样，从这里夹开核桃最轻松！',
        },
        explorer: {
          name: '天然合缝线',
          nickname: '省力开壳的秘密开关',
          structure: '两半核桃壳生长对接形成的一圈凸起接缝，是整颗核桃受力最容易沿着裂开的方向。',
          nutrition: '把核桃缝隙卡进核桃夹受力点，轻轻一压就能剥出整颗不碎的核桃仁。',
          funFact: '有些品种叫“纸皮核桃”，顺着合缝线甚至用两颗核桃互相一捏就能咔哒捏开！',
          narration: '核桃正中的合缝线是省力开壳的秘密开关，顺着它施力，就能剥出完整的核桃仁。',
        },
        scientist: {
          name: '心皮合缝线（Suture）',
          nickname: '天然力学解理面',
          structure: '由两枚心皮边缘愈合形成的腹背缝合脊，木质纤维在此交汇而非连续贯穿，因此形成定向脆性断裂带。',
          nutrition: '发芽时，吸水膨胀的胚根也是沿着这条天然缝合线顶开坚硬外壳破土而出的。',
          funFact: '工程仿生学中常研究核桃壳壁的褶皱加强筋与定向开裂机制。',
          narration: '合缝线是两枚心皮愈合处，既便于种子发芽时顶开硬壳，也是我们精准省力剥壳的力学薄弱带。',
        },
      },
    },
    {
      id: 'septum',
      color: '#B45309',
      content: {
        toddler: {
          name: '分心木',
          nickname: '中间的棕色小木片',
          structure: '夹在两块核桃肉正中间的一片薄薄脆脆的小木片，像小房间的隔断墙。',
          nutrition: '这片小木片硬硬的会卡喉咙，吃核桃前一定要挑出来哦！',
          funFact: '因为有这面小隔断墙，核桃在树上晃呀晃，里面的核桃肉也不会撞碎。',
          narration: '夹在核桃中间的棕色小薄片叫分心木，吃核桃时要挑出来，不能吞下去哦。',
        },
        explorer: {
          name: '分心木',
          nickname: '核桃腔里的防震隔板',
          structure: '薄如木纸的红棕色隔膜，把核桃壳内部稳稳隔成两个小房间，扶住脆嫩的核桃仁。',
          nutrition: '不能直接嚼食，给小朋友吃核桃时要仔细清理干净残留的分心木碎屑。',
          funFact: '它像蝴蝶停在中间的小身体，两边展开的核桃仁就像一对翅膀！',
          narration: '分心木是核桃里面的薄木隔板，像防震墙一样护着核桃仁，吃之前一定要清理干净。',
        },
        scientist: {
          name: '分心木（木质隔膜）',
          nickname: '子房腔防震支撑隔板',
          structure: '为木质化的不完全子房隔膜，将空腔分隔并卡嵌于子叶沟槽间，大幅提升果实跌落时的内部结构抗震性。',
          nutrition: '质地坚硬不可直接食用，尤其需防止低龄儿童误吞硬碎屑。',
          funFact: '核桃仁之所以在两侧对称生长出酷似大脑半球的沟回，很大程度上正是受壳内壁与分心木隔板共同塑形的结果。',
          narration: '分心木是木质化的子房隔膜，在壳内构成防震支撑，同时也在发育中塑形出左右对称的核桃仁形态。',
        },
      },
    },
    {
      id: 'skin',
      color: '#C2854C',
      content: {
        toddler: {
          name: '核桃薄种皮',
          nickname: '浅棕色的小薄衣',
          structure: '紧紧裹在白色核桃肉外面的一层薄薄浅棕色小衣裳，吃起来有一点点微涩。',
          nutrition: '这层小薄衣很有营养，烤熟后香香脆脆的，可以一起吃掉！',
          funFact: '刚摘下来的新鲜湿核桃，这层小薄衣还能轻松撕下来呢。',
          narration: '包在核桃肉外面浅棕色的薄衣叫种皮，虽然有一点点微涩，但营养很丰富，可以一起吃哦。',
        },
        explorer: {
          name: '褐色薄种皮',
          nickname: '藏着抗氧化宝藏的薄衣',
          structure: '贴在核桃仁表面的一层极薄褐色外衣，带有一丝丝天然单宁的微涩味道。',
          nutrition: '核桃里绝大部分的抗氧化多酚都藏在这层薄皮里，吃熟核桃时不要把它全搓掉哦！',
          funFact: '正是这层薄种皮保护里面的优质油脂不容易接触空气变哈喇。',
          narration: '核桃仁表面这层略带微涩的褐色薄皮，其实藏着绝大部分抗氧化营养，还帮里面的油脂保鲜呢！',
        },
        scientist: {
          name: '种皮（多酚保护膜）',
          nickname: '高多酚抗氧化外膜',
          structure: '紧密包裹子叶的薄膜状种皮，富含鞣花丹宁与酚酸类化合物，赋予其轻微收敛涩感。',
          nutrition: '研究表明核桃近九成多酚类抗氧化物集中于种皮，连皮食用营养价值更高。',
          funFact: '多酚化合物可抑制核桃仁中高比例多不饱和脂肪酸的过氧化酸败，是天然保鲜膜。',
          narration: '核桃薄种皮富含鞣花丹宁等天然多酚，集中了核桃绝大部分抗氧化活性，同时防止内部不饱和脂肪酸氧化变质。',
        },
      },
    },
    {
      id: 'kernel',
      color: '#E5B87B',
      content: {
        toddler: {
          name: '核桃仁',
          nickname: '像小大脑的香脆果仁',
          structure: '皱皱胖胖的、左右一模一样，咬起来又香又脆，还有淡淡的奶香味！',
          nutrition: '核桃仁里藏着好油脂，帮小脑袋转得快、记忆力棒棒的。',
          funFact: '3 岁以下的小宝宝要把核桃仁压成碎碎的核桃粉拌进米糊里吃才安全哦！',
          narration: '这就是香香脆脆的核桃仁，长得像小小的大脑！它能给小脑袋加油，小宝宝记得压碎再吃更安全哦。',
        },
        explorer: {
          name: '核桃仁（种仁）',
          nickname: '给大脑加油的好油脂库',
          structure: '由两片弯弯曲曲折叠在一起的乳白色子叶组成，里面储存着植物发芽用的满满能量。',
          nutrition: '富含植物性 Omega-3 脂肪酸、蛋白质和维生素 E，帮助大脑发育；因为热量高，每天吃 2 到 3 颗最合适。',
          funFact: '把核桃仁放在白纸上用力压一压，纸上会留下透明油印，那就是天然健康植物油！',
          narration: '核桃仁长得像小大脑，富含植物性欧米伽三好油脂和维生素 E，每天吃两三颗就能帮大脑健康发育。',
        },
        scientist: {
          name: '核桃仁（高油折叠子叶）',
          nickname: '植物性 Omega-3 冠军坚果',
          structure: '由两枚高度褶皱折叠的肥厚子叶构成，内部细胞充满油体与蛋白体，是胚芽生长的能量储备库。',
          nutrition: '每 100g 含约 9g α-亚麻酸（植物性 Omega-3，常见坚果最高）、15g 蛋白质、镁、锌及 γ-生育酚；能量密度高（约 654 kcal/100g），学龄儿童每日 15–20g（约 2–3 枚）为宜。',
          funFact: '核桃“以形补脑”虽源于外形巧合，但现代营养学证实其丰富的 α-亚麻酸与多酚确实对神经膜健康有益。',
          narration: '核桃仁由肥厚折叠子叶构成，富含阿尔法亚麻酸、蛋白质与维生素 E。虽然外形似脑只是巧合，但其优质不饱和脂肪酸确实有益神经发育。',
        },
      },
    },
  ],
  nutrition: {
    toddler: {
      headline: '香脆小核桃，小脑袋的好朋友',
      dailyTip: '低龄宝宝切勿整颗吞食坚果！请把原味核桃仁压碎拌进粥、酸奶或蒸糕里，每天 1 到 2 颗就够啦。',
      highlights: [
        { title: '小脑袋加油', value: '好油脂', detail: '给成长中的小脑袋提供温柔营养支持。' },
        { title: '香香有能量', value: '植物蛋白', detail: '和水果、牛奶搭配当加餐，玩耍更有劲儿。' },
        { title: '安全第一条', value: '压碎再吃', detail: '挑净硬壳与分心木，小宝宝压碎吃防呛咳。' },
      ],
    },
    explorer: {
      headline: '坚果里的“脑力小明星”，每天两三颗刚刚好',
      dailyTip: '选原味不加多余盐糖的熟核桃，每天 2 到 3 颗，慢慢嚼碎，不要边跑跳边吃哦。',
      highlights: [
        { title: '专注与记忆支持', value: '植物 Omega-3', detail: '核桃在常见坚果中 Omega-3 含量特别突出。' },
        { title: '天然抗氧化', value: '维生素 E + 多酚', detail: '连着褐色薄种皮一起吃，保护身体细胞。' },
        { title: '均衡不过量', value: '每天 2–3 颗', detail: '坚果热量高，适量吃才是最聪明的习惯。' },
      ],
    },
    scientist: {
      headline: '核桃脂肪酸构成与科学定量摄入',
      dailyTip: '每 100g 含约 65g 油脂（以多不饱和脂肪酸为主）与 9g α-亚麻酸。建议每日原味 2–3 枚（约 15–20g），避开油炸高糖裹衣核桃。',
      highlights: [
        { title: '植物性 Omega-3 领跑者', value: 'ALA ~9 g / 100g', detail: '必需多不饱和脂肪酸，可在体内部分转化为 EPA/DHA 支持神经发育。' },
        { title: '种皮抗氧化矩阵', value: '多酚 + γ-维生素 E', detail: '约九成抗氧化物位于微涩薄种皮，建议连皮食用。' },
        { title: '高密度能量控制', value: '每日 15–20 g', detail: '合理控制份量，既补充镁、锌、优质植物蛋白，又避免多余热量堆积。' },
      ],
    },
  },
  quizzes: {
    toddler: [
      {
        question: '核桃壳硬邦邦的，我们应该怎么打开它？',
        options: ['用小牙齿使劲咬', '请大人用核桃夹夹开', '扔进水盆里'],
        correctIndex: 1,
        explanation: '答对啦！用核桃夹安全又省力，千万不能用小牙齿硬咬哦！',
      },
      {
        question: '3 岁以下小宝宝吃核桃仁，哪种吃法最安全？',
        options: ['整颗直接吞', '压成碎碎的核桃粉拌进辅食里', '一边跑一边吃'],
        correctIndex: 1,
        explanation: '太棒了！坚果压碎再吃、安安静静坐着吃最安全。',
      },
    ],
    explorer: [
      {
        question: '夹在两块核桃仁正中间的棕色小薄片叫什么？',
        options: ['分心木', '核桃叶子', '小石头'],
        correctIndex: 0,
        explanation: '答对了！它叫分心木，是核桃壳里面的防震小隔板，吃前要挑出来。',
      },
      {
        question: '小学生每天吃多少核桃比较科学？',
        options: ['一次吃一大盆', '每天原味 2 到 3 颗', '连硬壳一起吃'],
        correctIndex: 1,
        explanation: '真聪明！核桃营养密度和热量都很高，每天吃两三颗刚刚好。',
      },
    ],
    scientist: [
      {
        question: '核桃仁中哪种必需脂肪酸的含量在常见坚果中名列前茅？',
        options: ['饱和脂肪酸', '植物性 Omega-3（α-亚麻酸）', '反式脂肪酸'],
        correctIndex: 1,
        explanation: '准确！每 100g 核桃仁含约 9g α-亚麻酸，是非常优质的植物性多不饱和脂肪酸来源。',
      },
      {
        question: '核桃仁表面略带微涩的褐色薄种皮，主要价值是什么？',
        options: ['没有营养应该全刮掉', '集中了核桃绝大部分抗氧化多酚并保护油脂防酸败', '全是人工色素'],
        correctIndex: 1,
        explanation: '完全正确！薄种皮富含鞣花丹宁等天然多酚，是核桃重要的营养精华与天然保鲜膜。',
      },
    ],
  },
};

/** 红富士苹果高拟真 5 阶段分龄科普定义 */
export const APPLE_ITEM_DEF: DailyItemDefinition = {
  id: 'apple',
  name: '苹果',
  categoryId: 'fruit',
  category: '水果',
  aliases: ['苹果', '红苹果', '富士', 'apple'],
  valueTabTitle: '食用价值',
  stages: [
    {
      id: 'whole',
      shortName: '实拍外观',
      instruction: {
        toddler: {
          title: '红彤彤的大苹果',
          actionLabel: '咔嚓横切苹果',
          hint: '转一转看真实的红苹果表皮和小木把，点一下横着切开找小星星！',
          tvHint: '方向键转一转，按确认键横切苹果。',
          narration: '苹果！这是红彤彤的大苹果，点一下把它横着切开，里面藏着一颗小星星哦！',
        },
        explorer: {
          title: '观察真实扫描红富士外观',
          actionLabel: '横切苹果看五角星',
          hint: '拉近看看 100% 棚拍扫描的红黄条纹与小果点，点击横切苹果看湿润果肉与五角星！',
          tvHint: '方向键观察，确认键横切苹果。',
          narration: '这颗红苹果是真实照片扫描的，现在直接从中间横切开，看看里面湿润的果肉和五角星果心吧！',
        },
        scientist: {
          title: '外果皮、皮孔与天然果蜡',
          actionLabel: '水平横切剖面解剖',
          hint: '保留真实照片扫描外壳执行水平横切，直接观察湿润花托果肉、10 维管束环与五心皮果心。',
          tvHint: '方向键观察果洼与果柄，确认键横切。',
          narration: '在保留真实摄影扫描外壳的状态下沿赤道面横切，直观观察花托果肉与五心皮星形果心。',
        },
      },
    },
    {
      id: 'sliced',
      shortName: '横切找星星',
      instruction: {
        toddler: {
          title: '哇！真的有五角星！',
          actionLabel: '看看棕色小苹果籽',
          hint: '白白水灵灵的苹果肉正中间藏着一颗五角星！点一下看看里面的小籽。',
          tvHint: '确认键聚焦苹果籽。',
          narration: '哇塞！正中间真的有一颗五角星呀！水灵灵的果肉可以大口吃，但小籽要吐出来哦！',
        },
        explorer: {
          title: '湿润果肉与五角星果心',
          actionLabel: '聚焦五角星与苹果籽',
          hint: '看切面边缘一圈红果皮包着细腻多汁果肉，中间是工整的五角星和 5 颗立体深棕苹果籽！',
          tvHint: '确认键拉近看苹果籽。',
          narration: '你看！真实红苹果切开后，水润果肉正中间藏着五角星果室和五颗发亮的棕色苹果籽！',
        },
        scientist: {
          title: '花托果肉、维管束环与五心皮果心',
          actionLabel: '聚焦革质果室与种子',
          hint: '观察外围十束维管束点、五心皮革质果心与内嵌的深棕种子。',
          tvHint: '确认键聚焦种子。',
          narration: '横切面清晰呈现外果皮镶边、花托薄壁果肉、十束维管束环以及由五枚心皮组成的星形果室。',
        },
      },
    },
    {
      id: 'core',
      shortName: '探秘五角星',
      instruction: {
        toddler: {
          title: '认识完大苹果啦！',
          actionLabel: '合上/再切开苹果',
          hint: '点选果皮、果肉或五角星果心听讲解，也可以切换英语和潮汕话！',
          tvHint: '左右键切换部位，确认键开合苹果。',
          narration: '大苹果的秘密全被你发现啦！洗干净的大苹果香甜脆爽，帮你小肚子消化好！',
        },
        explorer: {
          title: '从红果皮到五角星全解析',
          actionLabel: '开合苹果剖面',
          hint: '点不同部位听多语言讲解，再去「食用价值」了解果胶与防氧化变色！',
          tvHint: '左右键切换部位，X 键透视。',
          narration: '苹果不仅藏着五角星，还富含果胶和膳食纤维！切开后滴点柠檬汁就能防止变黄哦。',
        },
        scientist: {
          title: '苹果完整植物学与营养解析',
          actionLabel: '开合横切剖面',
          hint: '可自由开合真实扫描剖面、切换透视或学习双语科学词汇。',
          tvHint: '左右键切换部位，X 键透视。',
          narration: '现已完整呈现真实扫描苹果的横切解剖结构与营养价值，欢迎结合问答巩固知识。',
        },
      },
    },
  ],
  parts: [
    {
      id: 'skin',
      color: '#DC2626',
      content: {
        toddler: { name: '红苹果皮', nickname: '红扑扑的亮衣裳', structure: '红黄相间滑溜溜，上面有好多浅黄色小雀斑。', nutrition: '清水搓洗干净果皮也很有营养；小宝宝削皮吃更好嚼。', funFact: '晒太阳越多的一面，果皮就会越红彤彤！', narration: '红扑扑的苹果皮是晒太阳晒出来的漂亮颜色，洗干净连皮吃很有营养哦。' },
        explorer: { name: '苹果皮与果点', nickname: '锁住水分的彩色雨衣', structure: '带红黄条纹，表面有植物自泌的天然果蜡和数百个透气小果点。', nutrition: '苹果近一半膳食纤维和丰富花青素都在果皮里，流水搓洗干净带皮吃最棒。', funFact: '果皮上的浅色小点叫“果点”，就像皮肤毛孔一样帮苹果呼吸！', narration: '苹果皮上的小黄点是透气果点，微亮表面是天然果蜡，洗净连皮吃纤维更丰富。' },
        scientist: { name: '外果皮与天然果蜡', nickname: '花青素与角质保水层', structure: '表皮细胞积累花青素形成红黄条纹，外覆熊果酸等天然果蜡，皮孔负责气体交换。', nutrition: '集中了大量槲皮素抗氧化物与不可溶性膳食纤维，流水搓洗即可带皮食用。', funFact: '昼夜温差大的产区更利于表皮合成花青素与积累糖分。', narration: '苹果外果皮富含花青素、槲皮素与天然果蜡，洗净带皮食用可大幅提升纤维和多酚摄入。' },
      },
    },
    {
      id: 'flesh',
      color: '#FEFCE8',
      content: {
        toddler: { name: '脆甜果肉', nickname: '咔嚓响的水灵灵果肉', structure: '乳白微黄，咬起来又脆又多汁，甜甜香香的！', nutrition: '果肉里富含水分和果胶，帮小肚子顺顺畅畅。', funFact: '苹果放进水盆里会浮起来，因为果肉里藏着好多小空气！', narration: '白白脆脆的苹果肉又甜又多汁，里面藏着丰富果胶和微小空气，所以能浮在水面上！' },
        explorer: { name: '多汁果肉', nickname: '富含果胶的脆甜海绵', structure: '由充满汁液的薄壁细胞组成，细胞间藏着约四分之一微小空气隙，咬起来特别清脆。', nutrition: '富含可溶性膳食纤维“果胶”与钾，切开后尽快吃或滴几滴柠檬汁能防止变黄。', funFact: '苹果切开变黄不是坏掉了，是果肉里的酶和空气里的氧气握手变色了！', narration: '苹果果肉含大量汁液和果胶，还藏着四分之一微小空气隙，切开后滴点柠檬汁就能防氧化变黄。' },
        scientist: { name: '花托果肉（薄壁组织）', nickname: '高果胶充气脆感组织', structure: '由花托膨大发育而成（假果），细胞间隙占总体积 20%–25%，外围可见十束维管束环。', nutrition: '每 100g 约 85g 水与 2.4g 膳食纤维（果胶为优质益生元）；切面褐变由多酚氧化酶催化引发。', funFact: '柠檬汁中的抗坏血酸可有效抑制多酚氧化酶活性，保持切面雪白。', narration: '苹果脆甜果肉来自膨大花托，细胞间隙空气赋予其脆爽口感与浮力，果胶则是极佳的肠道益生元。' },
      },
    },
    {
      id: 'core',
      color: '#5C3317',
      content: {
        toddler: { name: '五角星果心与籽', nickname: '藏着小籽的五角星', structure: '横切面正中间藏着一颗漂亮的五角星，五个小房间里住着亮晶晶的深棕色苹果籽！', nutrition: '甜果肉大口吃，硬硬的果心和棕色苹果籽要吐出来不能咬碎吃哦！', funFact: '每颗苹果肚子里都对称住着一颗五角星！', narration: '横切苹果就能看见正中间的五角星果心，里面住着棕色苹果籽，记住不能咬碎吃哦！' },
        explorer: { name: '五角星果心与苹果籽', nickname: '五室小堡垒与种子', structure: '由五枚革质心皮围成对称五角星果室，每室住着 1–2 颗光亮深棕水滴形苹果籽。', nutrition: '苹果籽含微量苦杏仁苷，虽然误吞一两颗整籽无碍，但千万不要故意嚼碎吃哦！', funFact: '这颗五角星果核才是植物学上由花朵子房发育的“真果”部分！', narration: '五角星果心由五间革质小室构成，里面的苹果籽含微量苦杏仁苷，吃苹果时剔除果核最安全。' },
        scientist: { name: '五心皮革质果心与种子', nickname: '真子房内果皮与防啃食种子', structure: '由五枚心皮愈合形成的革质内果皮围成五室，着生卵形棕褐色种子。', nutrition: '种子含天然防御物质苦杏仁苷，嚼碎水解可产生微量氢氰酸，切果去核即可彻底避免。', funFact: '商业红富士因异花授粉高度杂合，多靠无性嫁接而非播种苹果籽繁殖。', narration: '五角星果心是植物学真正的内果皮子房室，苹果籽含微量苦杏仁苷防动物啃食，日常去核食用即可。' },
      },
    },
  ],
  nutrition: {
    toddler: {
      headline: '一天一小半个脆苹果，咕噜噜消化好',
      dailyTip: '洗净切小月牙片去掉中间硬核和籽，慢慢咬锻炼小牙齿咀嚼力！',
      highlights: [
        { title: '小肚子顺畅', value: '天然果胶', detail: '温柔照顾小肠胃，每天便便更轻松。' },
        { title: '安全吃苹果', value: '去掉籽和核', detail: '切小片慢慢吃，不吃中间硬硬的苹果籽。' },
      ],
    },
    explorer: {
      headline: '清爽脆甜的全能水果，肠道的小帮手',
      dailyTip: '5-7 岁每天半个到 1 个苹果刚刚好，洗净连皮吃营养更多，切开后趁新鲜吃。',
      highlights: [
        { title: '肠道益生元', value: '果胶纤维', detail: '滋养肠道有益菌，帮助消化吸收。' },
        { title: '抗氧化小盾牌', value: '果皮多酚', detail: '红艳果皮藏着花青素和槲皮素。' },
      ],
    },
    scientist: {
      headline: '苹果膳食纤维与植物多酚营养解析',
      dailyTip: '每 100g 约 52 kcal、含 2.4g 膳食纤维及丰富果胶与多酚，洗净带皮整果食用更佳。',
      highlights: [
        { title: '双向调节肠道', value: '可溶性果胶', detail: '在肠道发酵产生短链脂肪酸，平稳血糖波动。' },
        { title: '低升糖均衡加餐', value: 'GI ≈ 36', detail: '低升糖指数、高饱腹感，是极佳的儿童课间水果。' },
      ],
    },
  },
  quizzes: {
    toddler: [
      { question: '把大苹果横着切开，正中间藏着什么可爱形状呀？', options: ['一颗五角星', '一辆小汽车', '一把雨伞'], correctIndex: 0, explanation: '答对啦！苹果肚子里藏着一颗漂亮的五角星呢！' },
    ],
    explorer: [
      { question: '为什么把完整的苹果放进水盆里，它会浮在水面上？', options: ['苹果里面是空心的', '果肉细胞缝隙里藏着约四分之一的空气', '苹果壳是塑料做的'], correctIndex: 1, explanation: '答对了！果肉里藏着大量微小空气隙，所以既清脆又能浮在水面上。' },
    ],
    scientist: [
      { question: '切开的苹果暴露在空气中逐渐变褐，背后的科学原理是什么？', options: ['水分全部蒸发干了', '果肉中的多酚氧化酶遇氧催化多酚发生酶促褐变', '苹果瞬间发霉腐烂了'], correctIndex: 1, explanation: '准确！细胞破损后多酚氧化酶与氧气接触引发酶促褐变，并非变质。' },
    ],
  },
};

/** 牙齿（磨牙解剖与护牙）高拟真 5 阶段分龄科普定义 */
export const TOOTH_ITEM_DEF: DailyItemDefinition = {
  id: 'tooth',
  name: '牙齿',
  categoryId: 'life',
  category: '生活与身体',
  aliases: ['牙齿', '牙', '乳牙', '恒牙', '大牙', '刷牙', 'tooth'],
  valueTabTitle: '护牙指南',
  stages: [
    {
      id: 'whole',
      shortName: '观察牙齿',
      instruction: {
        toddler: {
          title: '白白的大磨牙来啦',
          actionLabel: '刷掉一小块脏脏',
          hint: '哎呀！吃完甜食大牙窝窝里粘了黄黄的小菌斑，快点它们刷干净吧！',
          tvHint: '方向键转一转，按确认键刷掉牙齿上的小菌斑。',
          narration: '快看这颗大大的磨牙！哎呀，头顶的小窝窝里粘了黄黄的小脏斑，快来点一下帮牙齿刷干净吧！',
        },
        explorer: {
          title: '发现磨牙窝沟里的牙菌斑',
          actionLabel: '刷除一块牙菌斑',
          hint: '看看大牙顶上凹凸不平的咬合窝沟，食物残渣最爱躲在这里！点击把牙菌斑全部刷掉。',
          tvHint: '连按确认键把窝沟里的牙菌斑全部刷净。',
          narration: '大磨牙顶部有凹凸不平的咬合窝沟，最容易藏匿牙菌斑。快来一块一块把它们彻底刷干净吧！',
        },
        scientist: {
          title: '磨牙咬合面窝沟与牙菌斑生物膜',
          actionLabel: '清除菌斑生物膜',
          hint: '观察磨牙四尖咬合窝沟中附着的黄色牙菌斑，点击逐一刷除模拟正确洁牙过程。',
          tvHint: '按确认键逐块清除咬合面牙菌斑。',
          narration: '磨牙咬合面的点隙窝沟容易滞留糖分并滋生变形链球菌生物膜（牙菌斑）。点击逐一清除菌斑。',
        },
      },
    },
    {
      id: 'brushing',
      shortName: '刷除菌斑',
      instruction: {
        toddler: {
          title: '刷呀刷呀真干净！',
          actionLabel: '继续刷掉小菌斑',
          hint: '还有一点点小黄斑，继续点把牙齿刷得亮晶晶吧！',
          tvHint: '继续按确认键刷净剩余菌斑。',
          narration: '刷刷刷，大牙越来越白亮啦！把剩下的小菌斑也全部赶跑吧！',
        },
        explorer: {
          title: '把窝沟里剩下的菌斑全刷净',
          actionLabel: '刷下一块菌斑',
          hint: '继续点击剩余黄色菌斑，刷净后就能切开牙齿看看里面的秘密结构啦！',
          tvHint: '按确认键清除剩余菌斑。',
          narration: '刷得真仔细！把藏在窝沟里的最后几块菌斑刷干净，我们就能看看牙齿里面长什么样啦。',
        },
        scientist: {
          title: '彻底清除窝沟菌斑恢复釉质光泽',
          actionLabel: '继续洁牙',
          hint: '细菌分解糖分会产生酸性物质腐蚀牙釉质。清除剩余菌斑即可进入牙齿纵切解剖。',
          tvHint: '按确认键完成洁牙步骤。',
          narration: '如果不及时刷除菌斑，细菌产酸会导致牙釉质脱矿形成龋洞。清除全部菌斑后即可观察内部解剖。',
        },
      },
    },
    {
      id: 'clean',
      shortName: '亮白牙冠',
      instruction: {
        toddler: {
          title: '哇！大牙变得白白亮亮啦',
          actionLabel: '切开看牙齿里面',
          hint: '刷干净的牙齿像珍珠一样发亮！点一下打开剖面，看看牙齿肚子里藏着什么。',
          tvHint: '按确认键打开牙齿纵切剖面。',
          narration: '哇，大牙刷得像白珍珠一样亮晶晶！你想不想知道牙齿里面藏着什么？点一下打开看看吧！',
        },
        explorer: {
          title: '牙齿恢复珍珠光泽，准备剖面探秘',
          actionLabel: '打开牙齿纵切剖面',
          hint: '坚硬的牙冠下面其实有三层神奇构造！点击滑开前侧剖面，直达牙髓神经。',
          tvHint: '按确认键滑开牙齿纵切面。',
          narration: '太棒了，牙齿恢复了健康的珍珠光泽！现在点击打开纵切剖面，看看牙釉质下面还有哪几层结构。',
        },
        scientist: {
          title: '洁净牙冠与牙龈袖口，进入纵切解剖',
          actionLabel: '展开纵切剖面',
          hint: '牙冠表面已恢复光滑高光泽。点击切开牙齿前侧，观察牙釉质、牙本质、牙髓与双牙根结构。',
          tvHint: '按确认键展开牙齿纵切剖面。',
          narration: '牙齿表面已洁净如新。现在切开牙齿纵剖面，由外向内系统观察牙釉质、牙本质、牙髓腔及双牙根结构。',
        },
      },
    },
    {
      id: 'section',
      shortName: '认识三层',
      instruction: {
        toddler: {
          title: '牙齿里面有三层哦！',
          actionLabel: '看看红红的小神经',
          hint: '最外面是白白的硬盔甲，中间淡黄色，最中间粉红的通道是怕疼的小神经！',
          tvHint: '按确认键聚焦中间的牙髓神经。',
          narration: '看呀！牙齿外面穿着白盔甲，中间是淡黄色的垫子，最里面粉红的地方藏着怕疼的小神经呢！',
        },
        explorer: {
          title: '白牙釉质、黄牙本质与红牙髓',
          actionLabel: '聚焦牙髓神经腔',
          hint: '看看为什么蛀牙不早补会牙疼：一旦蛀穿外两层碰到中间红红的牙髓，就会痛得受不了！',
          tvHint: '按确认键聚焦牙髓腔。',
          narration: '牙齿由外向内分成三层：坚硬的牙釉质、温暖的牙本质，和最中心红红的牙髓神经。保护好外层才不会牙疼！',
        },
        scientist: {
          title: '牙釉质、牙本质与牙髓腔分层',
          actionLabel: '微距聚焦牙髓与牙根',
          hint: '观察外层乳白牙釉质、中层淡黄牙本质及核心牙髓血管神经，点击聚焦牙髓根管通道。',
          tvHint: '按确认键微距聚焦牙髓与牙根。',
          narration: '牙齿硬组织由人体最坚硬的牙釉质与次外层的牙本质构成，共同守护中心富含血管与感觉神经末梢的牙髓腔。',
        },
      },
    },
    {
      id: 'pulp',
      shortName: '探秘牙髓',
      instruction: {
        toddler: {
          title: '保护好我们的小白牙！',
          actionLabel: '合上/再打开剖面',
          hint: '点选牙齿的不同部位听讲解，记得每天早晚认真刷牙哦！',
          tvHint: '左右键切换部位，确认键开合牙齿剖面。',
          narration: '现在知道为什么要认真刷牙了吧！早晚刷牙、少吃黏牙糖果，就能保护最里面的小神经不生病啦！',
        },
        explorer: {
          title: '牙齿完整解剖与科学护牙',
          actionLabel: '开合牙齿剖面',
          hint: '点击牙釉质、牙本质、牙髓、牙龈或牙根听讲解，再去「护牙指南」学巴氏刷牙法！',
          tvHint: '左右键切换部位，X 键开关透视。',
          narration: '牙齿的五大部分都认识啦！记住早晚用含氟牙膏刷够两分钟，每半年看一次牙医叔叔阿姨哦。',
        },
        scientist: {
          title: '牙齿显微分层与防龋科学全览',
          actionLabel: '开合纵切剖面',
          hint: '可点击 5 大解剖部位或开启半透明透视，观察双牙根在牙龈骨槽中的稳固锚定结构。',
          tvHint: '左右键切换部位，X 键开关透视。',
          narration: '已完整展开牙齿从牙釉质到牙髓根管的解剖构造。科学防龋的核心是控制游离糖频次、有效刷牙与含氟再矿化。',
        },
      },
    },
  ],
  parts: [
    {
      id: 'enamel',
      color: '#F8FAFC',
      content: {
        toddler: {
          name: '牙釉质',
          nickname: '白白硬硬的超级铠甲',
          structure: '包在牙齿最外面的亮白铠甲，比小骨头还要结实，帮我们嚼碎脆苹果和米饭！',
          nutrition: '虽然它很硬，但最怕甜食变成酸水欺负它，每天刷牙就能给它穿上保护盾。',
          funFact: '牙釉质是我们全身上下最最坚硬的地方哦！',
          narration: '最外面这层白白亮亮的叫牙釉质，是全身最坚硬的超级铠甲，每天刷牙才能让它闪闪发亮。',
        },
        explorer: {
          name: '牙釉质',
          nickname: '全身最坚硬的珍珠盾牌',
          structure: '呈乳白微半透明状，覆盖在整个牙冠表面，保护里面的牙齿每天咀嚼成百上千次。',
          nutrition: '牙釉质不能自己长回来！少喝碳酸饮料、用含氟儿童牙膏刷牙能让它更抗酸。',
          funFact: '牙釉质的硬度甚至和天然水晶差不多，千万不要拿牙齿去咬硬核桃壳或开瓶盖哦！',
          narration: '牙釉质是全身最坚硬的组织，但一旦被酸腐蚀坏了就不能自己重新长出来，所以一定要好好刷牙保护它。',
        },
        scientist: {
          name: '牙釉质（Enamel）',
          nickname: '高矿化羟基磷灰石铠甲',
          structure: '约 96% 为无机羟基磷灰石晶体，莫氏硬度约 5，是人体矿化程度最高、最坚硬的组织，不含活细胞与神经。',
          nutrition: '因不含成釉细胞，受损缺损后不可再生；适量氟离子可将羟基磷灰石转化为更耐酸的氟磷灰石，增强抗龋能力。',
          funFact: '健康牙釉质呈半透明，牙齿呈现淡淡象牙黄其实是透出了内层牙本质的自然颜色，并非没刷干净。',
          narration: '牙釉质含高达百分之九十六的羟基磷灰石晶体，是人体最坚硬的组织。但成熟后不含活细胞无法再生，防酸与含氟再矿化至关重要。',
        },
      },
    },
    {
      id: 'dentin',
      color: '#FDE68A',
      content: {
        toddler: {
          name: '牙本质',
          nickname: '淡黄色的软硬垫子',
          structure: '藏在白盔甲里面的一层淡黄色主体，像大垫子一样把牙齿撑得结结实实。',
          nutrition: '如果小蛀虫咬破了白盔甲碰到它，吃冰激凌就会酸酸的！',
          funFact: '我们的牙齿其实带一点点暖暖的象牙白，就是因为里面这层淡黄色透出来啦。',
          narration: '白盔甲下面淡黄色的这层叫牙本质，如果蛀虫咬到这里，吃冰冰的东西牙齿就会觉得酸酸的！',
        },
        explorer: {
          name: '牙本质',
          nickname: '传递冷热感觉的第二防线',
          structure: '占牙齿最大体积，呈温暖的淡黄色，里面藏着无数条极细的小管子通向中间神经。',
          nutrition: '蛀牙发展到牙本质时，喝冷水或吃甜食会觉得酸痛，这时候一定要赶紧找牙医补好！',
          funFact: '牙本质比牙釉质稍微柔和有弹性，像减震垫一样防止牙齿咬硬东西时崩裂。',
          narration: '牙本质位于牙釉质内侧，里面有无数极细的通道连通神经，蛀牙到达这里时喝冷水就会发酸，要及时补牙。',
        },
        scientist: {
          name: '牙本质（Dentin）',
          nickname: '含微观小管的弹性主体层',
          structure: '约 70% 为无机矿物质、20% 为胶原有机质，内部遍布放射状牙本质小管（每平方毫米数万条），内含组织液与成牙本质细胞突起。',
          nutrition: '相比牙釉质更具弹性，可吸收咀嚼冲击力；龋病侵入牙本质后进展加快，冷热酸甜刺激经小管流体动力学传导引发敏感酸痛。',
          funFact: '牙本质具有一定的修复能力，受到缓慢刺激时可形成“修复性牙本质”保护牙髓。',
          narration: '牙本质构成牙齿主体，兼具支撑与抗冲击弹性。其内部遍布微米级牙本质小管，能够将冷热甜酸刺激迅速传导至牙髓。',
        },
      },
    },
    {
      id: 'pulp',
      color: '#EF4444',
      content: {
        toddler: {
          name: '牙髓神经',
          nickname: '粉红怕疼的小心脏',
          structure: '藏在牙齿最最中心的粉红小房间里，有细细的红血管和敏感的小神经。',
          nutrition: '它是牙齿的小心脏，给牙齿送营养；要是蛀牙伤到它，就会痛得睡不着觉哦！',
          funFact: '牙齿之所以能知道汤太烫了、冰棍太凉了，都是它发出的提醒信号！',
          narration: '藏在牙齿最中间红红的叫牙髓，就像牙齿的小心脏，藏着血管和神经，一定要保护好它不让蛀虫靠近！',
        },
        explorer: {
          name: '牙髓（神经与血管）',
          nickname: '牙齿的生命中心',
          structure: '位于牙齿中央的牙髓腔和根管内，充满了柔软的神经末梢和毛细血管。',
          nutrition: '牙髓负责给牙齿供应养分并传递冷热痛觉警报；一旦细菌钻进牙髓引发牙髓炎，就需要复杂的根管治疗。',
          funFact: '刷牙时保护好最外面的牙釉质，就是给娇嫩的牙髓加上了最安全的防护门！',
          narration: '牙髓藏在牙齿最深处，充满神经和血管，负责给牙齿送营养并感受痛觉，千万别让蛀牙发展到这里。',
        },
        scientist: {
          name: '牙髓腔与根管（Pulp）',
          nickname: '神经血管营养与感觉核心',
          structure: '位于牙冠髓室并沿牙根根管延伸至根尖孔，由疏松结缔组织、微血管网、成牙本质细胞与丰富感觉神经纤维组成。',
          nutrition: '提供代谢营养、形成牙本质并承担痛觉防御报警；深龋穿髓引起急性牙髓炎时，因髓腔为封闭硬壁结构，压力升高会导致剧烈跳痛。',
          funFact: '保护年轻恒牙活髓对牙根继续发育完成至关重要，早发现浅龋远比穿髓后治疗轻松得多。',
          narration: '牙髓腔与根管容纳着牙齿的血管网与感觉神经，承担营养供给与痛觉报警。深龋穿髓引发密闭腔内高压正是剧烈牙痛的根源。',
        },
      },
    },
    {
      id: 'gum',
      color: '#F472B6',
      content: {
        toddler: {
          name: '粉红牙龈',
          nickname: '抱住牙齿的软软小围巾',
          structure: '粉嫩柔软，像温暖的小围巾一样紧紧围住牙齿脖子。',
          nutrition: '刷牙时动作要轻柔画小圈，不要把粉红牙龈刷出血哦！',
          funFact: '健康的牙龈是淡淡粉红色的，不红肿也不流血。',
          narration: '粉嫩嫩的牙龈像柔软的小围巾一样抱着牙齿，刷牙时轻柔打圈，就能让牙龈粉红健康。',
        },
        explorer: {
          name: '牙龈',
          nickname: '守护牙根的粉红领口',
          structure: '紧贴牙颈部和牙槽骨表面的粉红色黏膜组织，像密封袖口一样挡住食物残渣钻进牙根。',
          nutrition: '牙龈边缘最容易堆积菌斑引起红肿出血，刷牙时牙刷斜着 45 度轻轻拂刷龈沟最有效！',
          funFact: '乳牙松动换恒牙的时候，新牙会从牙龈下面慢慢顶出来。',
          narration: '粉红牙龈像领口一样紧紧护住牙根。刷牙时斜着四十五度轻轻清扫牙龈边缘，牙龈就不会红肿出血啦。',
        },
        scientist: {
          name: '牙龈（Gingiva）',
          nickname: '牙周密封防御屏障',
          structure: '覆盖牙槽突并紧包牙颈部的角化口腔黏膜，与牙面之间形成约 1–2mm 浅龈沟，是阻止细菌侵入深层牙周骨组织的防线。',
          nutrition: '龈缘菌斑钙化形成牙石会诱发牙龈炎（刷牙出血）；采用改良巴氏刷牙法配合牙线清洁邻面是维护牙周健康的关键。',
          funFact: '儿童 6 岁左右开始替牙期，第一恒磨牙（六龄齿）会在乳磨牙最后方直接萌出，不替换任何乳牙，家长常易忽视保护。',
          narration: '牙龈紧包牙颈部构成牙周密封防线，预防牙龈炎的关键是在日常刷牙中兼顾龈沟清洁并配合牙线清理牙缝。',
        },
      },
    },
    {
      id: 'root',
      color: '#E7E5E4',
      content: {
        toddler: {
          name: '双牙根',
          nickname: '扎进土里的小树根',
          structure: '藏在牙龈下面看不见，大磨牙长着两条粗粗的小树根，牢牢抓住骨头不摇晃！',
          nutrition: '喝牛奶、晒太阳补充钙和维生素 D，小牙根和小骨头都会长得很结实。',
          funFact: '门牙只有 1 条牙根，后面用力嚼饭的大磨牙有 2 到 3 条牙根呢！',
          narration: '藏在牙龈下面的两条分支叫牙根，像大树的根一样稳稳抓住骨头，嚼饭才有力气！',
        },
        explorer: {
          name: '牙根（双根结构）',
          nickname: '稳固大磨牙的地下树根',
          structure: '深埋在牙龈和牙槽骨中，磨牙拥有 2 到 3 条分叉牙根，用来承受咬碎坚硬食物的大力气。',
          nutrition: '小朋友 6 岁到 12 岁会经历换牙期：乳牙牙根会慢慢被吸收变短，然后优雅脱落让恒牙长出来！',
          funFact: '大磨牙的牙根长度往往是露在外面牙冠长度的近两倍呢！',
          narration: '大磨牙在牙龈下藏着分叉的双牙根，像大树根一样牢牢固定在骨头里，这样用力嚼食物也不会晃动。',
        },
        scientist: {
          name: '分叉牙根与牙骨质',
          nickname: '承重咀嚼的骨槽锚定系统',
          structure: '下颌磨牙常具近远中双根，外覆薄层牙骨质，借富含胶原纤维的牙周膜悬吊固定于牙槽骨窝内，内部根管直通根尖孔供应牙髓血运。',
          nutrition: '换牙期恒牙胚压迫乳牙根引发破骨吸收，乳牙自然脱落；6 岁萌出的“六龄齿”为终身恒磨牙，建议及时行窝沟封闭防龋。',
          funFact: '牙周膜并非僵硬焊死，而是像微型吊床一样赋予牙齿微米级缓冲弹性并精确感知咬合力大小。',
          narration: '磨牙通过分叉牙根与牙周膜稳固锚定在牙槽骨中，既能分散强大咀嚼力，又经由根尖孔为牙髓输送血管和神经。',
        },
      },
    },
  ],
  nutrition: {
    toddler: {
      headline: '早晚刷牙两分钟，小白牙最开心',
      dailyTip: '每天早上起床和晚上睡前，请爸爸妈妈帮忙刷干净每颗小牙，刷完牙睡前不再吃奶和糖果！',
      highlights: [
        { title: '早晚认真刷', value: '每次 2 分钟', detail: '米粒大小含氟儿童牙膏，里里外外轻轻画圆刷。' },
        { title: '少吃黏牙糖', value: '饭后漱口', detail: '吃完饼干果汁喝口白开水漱漱口，赶跑小酸水。' },
        { title: '牙齿长结实', value: '多嚼蔬果', detail: '啃苹果、吃胡萝卜和奶制品，帮小牙长得整齐结实。' },
      ],
    },
    explorer: {
      headline: '科学护牙三件套，远离蛀牙小黑洞',
      dailyTip: '5-7 岁正准备或已经长出“六龄齿”恒牙！坚持早晚刷牙 + 饭后漱口 + 定期涂氟或窝沟封闭。',
      highlights: [
        { title: '圆弧 / 巴氏刷牙', value: '早晚各 2 分钟', detail: '重点清扫大牙窝沟和牙龈边缘，别忘刷舌头和内侧面。' },
        { title: '保护六龄齿', value: '窝沟封闭', detail: '6 岁萌出的第一颗恒磨牙伴随终身，及时检查做好防护。' },
        { title: '牙缝也要干净', value: '儿童牙线棒', detail: '牙刷刷不到两颗牙贴紧的缝隙，睡前可用牙线轻轻清理。' },
      ],
    },
    scientist: {
      headline: '循证防龋四大支柱：菌斑控制与再矿化',
      dailyTip: '龋齿本质是菌斑产酸脱矿速度超过唾液再矿化速度。坚持改良巴氏刷牙法、使用牙线、减少频繁含糖零食、每 6 个月口腔检查。',
      highlights: [
        { title: '机械清除生物膜', value: '45° 巴氏刷牙 + 牙线', detail: '重点清除龈沟与邻面菌斑，早晚每次不少于 2 分钟。' },
        { title: '含氟抗酸再矿化', value: '含氟牙膏', detail: '氟离子促进早期脱矿釉质再矿化，形成更耐酸的氟磷灰石表层。' },
        { title: '控制产酸频次', value: '减少零碎吃糖', detail: '比糖总量更伤牙的是“频繁少次”含糖饮品，建议集中进餐后清水漱口。' },
      ],
    },
  },
  quizzes: {
    toddler: [
      {
        question: '晚上刷完牙准备睡觉了，还能再吃一颗黏黏的软糖吗？',
        options: ['不能哦，睡前只喝白开水', '可以偷偷吃五颗', '涂在枕头上'],
        correctIndex: 0,
        explanation: '答对啦！晚上睡着时口水少，刷完牙不再吃糖，小白牙才能安安心心睡大觉！',
      },
      {
        question: '我们全身上下最坚硬的地方是哪里呀？',
        options: ['软软的耳朵', '牙齿外面的牙釉质', '小肚皮'],
        correctIndex: 1,
        explanation: '太棒了！牙釉质是全身最坚硬的超级铠甲！',
      },
    ],
    explorer: [
      {
        question: '为什么蛀牙刚开始不疼，越蛀越深就会痛得受不了？',
        options: ['牙齿变重了', '蛀穿了外两层碰到了最里面敏感的牙髓神经', '牙膏太辣了'],
        correctIndex: 1,
        explanation: '答对了！外层牙釉质没有神经，一旦细菌钻到中心的牙髓就会引发剧烈牙痛，所以要早检查早补牙。',
      },
      {
        question: '大磨牙头顶凹凸不平的小窝沟最容易蛀牙，应该怎么保护？',
        options: ['认真刷净窝沟，并在牙医建议下做窝沟封闭', '永远不用大磨牙嚼饭', '用牙签使劲戳'],
        correctIndex: 0,
        explanation: '真聪明！认真刷净窝沟并给恒磨牙做窝沟封闭是最有效的护牙办法！',
      },
    ],
    scientist: [
      {
        question: '儿童 6 岁左右在乳磨牙最后方萌出的“六龄齿”，属于乳牙还是恒牙？',
        options: ['还会替换的乳牙', '不替换任何乳牙、将伴随终身的恒磨牙', '多余的智齿'],
        correctIndex: 1,
        explanation: '完全正确！六龄齿是极重要的第一恒磨牙，终身不再替换，一旦萌出就应重点防护。',
      },
      {
        question: '健康牙齿呈现淡淡的象牙色而非惨白，主要原因是什么？',
        options: ['一定是因为没刷干净', '半透明的牙釉质自然透出了内层淡黄色牙本质的颜色', '刷牙太用力了'],
        correctIndex: 1,
        explanation: '准确！高矿化的健康牙釉质呈半透明光泽，透出下方淡黄牙本质，呈现自然温润的象牙白。',
      },
    ],
  },
};

/** 全部已内置的 10 大日常实物（5 大多层精细剥壳模型 + 5 大 Poly Haven CC0 棚拍照片扫描实拍模型） */
export const ALL_DAILY_ITEMS: DailyItemDefinition[] = [
  EGG_ITEM_DEF,
  APPLE_ITEM_DEF,
  ...REAL_SCAN_ITEMS,
  ORANGE_ITEM_DEF,
  WALNUT_ITEM_DEF,
  TOOTH_ITEM_DEF,
];

export const ITEM_MAP: Record<ItemId, DailyItemDefinition> = Object.fromEntries(
  ALL_DAILY_ITEMS.map((item) => [item.id, item])
) as Record<ItemId, DailyItemDefinition>;

export function findDailyItem(rawQuery: string): { item: DailyItemDefinition | null; query: string } {
  const query = rawQuery.trim();
  if (!query) return { item: EGG_ITEM_DEF, query: '鸡蛋' };
  const lower = query.toLowerCase();
  const matched =
    ALL_DAILY_ITEMS.find(
      (it) =>
        it.name.toLowerCase() === lower ||
        it.aliases.some((a) => lower.includes(a.toLowerCase()) || a.toLowerCase().includes(lower))
    ) ?? null;
  return { item: matched, query };
}
