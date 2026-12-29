import type { DailyItemDefinition, ItemCategoryId } from './itemsCatalog.ts';
import type { LanguageId, WordTranslation } from './languages.ts';
import type { RealScanItemId } from '../scene/RealScanScene.ts';

interface ScanItemSeed {
  id: Exclude<RealScanItemId, 'apple'>;
  name: string;
  pinyin: string;
  categoryId: Exclude<ItemCategoryId, 'all'>;
  categoryLabel: string;
  valueTabTitle: string;
  aliases: string[];
  canSplit: boolean;
  lookAndFeel: string;
  p0: [string, string, string, string, string];
  p1: [string, string, string, string, string];
  p2: [string, string, string, string, string];
  colors: [string, string, string];
  nutrition: [string, string, string, string];
  en: [string, string, string];
  yue: [string, string, string];
  teochew: [string, string, string];
}

const SEEDS: ScanItemSeed[] = [
  {
    id: 'avocado',
    name: '牛油果',
    pinyin: 'niú yóu guǒ',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['牛油果', '鳄梨', '酪梨', 'avocado'],
    canSplit: true,
    lookAndFeel: '墨绿色凹凸表皮的梨形水果，切开后是绵密奶绿果肉和一颗圆润大果核。',
    colors: ['#365314', '#BEF264', '#78350F'],
    p0: ['peel', '鳄梨凹凸皮', '墨绿凹凸保护衣', '墨绿色且布满天然凹凸颗粒，成熟后轻按微微发软。', '不可食用，纵向环切一圈旋转即可轻松掰开。'],
    p1: ['flesh', '奶绿果肉', '像黄油般绵密的果肉', '由浅绿向奶黄柔和过渡，口感细腻绵软如天然奶油。', '富含单不饱和健康脂肪酸、叶酸、钾与膳食纤维，有益大脑与视力。'],
    p2: ['pit', '圆润大果核', '中心的褐色大圆球', '硕大光滑的红棕色球形种子，紧紧嵌在果肉中央。', '不可食用；插牙签架在水杯口还能水培发芽长成小盆栽！'],
    nutrition: ['森林里的天然小奶油', '成熟牛油果压成泥抹吐司或拌沙拉，一次吃半个刚刚好。', '单不饱和好油脂 + 钾 + 叶酸', '每次半个 · 绵密好吸收'],
    en: ['Avocado', '/ˌæv.əˈkɑː.doʊ/', 'Slice this real avocado to reveal creamy green flesh and a big shiny brown pit!'],
    yue: ['牛油果', 'ngau4 jau4 gwo2', '真实照片扫描嘅牛油果，切开好似奶油咁滑，仲有粒圆碌碌嘅大果核！'],
    teochew: ['牛油果', 'ghu5 iu5 gue2', '墨绿凹凸皮切开像奶油一样滑绵绵，正中藏着一粒大圆核！'],
  },
  {
    id: 'kiwi',
    name: '猕猴桃',
    pinyin: 'mí hóu táo',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['猕猴桃', '奇异果', 'kiwi'],
    canSplit: true,
    lookAndFeel: '外表毛茸茸呈浅褐色、切开后呈翠绿放射状并带一圈黑芝麻籽的水果。',
    colors: ['#78522A', '#65A30D', '#1C1917'],
    p0: ['peel', '绒毛褐皮', '毛茸茸的棕色小外套', '浅褐色表皮覆盖着细密柔软的小绒毛，减少水分蒸发。', '一般对半切开用小勺挖着吃，或削皮切片吃。'],
    p1: ['flesh', '翠绿果肉', '酸甜爆棚的维 C 宝库', '晶莹翡翠绿果肉围绕白色放射状果心，多汁清爽。', '每 100g 维生素 C 可达 60–90mg，同时含蛋白酶助消化。'],
    p2: ['seeds', '黑色芝麻籽环', '整齐排队的小黑籽', '数十颗微小发亮的黑籽呈放射环形排列在白色果心周围。', '小黑籽极其细小安全，可以连着果肉一起吃补充膳食纤维！'],
    nutrition: ['酸甜翠绿的维 C 小冠军', '放软微有弹性时最甜，对半切开用小勺挖着吃既方便又好玩！', '超高维生素 C + 膳食纤维', '每天 1 颗 · 助消化'],
    en: ['Kiwi', '/ˈkiː.wiː/', 'Look at this fuzzy brown kiwi! Slice it open to see bright green flesh and tiny black seeds.'],
    yue: ['奇异果', 'kei4 ji6 gwo2', '毛茸茸嘅奇异果切开系翠绿色果肉，维他命 C 超级丰富！'],
    teochew: ['奇异果', 'ki5 i6 gue2', '外皮毛茸茸，切开翠绿多汁，还有一圈乌乌小芝麻籽！'],
  },
  {
    id: 'pomegranate',
    name: '石榴',
    pinyin: 'shí liu',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['石榴', '红石榴', 'pomegranate'],
    canSplit: true,
    lookAndFeel: '头顶长着小皇冠、红润厚皮里装满晶莹红宝石籽的水果。',
    colors: ['#B91C1C', '#FDE68A', '#E11D48'],
    p0: ['peel', '红冠厚果皮', '戴着皇冠的红皮囊', '革质厚皮红润微黄，顶端保留着像小皇冠一样张开的花萼。', '不可生食；沿着棱线轻划表皮即可整瓣掰开不溅汁。'],
    p1: ['flesh', '淡黄海绵隔膜', '把红宝石分房住的墙', '内部由海绵状淡黄白隔膜分隔成多个果室，护着石榴籽。', '隔膜味道发涩，剥出晶莹石榴粒即可。'],
    p2: ['arils', '红宝石石榴籽', '一颗颗爆汁红水晶', '半透明鲜红外种皮包裹饱满酸甜果汁，内部有细小种仁。', '富含花青素、石榴多酚与维 C；低龄儿童注意防呛咳。'],
    nutrition: ['藏满红宝石的抗氧化水果', '沿着棱瓣掰开像挖宝藏一样剥石榴粒，小宝宝在家长的陪伴下慢慢吃。', '花青素 + 石榴多酚 + 维 C', '抗氧化 · 酸甜爆汁'],
    en: ['Pomegranate', '/ˈpɒm.ɪ.ɡræn.ɪt/', 'Open this crowned red pomegranate to discover sparkling ruby-red juicy arils inside!'],
    yue: ['石榴', 'sek6 lau4', '头顶戴住小皇冠嘅红石榴，掰开入面藏满似红宝石咁嘅石榴籽！'],
    teochew: ['石榴', 'jioh8 liu5', '顶头戴着皇冠个红石榴，掰开里面全是红宝石一样个籽！'],
  },
  {
    id: 'lemon',
    name: '柠檬',
    pinyin: 'níng méng',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['柠檬', '黄柠檬', 'lemon'],
    canSplit: true,
    lookAndFeel: '鲜亮明黄色、两端微尖、散发清新柑橘香气的酸味水果。',
    colors: ['#EAB308', '#FEF08A', '#FEF9C3'],
    p0: ['peel', '鲜黄油胞皮', '清香扑鼻的柠檬黄皮', '鲜亮明黄色表皮布满富含芳香精油的凹点油胞，两端微尖。', '黄色皮屑富含清香柠檬烯，常用于烘焙与饮品提香。'],
    p1: ['flesh', '放射酸爽果瓣', '满载柠檬酸的多汁果肉', '横切可见约 10 瓣晶莹淡黄放射状果瓣，含大量天然柠檬酸。', '富含维 C 与柠檬酸；切一片泡温水，或在苹果上滴几滴防变黄！'],
    p2: ['seeds', '柠檬小籽', '淡黄水滴状种子', '位于果瓣内侧中心，略带苦味，泡水前挑出可避免发苦。', '不可食用，洗净埋入湿润花土里还能长出带柠檬香的小绿苗！'],
    nutrition: ['清香提神的天然酸味小能手', '柠檬非常酸不建议直接啃，切一两片泡温水或帮水果防氧化最实用！', '柠檬酸 + 维生素 C', '泡水提香 · 护色小帮手'],
    en: ['Lemon', '/ˈlem.ən/', 'This bright yellow lemon smells so fresh! Slice it to see ten juicy sour segments.'],
    yue: ['柠檬', 'ning4 mung1', '鲜黄色香喷喷嘅大柠檬，切开可以见到放射状多汁果瓣！'],
    teochew: ['柠檬', 'lêng5 mông5', '鲜黄清香个柠檬，切一片泡温水或者滴在苹果上防变黄！'],
  },
  {
    id: 'lime',
    name: '青柠',
    pinyin: 'qīng níng',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['青柠', '青柠檬', '莱姆', 'lime'],
    canSplit: true,
    lookAndFeel: '个头小巧圆润、表皮翠绿清香、汁水酸爽解腻的柑橘水果。',
    colors: ['#3F6212', '#84CC16', '#ECFCCB'],
    p0: ['peel', '翠绿油胞皮', '比黄柠檬更清冽的绿皮', '薄而紧凑的深绿果皮，表层油胞散发独特的热带柑橘清香。', '常用于东南亚料理与清爽饮品提香，绿色皮屑香气十足。'],
    p1: ['flesh', '青翠放射果肉', '清爽酸香的绿色果瓣', '切开呈半透明翠黄绿色放射瓣，汁水充沛、酸味利落。', '富含维生素 C 与柠檬酸，帮助增进食欲、促进铁质吸收。'],
    p2: ['seeds', '青柠果核', '小巧乳白籽粒', '部分无籽青柠籽极少，有籽品种位于果瓣中心。', '泡水前挑出即可，避免苦味影响清爽口感。'],
    nutrition: ['清新解腻的热带小绿果', '切两片青柠配温水或蜂蜜水，夏日补水清爽又开胃！', '维生素 C + 芳香柠檬烯', '清爽提香 · 助铁吸收'],
    en: ['Lime', '/laɪm/', 'This little green lime is zesty and bright! Slice it open to see shiny green citrus wedges.'],
    yue: ['青柠', 'ceng1 ning4', '细细粒翠绿色嘅青柠好清新，切开系半透明酸爽果瓣！'],
    teochew: ['青柠', 'cên1 lêng5', '细粒翠绿好清香，切开酸爽开胃！'],
  },
  {
    id: 'pear',
    name: '雪梨',
    pinyin: 'xuě lí',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['雪梨', '梨', '梨子', '丰水梨', '鸭梨', 'pear'],
    canSplit: true,
    lookAndFeel: '表皮金黄微带细斑、汁水极其丰沛、咬起来沙脆清甜的水果。',
    colors: ['#CA8A04', '#FEFCE8', '#A16207'],
    p0: ['peel', '金黄果点皮', '带着小雀斑的薄果皮', '暖黄褐色表皮分布着细密透气果点，皮薄且带淡淡梨香。', '洗净可带皮吃增加纤维，低龄小朋友削皮吃更细腻顺口。'],
    p1: ['flesh', '沙脆多汁梨肉', '含水量近九成的雪白果肉', '洁白晶莹的果肉中分布着微小石细胞，带来独特清脆沙口感。', '含水量约 86% 并富含膳食纤维与钾，秋冬润喉补水极佳。'],
    p2: ['core', '梨心与梨籽', '中心的五室果核', '和苹果一样属于蔷薇科，中心有微酸硬果核和深棕梨籽。', '吃梨时避开中心微酸硬核与梨籽，只吃外围清甜果肉。'],
    nutrition: ['秋冬润喉补水的清甜雪梨', '生吃清脆补水，秋冬季节也可以切块炖温热冰糖雪梨汤喝！', '86% 水分 + 膳食纤维', '清润补水 · 沙脆香甜'],
    en: ['Asian Pear', '/peər/', 'Crisp and super juicy! Slice this golden Asian pear to see snowy white refreshing flesh.'],
    yue: ['雪梨', 'syut3 lei4', '金黄色皮薄多汁嘅雪梨，咬落沙脆清甜，秋冬润喉最舒服！'],
    teochew: ['雪梨 / 梨仔', 'soi4 lai5', '金黄多汁个雪梨，食了清甜润喉好舒服！'],
  },
  {
    id: 'lychee',
    name: '荔枝',
    pinyin: 'lì zhī',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['荔枝', '妃子笑', '糯米糍', 'lychee'],
    canSplit: true,
    lookAndFeel: '红褐龟裂鳞斑外壳里裹着白玉凝脂般半透明甘甜果肉的岭南夏果。',
    colors: ['#B91C1C', '#F1F5F9', '#451A0A'],
    p0: ['peel', '龟裂红鳞壳', '像小小红刺猬的薄壳', '表面布满多边形凸起龟裂纹，沿中间隐约缝线一捏就能轻松剥开。', '外壳不能吃，剥壳时小心甘甜果汁溅到衣服上哦。'],
    p1: ['flesh', '白玉凝脂果肉', '晶莹半透明的清甜假种皮', '如白玉般光滑冰润，汁水饱满清甜，其实在植物学上是假种皮！', '富含维生素 C 与天然糖分；切记饭后适量吃（儿童一次 3–5 颗），不可空腹贪多。'],
    p2: ['pit', '乌亮荔枝核', '光滑深褐长圆果核', '深棕发亮且表面极其光滑，紧紧包在白玉果肉正中间。', '给 5 岁以下儿童吃荔枝务必先由家长剥壳去核，防止光滑果核滑入气管！'],
    nutrition: ['岭南夏日白玉甜果，饭后适量最科学', '儿童每次吃 3–5 颗、绝不空腹大量吃，低龄宝宝务必先去核再吃！', '维生素 C + 钾 + 天然果糖', '饭后 3–5 颗 · 务必去核'],
    en: ['Lychee', '/ˈliː.tʃiː/', 'Peel the bumpy red lychee shell to uncover translucent pearl-white sweet flesh and a glossy dark seed!'],
    yue: ['荔枝', 'lai6 zi1', '红卜卜龟裂壳入面系白玉咁晶莹清甜嘅荔枝肉，记住饭后适量食同去核！'],
    teochew: ['荔枝', 'nai6 ji1', '红红鳞壳剥开里面白白像玉一样甜，细仔食着先去核、勿空肚食多！'],
  },
  {
    id: 'banana',
    name: '香蕉',
    pinyin: 'xiāng jiāo',
    categoryId: 'fruit',
    categoryLabel: '水果',
    valueTabTitle: '食用价值',
    aliases: ['香蕉', '芭蕉', '弓蕉', 'banana'],
    canSplit: false,
    lookAndFeel: '金黄弯曲像小船、软糯香甜、富含钾元素的日常水果。',
    colors: ['#FACC15', '#FEF9C3', '#78350F'],
    p0: ['peel', '金黄弯果皮', '像小月牙的黄色拉链衣', '成熟呈明黄色并带轻微糖斑，沿果棱轻轻一撕即可顺滑剥开。', '吃完香蕉皮千万不要乱丢在地上，踩到特别滑会摔跤哦！'],
    p1: ['flesh', '香甜软糯果肉', '快速补充能量的软果肉', '乳白色细腻绵甜、没有硬籽，小宝宝也能轻松咀嚼。', '富含钾离子、维生素 B6 与膳食纤维，运动前后吃一根超棒。'],
    p2: ['seeds', '退化小黑点', '果肉中心极细的小黑籽', '掰开香蕉纵切可以看到正中间一排极细深色小点，是退化后的小种子。', '完全柔软可安全食用，现代栽培香蕉不再长硬大黑籽。'],
    nutrition: ['弯弯小船装满能量与钾元素', '每天半根到 1 根成熟香蕉，软糯香甜好消化，帮肌肉快速恢复元气！', '高钾 + 维生素 B6 + 膳食纤维', '快速供能 · 软糯易嚼'],
    en: ['Banana', '/bəˈnɑː.nə/', 'Peel a sweet yellow banana for soft creamy energy packed with potassium!'],
    yue: ['香蕉', 'hoeng1 ziu1', '弯弯好似小船咁嘅金黄香蕉，软糯香甜又补能量！'],
    teochew: ['弓蕉', 'geng1 jiê1', '金黄弯弯像小船个弓蕉，软甜好嚼，运动前后食一条最棒！'],
  },
  {
    id: 'onion',
    name: '洋葱',
    pinyin: 'yáng cōng',
    categoryId: 'ingredient',
    categoryLabel: '食材蔬菜',
    valueTabTitle: '食用价值',
    aliases: ['洋葱', '圆葱', '葱头', 'onion'],
    canSplit: true,
    lookAndFeel: '包着金褐薄纸干皮、横切开呈层层湿润同心圆鳞叶的常见蔬菜。',
    colors: ['#B45309', '#F8FAFC', '#EAB308'],
    p0: ['peel', '金褐纸质干皮', '沙沙响的薄纸衣裳', '最外层是干燥半透明的金褐色薄鳞皮，锁住水分防腐烂。', '做菜前先把干干的外皮剥干净再洗切。'],
    p1: ['rings', '层层同心圆鳞叶', '一圈套一圈的神奇蔬菜环', '横切后能看到 8–10 层紧紧嵌套的湿润肥厚鳞片叶，像树木年轮一样！', '切洋葱流眼泪是因为细胞破损释放含硫挥发物；炒熟后变香甜富含槲皮素与益生元。'],
    p2: ['core', '洋葱嫩芽心', '正中间的生命小芽', '中心藏着淡黄绿色的小生长点，放久了会从这里冒出翠绿葱苗！', '可一起烹调食用，洋葱炒蛋或炖汤又香又甜。'],
    nutrition: ['炒熟香甜的“千层小蔬菜”', '生洋葱辣辣的会熏眼睛，炒软或炖汤后会释放出惊喜的天然甜味！', '槲皮素 + 益生元低聚果糖', '炒熟香甜 · 守护肠道'],
    en: ['Onion', '/ˈʌn.jən/', 'Slice a golden onion across the middle to reveal neat concentric rings inside!'],
    yue: ['洋葱', 'joeng4 cung1', '切开洋葱会见到一圈套一圈嘅同心圆鳞叶，炒熟之后好香甜！'],
    teochew: ['洋葱', 'iên5 cang1', '横横切开一层套一层像圆圈，炒熟之后香香甜甜！'],
  },
  {
    id: 'sweet_potato',
    name: '红薯',
    pinyin: 'hóng shǔ',
    categoryId: 'ingredient',
    categoryLabel: '食材蔬菜',
    valueTabTitle: '食用价值',
    aliases: ['红薯', '地瓜', '番薯', '甘薯', 'sweet potato'],
    canSplit: true,
    lookAndFeel: '紫红粗糙外皮、深埋泥土里长大的纺锤形块根，切开露出金黄蜜薯肉。',
    colors: ['#9F1239', '#F59E0B', '#FDE68A'],
    p0: ['peel', '紫红薄薯皮', '从泥土里挖出的保护皮', '长在地下泥土里，外皮呈紫红或浅褐，带着天然土纹与细根印。', '烤熟或蒸熟后趁热一撕就能轻松剥掉，洗净刷干净也可以吃。'],
    p1: ['flesh', '金黄蜜薯肉', '香甜软糯的天然好主食', '切开呈鲜亮橙黄色，烤熟后淀粉转化为麦芽糖，香甜流蜜！', '富含 β-胡萝卜素、钾和复合碳水化合物，是极佳的粗粮好主食。'],
    p2: ['fiber', '细腻膳食纤维', '帮助小肚肚顺畅的丝缕', '薯肉中细腻的植物纤维能促进肠道蠕动，增强饱腹感。', '用一小块蒸红薯替代部分精白米面，营养更均衡！'],
    nutrition: ['地下长大的香甜全营养粗粮', '蒸红薯或烤蜜薯是极好的儿童健康主食，搭配牛奶和鸡蛋就是满分早餐！', 'β-胡萝卜素 + 膳食纤维 + 钾', '优质粗粮 · 香甜软糯'],
    en: ['Sweet Potato', '/swiːt pəˈteɪ.toʊ/', 'This sweet potato grew underground! Slice it open to see golden-orange flesh rich in fiber.'],
    yue: ['番薯 / 红薯', 'faan1 syu4', '埋喺泥土下面长大嘅香甜番薯，切开系金黄色，富含膳食纤维！'],
    teochew: ['番薯', 'huang1 ju5', '埋在涂下长大个香甜番薯，烀熟烤熟又香又甜！'],
  },
  {
    id: 'ginger',
    name: '生姜',
    pinyin: 'shēng jiāng',
    categoryId: 'ingredient',
    categoryLabel: '食材蔬菜',
    valueTabTitle: '生活常识',
    aliases: ['生姜', '姜', '老姜', 'ginger'],
    canSplit: true,
    lookAndFeel: '形状像胖乎乎小手掌、带节纹浅褐外皮、闻起来辛香微辣的厨房调味根茎。',
    colors: ['#A16207', '#FDE047', '#FEF08A'],
    p0: ['peel', '浅褐节纹姜皮', '像小鹿角分叉的地下茎', '生姜其实是植物的地下块茎而非根，表面有一圈圈清晰的节痕。', '做菜时洗净去皮切片，放几片在鱼汤肉汤里能去腥增香。'],
    p1: ['flesh', '淡黄纤维姜肉', '自带温暖辣味的淡黄肉质', '切开呈柔和淡黄色，能看到清晰的植物纤维脉络与淡淡清香。', '含有天然姜辣素，冬天淋雨着凉时大人常煮温热的红糖姜茶暖身。'],
    p2: ['oil', '清香姜精油', '厨房去腥提香小帮手', '切开瞬间释放的独特辛香气味来自姜烯与挥发油。', '小朋友不用直接生吃辣辣的姜片，认识它在厨房里的神奇作用就好！'],
    nutrition: ['厨房里的去腥提香小能手', '虽然姜片辣辣的，但炖鸡汤、蒸鱼放两片生姜，整道菜立刻香喷喷！', '姜辣素 + 芳香挥发油', '厨房调味 · 去腥暖身'],
    en: ['Ginger', '/ˈdʒɪn.dʒər/', 'Ginger is a bumpy underground stem used in kitchens for its warm, zesty aroma!'],
    yue: ['生姜', 'sang1 goeng1', '形状似小手掌嘅生姜，煲鱼汤放两片可以去腥提香！'],
    teochew: ['姜', 'giên1', '厨房炊鱼煲汤放两片姜，立刻香喷喷不腥！'],
  },
  {
    id: 'croissant',
    name: '牛角包',
    pinyin: 'niú jiǎo bāo',
    categoryId: 'bakery',
    categoryLabel: '烘焙美食',
    valueTabTitle: '食用价值',
    aliases: ['牛角包', '可颂', '面包', 'croissant'],
    canSplit: true,
    lookAndFeel: '金黄酥脆、形似弯弯小牛角、切开里面像蜂窝一样层层蓬松的法式起酥面包。',
    colors: ['#B45309', '#FDE68A', '#F59E0B'],
    p0: ['crust', '金黄起酥外皮', '咬一口咔嚓掉渣的脆皮', '烘烤后表面刷蛋液形成诱人琥珀金黄色，薄如蝉翼的酥皮层层叠起。', '面粉与黄油反复折叠擀压几十层，烤出来才如此酥脆！'],
    p1: ['layers', '蜂窝千层气孔', '热空气吹出来的软蓬蓬气孔', '横切开能看到漂亮的蜂窝状大大小小气孔，外酥里软充满奶香。', '烤制时黄油里的水分变成水蒸气把面层顶开，形成神奇的千层结构！'],
    p2: ['butter', '小麦与黄油能量', '早餐里的香脆碳水能量', '提供碳水化合物能量，但因为黄油含量较高，偶尔当早餐搭配牛奶和水果最均衡。', '吃酥皮面包记得拿小盘子接住酥渣，吃完擦擦小手和小嘴！'],
    nutrition: ['外酥里软的千层早餐小月亮', '牛角包黄油香气浓、热量较高，配一杯纯牛奶、一颗水煮蛋和水果更均衡！', '碳水能量 + 烘烤层叠工艺', '偶尔解馋 · 搭配蔬果牛奶'],
    en: ['Croissant', '/krwɑːˈsɑːnt/', 'A flaky golden crescent pastry! Slice it open to see dozens of airy honeycomb layers inside.'],
    yue: ['牛角包 / 可颂', 'ngau4 gok3 baau1', '金黄酥脆嘅牛角包，切开入面有好似蜂窝咁蓬松嘅千层气孔！'],
    teochew: ['牛角包', 'ghu5 gag4 bao1', '烤到金黄香脆个牛角包，切开里面一层一层好松软！'],
  },
  {
    id: 'carrot_cake',
    name: '胡萝卜蛋糕',
    pinyin: 'hú luó bo dàn gāo',
    categoryId: 'bakery',
    categoryLabel: '烘焙美食',
    valueTabTitle: '食用价值',
    aliases: ['胡萝卜蛋糕', '蛋糕', 'carrot cake'],
    canSplit: false,
    lookAndFeel: '松软湿润、藏着细碎胡萝卜丝和坚果碎、顶上覆着奶酪霜的经典点心。',
    colors: ['#FFFBEB', '#D97706', '#EA580C'],
    p0: ['frosting', '奶酪顶霜', '洁白绵密的奶油奶酪盖子', '覆盖在蛋糕顶部的乳白微酸奶酪霜，中和甜味让口感更柔滑。', '甜点含添加糖，一次分享一小块最爱护牙齿和身体。'],
    p1: ['sponge', '松软蛋糕体', '鸡蛋与面粉烤出的蓬松海绵', '由面粉、鸡蛋、植物油烤制成温暖棕黄色，里面藏满细小气孔。', '烘焙时小苏打/泡打粉放出微气泡，让蛋糕蓬松柔软。'],
    p2: ['carrot', '胡萝卜与坚果粒', '藏在蛋糕里的蔬菜小惊喜', '烤熟的细胡萝卜丝自带自然清甜，还常加入核桃碎增加香脆口感！', '吃完甜蛋糕记得漱口或晚上认真刷牙保护牙釉质哦！'],
    nutrition: ['藏着胡萝卜小惊喜的节日点心', '把甜蛋糕留给开心分享的时刻，吃一小块后喝口白开水漱漱口保护小牙齿！', '蔬菜烘烤创意 + 适量享甜', '小块分享 · 吃完漱口'],
    en: ['Carrot Cake', '/ˈkær.ət keɪk/', 'A moist spiced cake baked with sweet shredded carrots and topped with creamy frosting!'],
    yue: ['胡萝卜蛋糕', 'wu4 lo4 baak6 daan6 gou1', '松软香甜嘅胡萝卜蛋糕，食完一小块记得饮啖清水漱口保护牙齿！'],
    teochew: ['胡萝卜蛋糕', 'ou5 lo5 bag8 dang6 go1', '松松软软个胡萝卜蛋糕，食一小块记得漱口护齿！'],
  },
  {
    id: 'strawberry_cake',
    name: '草莓蛋糕',
    pinyin: 'cǎo méi dàn gāo',
    categoryId: 'bakery',
    categoryLabel: '烘焙美食',
    valueTabTitle: '食用价值',
    aliases: ['草莓蛋糕', '巧克力蛋糕', '生日蛋糕', 'cake'],
    canSplit: false,
    lookAndFeel: '点缀鲜红草莓、浓郁巧克力淋面与松软蛋糕胚的甜蜜生日点心。',
    colors: ['#DC2626', '#451A0A', '#FEF3C7'],
    p0: ['berry', '鲜红草莓点缀', '顶上红彤彤的水果宝石', '新鲜草莓自带清甜酸香和维生素 C，让甜点更清爽诱人。', '草莓表面一粒粒小黄点其实是草莓真正的瘦果种子哦！'],
    p1: ['chocolate', '可可巧克力层', '由可可豆制成的浓郁香甜层', '深褐色丝滑巧克力来自热带可可树的种子，香气浓郁。', '儿童不宜过晚吃太多巧克力，避免可可碱影响睡眠。'],
    p2: ['cream', '奶油夹心与胚体', '松软香甜的分享点心', '生日聚会大家一起分享一小块，学会控制甜食不过量。', '吃完奶油巧克力后一定要认真刷牙，不给牙菌斑留糖分！'],
    nutrition: ['生日分享的甜蜜点心，控制份量护牙齿', '和家人朋友分享一小块，吃完喝水漱口，晚上认真刷牙两分钟！', '适量控糖 + 分享快乐', '小份浅尝 · 睡前不吃糖'],
    en: ['Strawberry Cake', '/ˈstrɔː.bər.i keɪk/', 'A festive chocolate cake topped with fresh red strawberries—remember to brush after treats!'],
    yue: ['草莓巧克力蛋糕', 'cou2 mui4 daan6 gou1', '顶上放住鲜红草莓嘅巧克力蛋糕，同屋企人分享一小块最开心！'],
    teochew: ['草莓蛋糕', 'cao2 moi5 dang6 go1', '顶头摆着红红草莓个巧克力蛋糕，分享一小块记得刷齿！'],
  },
  {
    id: 'tea_set',
    name: '中式茶具',
    pinyin: 'zhōng shì chá jù',
    categoryId: 'life',
    categoryLabel: '生活与身体',
    valueTabTitle: '生活礼仪',
    aliases: ['茶具', '茶壶', '工夫茶', '茶杯', 'tea'],
    canSplit: false,
    lookAndFeel: '由茶壶、壶嘴、壶盖与茶杯组成的传统陶瓷器物，也是潮汕工夫茶文化的核心器皿！',
    colors: ['#475569', '#94A3B8', '#CBD5E1'],
    p0: ['teapot', '圆润陶瓷茶壶', '泡出清香茶汤的小肚子', '陶瓷经过高温窑烧致密保温，壶盖上常留有一个极小的透气孔！', '物理小原理：按住壶盖小气孔，大气压强就会让茶水暂时停流哦！'],
    p1: ['spout', '弯曲茶壶嘴', '稳稳倒出茶水的弧形通道', '壶嘴与壶口高度齐平（连通器原理），倒茶时水流顺滑不乱溅。', '端茶壶时要注意防烫，小朋友帮长辈端温茶要用双手稳稳托住！'],
    p2: ['teacup', '精巧品茗杯', '双手奉茶的传统礼仪', '小巧温润的陶瓷茶杯；在潮汕等地区，客人来家里都会先泡上一杯热茶。', '学礼仪：给爷爷奶奶奉茶时双手递上，说一声“请喝茶”！'],
    nutrition: ['认识连通器物理与传统奉茶礼仪', '茶具不仅藏着大气压强和连通器科学，也是中华待客礼仪的温暖载体（儿童日常以喝白开水为主）。', '大气压强 + 连通器原理', '双手奉茶 · 防烫安全'],
    en: ['Tea Set', '/tiː set/', 'A traditional ceramic teapot and cups! Notice the tiny air hole on the lid that lets tea pour smoothly.'],
    yue: ['茶具', 'caa4 geoi6', '传统陶瓷茶壶同茶杯，双手奉茶俾长辈系好有礼貌嘅好习惯！'],
    teochew: ['茶具（工夫茶）', 'dê5 gu6', '潮汕工夫茶最讲究个茶壶同茶杯，双手请阿公阿嬷食茶！'],
  },
  {
    id: 'pocket_watch',
    name: '复古怀表',
    pinyin: 'fù gǔ huái biǎo',
    categoryId: 'life',
    categoryLabel: '生活与身体',
    valueTabTitle: '时间认知',
    aliases: ['怀表', '手表', '时钟', '时间', 'watch', 'clock'],
    canSplit: false,
    lookAndFeel: '装在精致金属外壳里、带 12 个刻度与旋转指针的经典机械计时器。',
    colors: ['#D97706', '#1E293B', '#B45309'],
    p0: ['dial', '12 小时表盘', '把一天分成清晰格子的小圆盘', '表盘一圈均匀分布 12 个数字大格和 60 个分钟小格，帮我们读懂时间。', '早上起床、中午吃饭、晚上睡觉，认识表盘就能做守时小达人！'],
    p1: ['hands', '时针与分针', '一短一长赛跑的小指针', '短胖的是时针（每走 1 大格是 1 小时），细长的是分针（走 1 整圈是 60 分钟）。', '小窍门：分针跑完一整圈，时针才稳稳走完 1 大格哦！'],
    p2: ['case', '金属保护表壳', '守护精密小齿轮的外壳', '坚固金属壳保护里面几十个像蚂蚁一样精密啮合的金属小齿轮。', '拧动顶部表冠就能上发条或校对时间，感受机械工程之美！'],
    nutrition: ['看懂表盘刻度，学会珍惜时间', '先认准短时针和长分针，学会看整点和半点，养成规律作息的好习惯！', '1 小时 = 60 分钟', '短看时 · 长看分'],
    en: ['Pocket Watch', '/ˈpɒk.ɪt wɒtʃ/', 'A classic golden pocket watch! The short hand counts hours and the long hand counts minutes.'],
    yue: ['怀表', 'waai4 biu1', '精致嘅复古金属怀表，短针睇几点、长针睇几多分，学识守时！'],
    teochew: ['怀表 / 时表', 'si5 biê2', '精致个金属表，短针看几点、长针看几分，学识看时间！'],
  },
  {
    id: 'wooden_bowl',
    name: '天然木碗',
    pinyin: 'tiān rán mù wǎn',
    categoryId: 'life',
    categoryLabel: '生活与身体',
    valueTabTitle: '生活常识',
    aliases: ['木碗', '碗', '餐具', 'bowl'],
    canSplit: false,
    lookAndFeel: '由整块天然原木车削打磨而成的温润餐具，表面保留着大树生长的年轮木纹。',
    colors: ['#92400E', '#B45309', '#78350F'],
    p0: ['rim', '圆润碗口', '细细打磨不扎手的碗边', '经过细砂纸层层打磨光滑圆润，捧在手里轻巧又不怕摔碎。', '吃饭时一只手稳稳扶住碗边，另一只手拿勺子或筷子！'],
    p1: ['grain', '天然树年轮纹', '大树写下的岁月日记', '碗壁上一圈圈深浅交错的自然弧线，正是树木春夏秋冬生长留下的年轮！', '每一只天然木碗的纹路都是全世界独一无二的。'],
    p2: ['base', '平稳碗底', '隔热不烫手的小底托', '木头是热的不良导体，装热粥热汤时比不锈钢碗更不容易烫到小手！', '木质餐具洗完要擦干通风，不要泡在水里或放进微波炉哦。'],
    nutrition: ['轻巧隔热、带着大树年轮的生活器物', '通过木碗认识树木年轮和“导热慢不烫手”的材料科学小常识！', '热的不良导体 + 年轮纹理', '防摔轻巧 · 洗后擦干'],
    en: ['Wooden Bowl', '/ˈwʊd.ən boʊl/', 'A smooth bowl carved from real wood—look closely at the natural growth rings of the tree!'],
    yue: ['木碗', 'muk6 wun2', '用天然原木打磨而成嘅木碗，隔热唔易烫手，上面仲见到大树年轮！'],
    teochew: ['木碗', 'bhag8 uan2', '天然原木做个碗，轻巧不怕摔，捧热粥也不易烫手！'],
  },
  {
    id: 'wrench',
    name: '棘轮扳手',
    pinyin: 'jí lún bān shǒu',
    categoryId: 'life',
    categoryLabel: '生活与身体',
    valueTabTitle: '机械原理',
    aliases: ['扳手', '工具', '螺丝', 'wrench'],
    canSplit: false,
    lookAndFeel: '由坚硬合金钢打造的日常维修工具，握住长手柄就能轻松拧紧或松开螺母。',
    colors: ['#64748B', '#94A3B8', '#334155'],
    p0: ['head', '棘轮咬合头', '咔哒咔哒只朝一个方向发力', '圆头内部藏着巧妙的单向棘轮齿轮，往回拉时只响不倒转，狭窄地方也能轻松拧螺丝！', '维修自行车、安装桌椅时经常能见到它的身影。'],
    p1: ['handle', '省力长手柄', '藏着阿基米德杠杆原理的秘密', '手柄越长，拧同一个螺母时手需要花的力气就越小，这就是经典的杠杆原理！', '金属工具比较沉，小朋友只能在大人陪伴下安全观察，不要拿来挥舞玩耍。'],
    p2: ['lever', '方向切换拨片', '顺时针拧紧、逆时针松开', '拨动小开关就能切换发力方向：记住口诀“右紧左松”（顺时针拧紧，逆时针拧松）！', '理解简单机械（杠杆与棘轮）是 6–10 岁 STEM 启蒙的超棒起点。'],
    nutrition: ['藏在工具箱里的杠杆与棘轮科学', '通过一把真实的金属扳手，轻松懂“杠杆越长越省力”和“顺紧逆松”的机械常识！', '杠杆省力 + 单向棘轮结构', 'STEM 机械启蒙 · 安全使用'],
    en: ['Ratchet Wrench', '/ˈrætʃ.ɪt rentʃ/', 'A shiny steel wrench! Its long handle uses the lever principle to turn bolts with less effort.'],
    yue: ['棘轮扳手', 'baan1 sau2', '坚硬金属做嘅工具扳手，手柄越长拧螺丝越省力，就系杠杆原理！'],
    teochew: ['扳手', 'bang1 ciu2', '钢做个工具扳手，柄越长拧螺丝越省力，勿乱拿来玩！'],
  },
];

function buildFromSeed(s: ScanItemSeed): DailyItemDefinition {
  const mkPart = (p: [string, string, string, string, string], color: string) => ({
    id: p[0],
    color,
    content: {
      toddler: {
        name: p[1],
        nickname: p[2],
        structure: p[3],
        nutrition: p[4],
        funFact: `这是 100% 棚拍照片扫描的真实${s.name}，双指放大可以观察每一处细节！`,
        narration: `这是${s.name}的${p[1]}，${p[2]}！${p[3]}`,
      },
      explorer: {
        name: p[1],
        nickname: p[2],
        structure: p[3],
        nutrition: p[4],
        funFact: `模型取自 Poly Haven CC0 真实棚拍照片扫描库，保留了真实世界的纹理和光影。`,
        narration: `${p[1]}就像${p[2]}，${p[3]}${p[4]}`,
      },
      scientist: {
        name: p[1],
        nickname: p[2],
        structure: p[3],
        nutrition: p[4],
        funFact: `经多视角摄影测量（Photogrammetry）重建，完整还原真实物体表面微结构。`,
        narration: `观察真实扫描模型的${p[1]}：${p[3]}${p[4]}`,
      },
    },
  });

  const action0 = s.canSplit ? `切开看${s.name}里面` : `近距离观察${s.p1[1]}`;
  const action1 = s.canSplit ? `聚焦${s.p2[1]}` : `认识${s.p2[1]}`;
  const action2 = s.canSplit ? `合上/再切开${s.name}` : `回到整体外观`;

  return {
    id: s.id,
    name: s.name,
    categoryId: s.categoryId,
    category: s.categoryLabel,
    aliases: s.aliases,
    valueTabTitle: s.valueTabTitle,
    stages: [
      {
        id: 'whole',
        shortName: '认识外观',
        instruction: {
          toddler: { title: s.name, actionLabel: action0, hint: `转一转、拉近看真实的${s.name}，再点下面按钮继续探索！`, tvHint: '方向键旋转观察，确认键推进。', narration: `${s.name}！这是${s.name}。${s.lookAndFeel}` },
          explorer: { title: s.name, actionLabel: action0, hint: `观察 100% 照片扫描的真实${s.name}细节，点击按钮深入探索内部。`, tvHint: '方向键旋转观察，确认键推进。', narration: `${s.name}！我们先仔细观察这件真实照片扫描的${s.name}。` },
          scientist: { title: s.name, actionLabel: action0, hint: `多角度观察摄影测量级真实模型，点击进入下一步结构解析。`, tvHint: '方向键旋转，确认键推进。', narration: `${s.name}，基于真实棚拍摄影测量三维重建。先认识外形特征，再展开结构解析。` },
        },
      },
      {
        id: 'inside',
        shortName: s.canSplit ? '切开剖面' : s.p1[1].slice(0, 4),
        instruction: {
          toddler: { title: `认识${s.p1[1]}`, actionLabel: action1, hint: `${s.p1[1]}露出来啦，点一点听讲解！`, tvHint: '确认键继续探索。', narration: `哇，看到${s.p1[1]}啦！${s.p1[3]}` },
          explorer: { title: `${s.canSplit ? '剖开观察' : '探索'}${s.p1[1]}`, actionLabel: action1, hint: `观察真实的${s.p1[1]}，点击继续聚焦${s.p2[1]}。`, tvHint: '确认键继续。', narration: `看看真实的${s.p1[1]}，${s.p1[3]}` },
          scientist: { title: `结构解析：${s.p1[1]}`, actionLabel: action1, hint: `保留真实扫描外貌进行剖面/特写观察，点击聚焦${s.p2[1]}。`, tvHint: '确认键聚焦核心。', narration: `现在聚焦${s.name}的${s.p1[1]}：${s.p1[3]}` },
        },
      },
      {
        id: 'core',
        shortName: `探秘${s.p2[1].slice(0, 3)}`,
        instruction: {
          toddler: { title: `认识${s.p2[1]}啦`, actionLabel: action2, hint: `可以点不同部位或切换英语、粤语、潮汕话跟读！`, tvHint: '左右键切换部位。', narration: `这就是${s.name}的${s.p2[1]}！${s.nutrition[0]}` },
          explorer: { title: `${s.name}构成与知识全览`, actionLabel: action2, hint: `点击各部位或切到「${s.valueTabTitle}」和「趣味问答」巩固知识。`, tvHint: '左右键切换部位，X 键透视。', narration: `我们完整认识了${s.name}的构成，快去看看它的${s.valueTabTitle}吧！` },
          scientist: { title: `${s.name}结构与科学总结`, actionLabel: action2, hint: `可自由开合剖面、开启半透明透视或切换多语言词汇学习。`, tvHint: '左右键切换部位，X 键透视。', narration: `已完成${s.name}的三维结构探索，欢迎结合多语言词卡与问答巩固认知。` },
        },
      },
    ],
    parts: [mkPart(s.p0, s.colors[0]), mkPart(s.p1, s.colors[1]), mkPart(s.p2, s.colors[2])],
    nutrition: {
      toddler: {
        headline: s.nutrition[0],
        dailyTip: s.nutrition[1],
        highlights: [
          { title: '核心特点', value: s.nutrition[2], detail: s.p1[4] },
          { title: '日常小贴士', value: s.nutrition[3], detail: s.nutrition[1] },
        ],
      },
      explorer: {
        headline: s.nutrition[0],
        dailyTip: s.nutrition[1],
        highlights: [
          { title: '关键亮点', value: s.nutrition[2], detail: s.p1[4] },
          { title: '生活指南', value: s.nutrition[3], detail: s.nutrition[1] },
        ],
      },
      scientist: {
        headline: s.nutrition[0],
        dailyTip: s.nutrition[1],
        highlights: [
          { title: '科学要点', value: s.nutrition[2], detail: s.p1[4] },
          { title: '实用原则', value: s.nutrition[3], detail: s.nutrition[1] },
        ],
      },
    },
    quizzes: {
      toddler: [
        { question: `我们今天认识的这件东西叫什么名字呀？`, options: [s.name, '大轮船', '雨靴'], correctIndex: 0, explanation: `答对啦！它叫${s.name}！` },
      ],
      explorer: [
        { question: `关于${s.name}，下面哪一项特点是对的？`, options: [s.nutrition[2], '只能长在海底', '完全不能碰'], correctIndex: 0, explanation: `真棒！${s.name}的特点就是${s.nutrition[2]}！` },
      ],
      scientist: [
        { question: `下列哪项准确描述了${s.name}的核心亮点？`, options: [s.nutrition[2], '不含任何水分或结构', '只能用显微镜看到'], correctIndex: 0, explanation: `完全正确！${s.name}以${s.nutrition[2]}为显著特征。` },
      ],
    },
  };
}

export const REAL_SCAN_ITEMS: DailyItemDefinition[] = SEEDS.map(buildFromSeed);

export const REAL_SCAN_ZH_INTROS = Object.fromEntries(
  SEEDS.map((s) => [
    s.id,
    {
      word: s.name,
      phonetic: s.pinyin,
      lookAndFeel: s.lookAndFeel,
      introByAge: {
        toddler: `${s.name}！这是${s.name}。${s.lookAndFeel}`,
        explorer: `${s.name}！我们先记住它的名字，仔细观察这件真实的${s.name}，再一起探索它的构成！`,
        scientist: `${s.name}，日常生活常见实物。先观察摄影测量级实拍外观，再深入认识内部结构与科学原理。`,
      },
    },
  ])
);

export const REAL_SCAN_LEXICON: Record<
  Exclude<RealScanItemId, 'apple'>,
  {
    item: Record<Exclude<LanguageId, 'zh'>, WordTranslation>;
    parts: Record<string, Record<Exclude<LanguageId, 'zh'>, WordTranslation>>;
  }
> = Object.fromEntries(
  SEEDS.map((s) => [
    s.id,
    {
      item: {
        en: { word: s.en[0], phonetic: s.en[1], sentence: s.en[2] },
        yue: { word: s.yue[0], phonetic: s.yue[1], sentence: s.yue[2] },
        teochew: { word: s.teochew[0], phonetic: s.teochew[1], sentence: s.teochew[2] },
      },
      parts: {
        [s.p0[0]]: {
          en: { word: `${s.en[0]} Outer`, phonetic: s.en[1], sentence: `${s.en[0]}: ${s.en[2]}` },
          yue: { word: s.p0[1], phonetic: s.yue[1], sentence: s.p0[3] },
          teochew: { word: s.p0[1], phonetic: s.teochew[1], sentence: s.p0[3] },
        },
        [s.p1[0]]: {
          en: { word: `${s.en[0]} Inside`, phonetic: s.en[1], sentence: `${s.en[0]}: ${s.en[2]}` },
          yue: { word: s.p1[1], phonetic: s.yue[1], sentence: s.p1[3] },
          teochew: { word: s.p1[1], phonetic: s.teochew[1], sentence: s.p1[3] },
        },
        [s.p2[0]]: {
          en: { word: `${s.en[0]} Core`, phonetic: s.en[1], sentence: `${s.en[0]}: ${s.en[2]}` },
          yue: { word: s.p2[1], phonetic: s.yue[1], sentence: s.p2[3] },
          teochew: { word: s.p2[1], phonetic: s.teochew[1], sentence: s.p2[3] },
        },
      },
    },
  ])
) as Record<
  Exclude<RealScanItemId, 'apple'>,
  {
    item: Record<Exclude<LanguageId, 'zh'>, WordTranslation>;
    parts: Record<string, Record<Exclude<LanguageId, 'zh'>, WordTranslation>>;
  }
>;
