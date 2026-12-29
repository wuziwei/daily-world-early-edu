export type AgeGroup = 'toddler' | 'explorer' | 'scientist';

export type EggStage = 'whole' | 'cracked' | 'peeling' | 'membrane' | 'yolk';

export type EggPartId =
  | 'shell'
  | 'airCell'
  | 'membrane'
  | 'albumen'
  | 'chalaza'
  | 'yolk'
  | 'germinalDisc';

export interface AgeProfile {
  id: AgeGroup;
  label: string;
  range: string;
  stageName: string;
  tapsToCrack: number;
  speechRate: number;
  speechPitch: number;
  subtitle: string;
}

export interface StageInstruction {
  title: string;
  actionLabel: string;
  hint: string;
  tvHint: string;
  narration: string;
}

export interface PartContent {
  name: string;
  nickname: string;
  structure: string;
  nutrition: string;
  funFact: string;
  narration: string;
}

export interface NutritionHighlight {
  title: string;
  value: string;
  detail: string;
}

export interface QuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CatalogItemPreview {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  ready: boolean;
  layers: string[];
  summary: string;
}

/** 2-10岁三档分龄配置 */
export const AGE_PROFILES: Record<AgeGroup, AgeProfile> = {
  toddler: {
    id: 'toddler',
    label: '2-4岁',
    range: '2-4 岁',
    stageName: '感官启蒙',
    tapsToCrack: 1,
    speechRate: 0.9,
    speechPitch: 1.12,
    subtitle: '听声音、点一点，用童趣短句认识鸡蛋的颜色和触感。',
  },
  explorer: {
    id: 'explorer',
    label: '5-7岁',
    range: '5-7 岁',
    stageName: '好奇探索',
    tapsToCrack: 3,
    speechRate: 0.98,
    speechPitch: 1.04,
    subtitle: '亲手敲壳、逐片剥开、揭薄膜看蛋黄，了解营养与生活常识。',
  },
  scientist: {
    id: 'scientist',
    label: '8-10岁',
    range: '8-10 岁',
    stageName: '科学认知',
    tapsToCrack: 3,
    speechRate: 1.04,
    speechPitch: 1.0,
    subtitle: '开启剖面透视与解剖标注，掌握鸡蛋生物结构与科学膳食营养。',
  },
};

export const STAGE_ORDER: EggStage[] = [
  'whole',
  'cracked',
  'peeling',
  'membrane',
  'yolk',
];

export const STAGE_SHORT_NAMES: Record<EggStage, string> = {
  whole: '观察外壳',
  cracked: '敲出裂纹',
  peeling: '逐片剥壳',
  membrane: '揭开薄膜',
  yolk: '探秘蛋黄',
};

/** 各阶段的分龄引导文案与语音口播 */
export const STAGE_INSTRUCTIONS: Record<EggStage, Record<AgeGroup, StageInstruction>> = {
  whole: {
    toddler: {
      title: '圆滚滚的鸡蛋宝宝',
      actionLabel: '轻轻敲一下',
      hint: '摸摸滑滑的蛋壳，点一下鸡蛋听听“咔嚓”声吧！',
      tvHint: '按遥控器确认键敲开鸡蛋，方向键转一转。',
      narration: '哇，这里有一颗圆滚滚的鸡蛋！一头胖胖的，一头尖尖的。快来轻轻敲一下蛋壳吧！',
    },
    explorer: {
      title: '先仔细观察蛋壳',
      actionLabel: '敲一敲蛋壳',
      hint: '拖拽旋转鸡蛋看看钝端和尖端，再连续轻敲 3 下让蛋壳裂开。',
      tvHint: '方向键旋转鸡蛋，连按确认键 3 次敲出裂纹。',
      narration: '仔细看看这颗鸡蛋，它一头宽圆叫钝端，一头略尖叫尖端。连续轻敲三下，把它敲裂吧！',
    },
    scientist: {
      title: '拱形力学与蛋壳微孔',
      actionLabel: '敲击蛋壳',
      hint: '观察鸡蛋天然拱形结构与表面钙质气孔，轻敲 3 次打破碳酸钙外壳。',
      tvHint: '方向键观察蛋壳全貌，连按确认键 3 次施加敲击。',
      narration: '鸡蛋外壳由碳酸钙构成，表面分布着数千个肉眼难见的透气微孔。蛋壳拱形能分散压力，现在敲击三下打破外壳。',
    },
  },
  cracked: {
    toddler: {
      title: '咔嚓！蛋壳裂开啦',
      actionLabel: '再敲一下',
      hint: '裂纹越来越大啦，再点一下就开始剥蛋壳！',
      tvHint: '再按确认键继续敲裂蛋壳。',
      narration: '咔嚓一声！蛋壳上画出了一条小闪电，再轻轻敲一下吧！',
    },
    explorer: {
      title: '蛋壳出现小裂纹了',
      actionLabel: '继续轻敲',
      hint: '沿着鸡蛋表面再敲几下，裂纹连成网后更好剥壳。',
      tvHint: '继续按确认键敲出完整裂纹。',
      narration: '清脆的咔嚓声说明蛋壳已经裂开了，再多敲两下，待会儿就能一片一片剥下来。',
    },
    scientist: {
      title: '裂纹沿晶体薄弱处扩展',
      actionLabel: '继续敲击',
      hint: '外力集中在局部受力点，裂纹沿碳酸钙晶体缝隙迅速延伸。',
      tvHint: '继续按确认键完成敲裂。',
      narration: '外力集中在一点时，拱形结构失效，裂纹沿着碳酸钙晶体间迅速扩散。继续敲击即可进入剥壳。',
    },
  },
  peeling: {
    toddler: {
      title: '一片一片剥蛋壳',
      actionLabel: '剥掉一片壳',
      hint: '点一点蛋壳碎片，把硬硬的小壳剥下来，看看里面藏着什么！',
      tvHint: '按确认键一片片剥掉蛋壳，也可以直接一键剥完。',
      narration: '我们来帮鸡蛋脱衣服啦！点一点蛋壳碎片，一片一片把它剥下来吧。',
    },
    explorer: {
      title: '把碎蛋壳逐片剥掉',
      actionLabel: '剥下一片蛋壳',
      hint: '直接点击 3D 蛋壳碎片即可剥离，留意钝端露出的小空腔哦！',
      tvHint: '连按确认键逐片剥离蛋壳，方向键可旋转检查背面。',
      narration: '现在可以点击每一块蛋壳碎片把它剥掉。剥到圆滚滚的那一头时，注意看里面有没有一个小空间！',
    },
    scientist: {
      title: '剥离钙质外壳与观察气室',
      actionLabel: '剥离下一片',
      hint: '逐片点击剥离带内壁厚度的蛋壳碎片，观察内侧乳白壳壁与钝端气室。',
      tvHint: '按确认键逐片剥离，方向键旋转观察蛋壳内外层差异。',
      narration: '剥开时可以看到蛋壳内外颜色不同，内层更粗糙偏白，钝端下方隐藏着鸡蛋呼吸用的气室。',
    },
  },
  membrane: {
    toddler: {
      title: '薄薄的白色小衣服',
      actionLabel: '揭开小薄膜',
      hint: '蛋壳下面还有一层薄薄的白色小薄膜，轻轻点一下撕开它！',
      tvHint: '按确认键轻轻揭开白色薄膜。',
      narration: '蛋壳剥完啦！外面还包着一层像白纱一样的小薄膜，点一下把它轻轻揭开吧！',
    },
    explorer: {
      title: '揭开半透明的蛋壳膜',
      actionLabel: '撕开蛋壳膜',
      hint: '这层韧韧的薄膜挡住了细菌，点击它就能露出白白胖胖的蛋白！',
      tvHint: '按确认键揭开蛋壳膜，露出里面的熟蛋白。',
      narration: '贴在蛋壳里面的这层薄衣叫蛋壳膜，它既能透气又能拦住细菌。点击把它揭开，白白嫩嫩的蛋白就出来啦！',
    },
    scientist: {
      title: '剥除内外蛋壳膜',
      actionLabel: '剥离蛋壳膜',
      hint: '蛋壳膜由角蛋白纤维交织而成，分内外两层，在钝端分离形成气室。点击剥离。',
      tvHint: '按确认键剥离蛋壳膜，观察内部蛋白与气室印痕。',
      narration: '蛋壳膜其实由紧贴的两层角蛋白纤维膜组成，只在钝端分开围成气室。现在剥开蛋壳膜，观察熟蛋白。',
    },
  },
  yolk: {
    toddler: {
      title: '哇！圆圆的金黄蛋黄',
      actionLabel: '合上/再掰开蛋白',
      hint: '白白的是蛋白，黄黄像小太阳的是蛋黄！点不同部位听介绍吧。',
      tvHint: '左右键切换不同部位听讲解，确认键开合蛋白。',
      narration: '成功啦！白白软软的是蛋白，中间圆圆亮亮像小太阳一样的是蛋黄！点一点它们，听听有什么营养吧。',
    },
    explorer: {
      title: '蛋白与蛋黄全现身！',
      actionLabel: '开合蛋白对比',
      hint: '点击蛋白、蛋黄、气室或开启剖面透视，逐一探索每个部位的作用和营养。',
      tvHint: '左右键切换部位详解，按 X 键开启或关闭解剖透视。',
      narration: '熟蛋白向两边掰开后，细腻金黄的蛋黄就完整露出来啦！点击任意部位，看看它们是怎么保护小生命又帮我们长身体的。',
    },
    scientist: {
      title: '完整解剖结构与营养解析',
      actionLabel: '开合蛋白剖面',
      hint: '可点击 7 大解剖部位或开启半透明透视模式，观察系带、气室、卵黄膜与胚盘。',
      tvHint: '左右键切换 7 大解剖结构，按 X 键切换半透明透视。',
      narration: '现在已完整展开鸡蛋核心结构。建议开启半透明解剖透视，观察固定蛋黄的系带与顶部的胚盘，并学习各部位营养成分。',
    },
  },
};

/** 7 大解剖部位的 3 档分龄详解 */
export const EGG_PARTS: Record<EggPartId, { color: string; order: number; content: Record<AgeGroup, PartContent> }> = {
  shell: {
    color: '#C79B74',
    order: 1,
    content: {
      toddler: {
        name: '蛋壳',
        nickname: '硬硬的小盔甲',
        structure: '蛋壳硬邦邦的，像安全头盔一样把鸡蛋宝宝包在里面保护好。',
        nutrition: '蛋壳不能直接吃，但要洗干净再敲开，吃饭才卫生哦！',
        funFact: '土鸡蛋的壳暖暖偏棕色，白壳蛋是白白的，里面的营养其实一样棒。',
        narration: '这是蛋壳，像硬硬的小盔甲一样保护着里面的鸡蛋宝宝。蛋壳不能吃，剥干净再吃里面的鸡蛋哦。',
      },
      explorer: {
        name: '蛋壳',
        nickname: '会呼吸的天然盔甲',
        structure: '蛋壳摸起来有一点点细沙感，上面藏着上万个小气孔，可以让里面的空气进出。',
        nutrition: '虽然人不直接吃蛋壳，但蛋壳主要成分是碳酸钙，磨碎后还可以当花盆里的钙肥。',
        funFact: '用手握住一整颗鸡蛋很难捏碎，因为拱形外壳能把力气均匀分散到四周！',
        narration: '蛋壳是会呼吸的天然盔甲，表面藏着上万个微小气孔，拱形结构让它非常结实。',
      },
      scientist: {
        name: '蛋壳（碳酸钙层）',
        nickname: '多孔拱形生物陶瓷壳',
        structure: '厚度约 0.3 到 0.4 毫米，约 94% 为碳酸钙晶体，表面分布 7000 至 17000 个透气微孔，最外层覆有防菌角质保护膜。',
        nutrition: '不可直接食用；清洗鸡蛋会破坏表层角质膜缩短保鲜期，因此存放时建议干擦、烹调前再清洗。',
        funFact: '蛋壳颜色由母鸡品种决定（原卟啉色素显褐色），与鸡蛋内部营养价值并无本质差异。',
        narration: '蛋壳主要由碳酸钙晶体构成，分布有上万个微孔负责气体交换。褐壳与白壳仅由母鸡品种色素决定，营养价值基本一致。',
      },
    },
  },
  airCell: {
    color: '#60A5FA',
    order: 2,
    content: {
      toddler: {
        name: '气室',
        nickname: '小小透气口袋',
        structure: '在鸡蛋胖胖的那一头，有一个装满空气的小口袋，所以剥开那里平平的！',
        nutrition: '小口袋越小，说明鸡蛋越新鲜，吃起来越香嫩。',
        funFact: '鸡蛋放久了，小口袋会变大一点点，像吸了更多空气一样。',
        narration: '看鸡蛋胖胖的那一头，有一个小小透气口袋叫气室。气室越小，鸡蛋就越新鲜哦！',
      },
      explorer: {
        name: '气室',
        nickname: '鸡蛋新鲜度小仪表',
        structure: '藏在鸡蛋钝端内外两层膜之间，里面装着空气。如果是受精蛋，小鸡破壳前第一口空气就是从这里吸的！',
        nutrition: '买鸡蛋时放进清水里：新鲜鸡蛋气室小会沉在水底躺平；放太久的鸡蛋气室大会浮起来。',
        funFact: '剥熟鸡蛋时从胖胖的钝端敲开最容易，因为气室留出了一小块空隙！',
        narration: '气室藏在鸡蛋钝端，既是小鸡孵化时的备用空气仓，也是判断鸡蛋新不新鲜的秘密指标。',
      },
      scientist: {
        name: '气室（Air Cell）',
        nickname: '钝端双膜间的空气腔',
        structure: '刚产出的鸡蛋体温约 40℃，冷却后内容物微缩，内外蛋壳膜在钝端分离吸入空气形成气室。',
        nutrition: '随着储存时间延长，水分经蛋壳微孔蒸发，气室逐渐增大。水浮实验可利用密度差快速检验鲜度。',
        funFact: '孵化后期雏鸡会先啄破内壳膜进入气室进行首次肺呼吸，再顶破蛋壳出壳。',
        narration: '鸡蛋冷却收缩后，内外壳膜在钝端分离形成气室。储存越久水分蒸发越多、气室越大，因此气室大小是评估鲜度的重要物理标志。',
      },
    },
  },
  membrane: {
    color: '#94A3B8',
    order: 3,
    content: {
      toddler: {
        name: '蛋壳膜',
        nickname: '薄薄的白纱衣',
        structure: '紧紧贴在蛋壳里面，薄得像半透明的白纱布一样，轻轻一撕就掉下来。',
        nutrition: '剥熟鸡蛋的时候把这层白纱衣撕掉，蛋白吃起来才滑溜溜不卡喉咙。',
        funFact: '这层白纱衣虽然很薄，却特别有韧性，不容易自己破掉。',
        narration: '蛋壳里面贴着一层薄薄的白纱衣，叫蛋壳膜。撕掉它，滑溜溜的蛋白就露出来啦。',
      },
      explorer: {
        name: '蛋壳膜',
        nickname: '挡住细菌的小纱网',
        structure: '其实它有两层紧紧贴在一起！外面那层贴着蛋壳，里面那层包着蛋白。',
        nutrition: '煮好鸡蛋立刻过一下凉水，蛋白微缩和壳膜分开，就能一整片轻松剥掉不粘蛋！',
        funFact: '蛋壳膜虽然只有头发丝那么薄，却能让空气透过去，同时把灰尘和细菌挡在外面。',
        narration: '蛋壳膜有内外两层，能透气又能拦住细菌。煮好鸡蛋过一下凉水，这层膜就特别容易剥下来。',
      },
      scientist: {
        name: '蛋壳膜（Eggshell Membrane）',
        nickname: '双层角蛋白防菌滤膜',
        structure: '由交织的胶原与角蛋白纤维构成，分为外膜与内膜，具备选择性通透能力，可阻挡大部分微生物侵入。',
        nutrition: '蛋壳膜在食品工业中被提取用于胶原蛋白和透明质酸研究；日常剥蛋时去除即可，热胀冷缩（冰水激冷）可减小其与凝固蛋白的附着力。',
        funFact: '生鸡蛋若用白醋浸泡溶解碳酸钙外壳，保留下来的弹性“无壳弹力蛋”就是靠蛋壳膜兜住整个蛋体。',
        narration: '蛋壳膜由双层角蛋白纤维交织而成，是阻止细菌入侵的第二道防线。用白醋溶掉碳酸钙蛋壳后，仍能完整包裹蛋液的就是它。',
      },
    },
  },
  albumen: {
    color: '#38BDF8',
    order: 4,
    content: {
      toddler: {
        name: '蛋白',
        nickname: '白白弹弹的小枕头',
        structure: '没煮时透明滑溜溜，煮熟后变成雪白又有弹性的小枕头，稳稳护着蛋黄。',
        nutrition: '吃蛋白能帮小朋友长高高、力气大，跑起来像小兔子一样快！',
        funFact: '蛋白占了整颗鸡蛋一半以上的重量，就像一个大大的软软抱枕。',
        narration: '白白弹弹的是蛋白！煮熟后像软软的小枕头，吃蛋白能帮小朋友长高高、长力气。',
      },
      explorer: {
        name: '蛋白（蛋清）',
        nickname: '长肌肉的优质蛋白库',
        structure: '蛋白里大部分是水和优质蛋白质，给里面的蛋黄提供水分和防震缓冲。',
        nutrition: '蛋白几乎不含脂肪，全是身体最容易吸收的优质蛋白质，帮助长高、长肌肉、修补小伤口。',
        funFact: '为什么生蛋清透明，煮熟却变白？因为受热后蛋白质小分子展开缠绕成网，把光线反射成雪白色啦！',
        narration: '蛋白里富含优质蛋白质和水分，几乎没有脂肪，能帮我们长高长肌肉。加热后蛋白质分子变性凝固，就会从透明变成雪白。',
      },
      scientist: {
        name: '蛋白（Albumen / 浓稀蛋清）',
        nickname: '高纯度完全蛋白质缓冲层',
        structure: '占全蛋重约 58%，含水约 88%、蛋白质约 11%（主要是卵清蛋白、溶菌酶等），分为内浓、外稀等多层，兼具物理减震与溶菌抑菌功能。',
        nutrition: '含有人体所需的全部 9 种必需氨基酸，生物价高达 94，消化吸收率接近 98%，几乎零胆固醇与脂肪，是极佳的生长发育蛋白来源。',
        funFact: '生蛋白含有抗生物素蛋白（Avidin）并存在沙门氏菌风险，充分加热凝固不仅更安全，蛋白质吸收率也比生吃高出近一倍。',
        narration: '蛋白占全蛋重量近六成，富含卵清蛋白和天然抑菌的溶菌酶，提供人体全部九种必需氨基酸，加热凝固后消化吸收率极高。',
      },
    },
  },
  chalaza: {
    color: '#E2E8F0',
    order: 5,
    content: {
      toddler: {
        name: '系带',
        nickname: '拉住蛋黄的小白绳',
        structure: '开启透视能看到蛋黄两边有两条扭扭的小白绳，像秋千绳一样拉住蛋黄。',
        nutrition: '它也是蛋白做成的，可以放心吃，不是脏东西哦！',
        funFact: '因为有这两根小白绳，鸡蛋滚来滚去时蛋黄也不会撞到蛋壳。',
        narration: '蛋黄两边有两条小小扭扭的白绳，叫系带，像小秋千一样把蛋黄稳稳挂在正中间。',
      },
      explorer: {
        name: '系带',
        nickname: '蛋黄的天然安全带',
        structure: '生鸡蛋打出来时蛋黄旁边那两根白白扭成麻花的小丝，就是浓蛋白拧成的系带。',
        nutrition: '系带和蛋白成分一样，富含蛋白质，煮熟后完全可以一起吃，千万别当成坏掉挑出去哦。',
        funFact: '越新鲜的鸡蛋，系带越紧实有弹性，蛋黄就越稳稳待在鸡蛋正中心！',
        narration: '系带是浓蛋白拧成的天然安全带，像两根弹性绳把蛋黄悬吊在中间减震。它营养丰富，新鲜鸡蛋的系带会特别清晰。',
      },
      scientist: {
        name: '系带（Chalaza）',
        nickname: '螺旋悬吊防震蛋白索',
        structure: '由浓稠卵粘蛋白在输卵管旋转下行时自然绞合而成，左右各一条呈反向螺旋，将蛋黄锚定在蛋体几何中心轴上。',
        nutrition: '本质为高浓度蛋白质纤维，含有丰富唾液酸与溶菌酶，安全可食用，且是判断生蛋新鲜度的重要指标（放置越久越易液化松弛）。',
        funFact: '无论鸡蛋怎么水平翻转，双侧系带构成的万向悬架都会让较轻的胚盘一侧始终自动转向正上方靠近母鸡体温。',
        narration: '系带是浓蛋白在输卵管中旋转绞合形成的螺旋悬吊索，既能减震又能让蛋黄上的胚盘始终自动朝上受热，是精妙的生物力学设计。',
      },
    },
  },
  yolk: {
    color: '#F59E0B',
    order: 6,
    content: {
      toddler: {
        name: '蛋黄',
        nickname: '暖暖的金黄小太阳',
        structure: '藏在蛋白正中间，圆滚滚、黄澄澄，咬起来沙沙香香的！',
        nutrition: '蛋黄里有好多营养，能让小眼睛亮晶晶、小脑袋变得更聪明。',
        funFact: '吃完鸡蛋黄记得喝一口温水，喉咙就滑溜溜啦！',
        narration: '最中间这个像小太阳一样圆圆亮亮的，就是蛋黄！蛋黄里有让眼睛亮晶晶、脑袋变聪明的超级营养。',
      },
      explorer: {
        name: '蛋黄',
        nickname: '浓缩的营养小太阳',
        structure: '外面包着一层极薄的卵黄膜，把金黄香浓的蛋黄圆圆地兜在鸡蛋最中心。',
        nutrition: '鸡蛋超过九成的维生素和矿物质都藏在蛋黄里！里面的卵磷脂和胆碱帮大脑记东西，叶黄素保护眼睛，维生素 D 帮骨骼变结实。',
        funFact: '煮鸡蛋如果煮太久（超过 12 分钟），蛋黄表面可能会发灰绿，水开后煮 8 到 9 分钟最香嫩！',
        narration: '蛋黄是整颗鸡蛋的营养宝库！卵磷脂和胆碱帮助大脑记忆，叶黄素保护眼睛，维生素 D 让骨骼更强壮，千万别只吃蛋白不吃蛋黄哦。',
      },
      scientist: {
        name: '蛋黄（Yolk 与卵黄膜）',
        nickname: '高密度脂溶性营养核心',
        structure: '占全蛋重约 30%，外覆半透卵黄膜，内部由富含脂蛋白、磷脂和胡萝卜素颗粒的乳浊液组成，为胚胎发育提供主要能量与营养。',
        nutrition: '集中了鸡蛋绝大部分微量营养素：卵磷脂与胆碱（每枚约 145mg，合成神经递质乙酰胆碱）、维生素 A/D/E/B12、叶黄素与玉米黄质（视网膜黄斑保护）、铁锌硒及健康不饱和脂肪酸。',
        funFact: '儿童处于大脑和视力高速发育期，每天食用 1 枚完整鸡蛋（蛋白+蛋黄）是非常均衡的膳食习惯；过度久煮会使蛋白中的硫与蛋黄中的铁生成硫化亚铁，呈现绿灰色边缘。',
        narration: '蛋黄集中了全蛋绝大部分维生素、矿物质以及珍贵的卵磷脂、胆碱和叶黄素，对儿童神经发育、记忆力与视网膜健康至关重要。',
      },
    },
  },
  germinalDisc: {
    color: '#FFFBEB',
    order: 7,
    content: {
      toddler: {
        name: '胚盘',
        nickname: '蛋黄上的小白点',
        structure: '仔细看蛋黄顶上有一个小小圆圆的白点点，它就像一颗神奇的小种子。',
        nutrition: '它也是鸡蛋本来就有的一部分，可以放心吃掉哦！',
        funFact: '我们平时超市买的鸡蛋不会孵出小鸡，是专门给大家补充营养的。',
        narration: '蛋黄顶上有一个小小圆圆的白点，叫胚盘。平时吃的鸡蛋是专门补充营养的，不会孵出小鸡哦。',
      },
      explorer: {
        name: '胚盘',
        nickname: '生命起点的小白点',
        structure: '贴在蛋黄表面的一小块乳白色小圆盘，所有鸡蛋上都能找到它。',
        nutrition: '无论有没有受精，胚盘都很小且完全可安全食用。超市常见鸡蛋大多是未受精蛋。',
        funFact: '只有受精的鸡蛋在合适温度下孵化，这个小白点才会慢慢长成一只毛茸茸的小鸡！',
        narration: '蛋黄顶部的这个小白点叫胚盘。只有受精鸡蛋在恒温孵化时，胚盘才会发育成小鸡；超市买的大多是未受精蛋，放心吃就行。',
      },
      scientist: {
        name: '胚盘（Germinal Disc / 胚珠）',
        nickname: '蛋黄顶端的细胞核所在处',
        structure: '位于蛋黄表面上方的白色盘状细胞质区（直径约 2 到 3 毫米）。未受精卵中呈小而均匀的实心白点（胚珠），受精后发育为略大带环状透明区的胚盘。',
        nutrition: '本身仅含微量细胞物质，对食用安全与营养无额外影响；受精蛋与未受精蛋的宏量营养成分基本相同。',
        funFact: '因为蛋黄胚盘侧密度略低，加上两侧系带的旋转轴效应，胚盘永远会自动旋转到蛋黄正上方，以便贴近孵蛋母鸡温暖的腹部。',
        narration: '胚盘位于蛋黄顶端，是卵细胞核所在位置。受精后在适宜温湿度下发育为胚胎；由于密度分布与系带协同，它总能自动朝上靠近热源。',
      },
    },
  },
};

/** 食用价值与分龄膳食指南 */
export const NUTRITION_OVERVIEW: Record<
  AgeGroup,
  {
    headline: string;
    dailyTip: string;
    highlights: NutritionHighlight[];
  }
> = {
  toddler: {
    headline: '每天一颗小鸡蛋，身体棒棒哒',
    dailyTip: '水煮蛋切小块或软软的蒸蛋羹，配一口温水，最好嚼、最香甜！',
    highlights: [
      { title: '长高高', value: '白蛋白', detail: '帮小胳膊、小腿长得结实有力气。' },
      { title: '亮眼睛', value: '金蛋黄', detail: '让圆溜溜的大眼睛看得更清楚。' },
      { title: '变聪明', value: '小太阳', detail: '给小脑袋加油，学说话认图画更快。' },
    ],
  },
  explorer: {
    headline: '天然全营养，蛋白蛋黄要一起吃',
    dailyTip: '5-7 岁小朋友每天吃 1 个熟鸡蛋刚刚好；水煮蛋、荷包蛋和蒸蛋羹保留营养最多。',
    highlights: [
      { title: '长肌肉长个子', value: '优质蛋白', detail: '蛋白和蛋黄都有好吸收的蛋白质，帮你长高又耐跑。' },
      { title: '记忆力小帮手', value: '卵磷脂与胆碱', detail: '蛋黄里的营养帮大脑记故事、算算术更灵活。' },
      { title: '护眼好搭档', value: '叶黄素', detail: '保护眼睛少疲劳，看书画画都轻松。' },
    ],
  },
  scientist: {
    headline: '每 100g 鸡蛋核心营养与科学吃法',
    dailyTip: '8-10 岁每日建议 1 个全蛋（约 50g）。全熟水煮 8-9 分钟吸收率最高，避免生食以防沙门氏菌。',
    highlights: [
      { title: '完全蛋白质', value: '约 13.3 g / 100g', detail: '含全部 9 种必需氨基酸，人体生物价 94，消化吸收率近 98%。' },
      { title: '大脑与神经营养', value: '胆碱 ~145 mg / 枚', detail: '集中于蛋黄卵磷脂，参与细胞膜构建与神经递质合成。' },
      { title: '视力与骨骼微量素', value: '维 A / D / B12 + 叶黄素', detail: '协同铁、锌、硒支持视网膜黄斑防护、免疫与骨骼钙吸收。' },
    ],
  },
};

/** 2-10岁分龄趣味问答 */
export const AGE_QUIZZES: Record<AgeGroup, QuizItem[]> = {
  toddler: [
    {
      question: '鸡蛋里面圆圆的、黄黄的像小太阳的是什么呀？',
      options: ['蛋黄', '蛋壳', '石头'],
      correctIndex: 0,
      explanation: '答对啦！中间金黄圆圆的就是蛋黄，香香的很有营养！',
    },
    {
      question: '吃水煮鸡蛋之前，我们要先做什么？',
      options: ['直接连壳吞下去', '把硬硬的蛋壳剥干净', '涂上水彩笔'],
      correctIndex: 1,
      explanation: '真棒！要先敲裂、剥干净硬蛋壳和白薄膜再吃哦。',
    },
  ],
  explorer: [
    {
      question: '剥熟鸡蛋时，为什么胖胖的那一头常常有一个平平的小空腔？',
      options: ['鸡蛋被碰扁了', '那里藏着透气的气室', '蛋黄跑丢了'],
      correctIndex: 1,
      explanation: '答对了！钝端藏着气室，越新鲜的鸡蛋气室越小，从这里剥壳也最顺手。',
    },
    {
      question: '下面哪种吃鸡蛋的方法最科学？',
      options: ['只吃蛋白，把蛋黄扔掉', '蛋白和蛋黄一起吃，营养更全面', '生鸡蛋直接喝最有营养'],
      correctIndex: 1,
      explanation: '太棒了！超过九成的维生素和护眼护脑营养都在蛋黄里，一起吃并且充分煮熟最健康！',
    },
  ],
  scientist: [
    {
      question: '无论鸡蛋如何翻转，蛋黄上的“胚盘”总能朝向上方，主要依靠哪两个因素？',
      options: ['蛋壳颜色与气孔数量', '系带悬吊作用与蛋黄密度分布', '蛋壳膜厚度与水煮时间'],
      correctIndex: 1,
      explanation: '准确！两侧螺旋状系带构成天然悬架，配合胚盘侧略低的密度，使胚盘自动转向正上方受热。',
    },
    {
      question: '为什么充分煮熟的鸡蛋比生鸡蛋更适合儿童食用？',
      options: ['熟鸡蛋体积变大了', '能杀灭沙门氏菌并破坏抗生物素蛋白，大幅提高蛋白吸收率', '生鸡蛋不含任何蛋白质'],
      correctIndex: 1,
      explanation: '完全正确！加热变性既消除微生物风险，也让蛋白质更易被消化酶分解吸收。',
    },
  ],
};

/** 日常生活早教系统词库蓝图（演示混合 3D 资产架构） */
export const DAILY_CATALOG: CatalogItemPreview[] = [
  {
    id: 'egg',
    name: '鸡蛋',
    aliases: ['鸡蛋', '蛋', '水煮蛋', '土鸡蛋', '鸡子', 'egg'],
    category: '日常食物',
    ready: true,
    layers: ['蛋壳', '气室', '蛋壳膜', '蛋白', '系带', '蛋黄', '胚盘'],
    summary: '100% 拟真分层可剥壳 3D 示范模型，支持敲裂、逐片剥壳、揭膜与剖开蛋白直至蛋黄。',
  },
  {
    id: 'orange',
    name: '橘子',
    aliases: ['橘子', '橙子', '桔子', '柑橘', 'orange'],
    category: '水果植物',
    ready: false,
    layers: ['油胞果皮', '白色橘络', '瓣膜囊衣', '多汁果肉粒', '橘籽'],
    summary: '精品分层 3D 规划词条：可模拟撕开油胞果皮、剥除白络、逐瓣掰开橘子并学习维生素 C。',
  },
  {
    id: 'walnut',
    name: '核桃',
    aliases: ['核桃', '坚果', 'walnut'],
    category: '日常食物',
    ready: false,
    layers: ['木质纹外壳', '分心木隔膜', '脑形核桃仁', '薄种皮'],
    summary: '精品分层 3D 规划词条：用核桃夹夹开硬壳、认识分心木与富含 Omega-3 的核桃仁。',
  },
  {
    id: 'apple',
    name: '苹果',
    aliases: ['苹果', 'apple'],
    category: '水果植物',
    ready: false,
    layers: ['果皮蜡质层', '果肉细胞', '维管束', '果心与果籽'],
    summary: '精品分层 3D 规划词条：旋转削皮、纵横切面观察五角星果心，科普氧化变色与膳食纤维。',
  },
  {
    id: 'tooth',
    name: '牙齿',
    aliases: ['牙齿', '乳牙', '刷牙', 'tooth'],
    category: '身体奥秘',
    ready: false,
    layers: ['牙釉质', '牙本质', '牙髓神经', '牙龈与牙根'],
    summary: '精品分层 3D 规划词条：互动刷牙除菌与切面透视，帮 2-10 岁孩子理解为什么要认真刷牙。',
  },
];

export function searchDailyCatalog(rawQuery: string): {
  matched: CatalogItemPreview | null;
  query: string;
} {
  const query = rawQuery.trim();
  if (!query) {
    return { matched: DAILY_CATALOG[0], query: '鸡蛋' };
  }
  const lower = query.toLowerCase();
  const matched =
    DAILY_CATALOG.find(
      (item) =>
        item.name.toLowerCase() === lower ||
        item.aliases.some((alias) => lower.includes(alias.toLowerCase()) || alias.toLowerCase().includes(lower))
    ) ?? null;

  return { matched, query };
}
