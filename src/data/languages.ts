import type { ItemId } from './itemsCatalog.ts';
import { REAL_SCAN_LEXICON, REAL_SCAN_ZH_INTROS } from './realScanItems.ts';

export type LanguageId = 'zh' | 'en' | 'yue' | 'teochew';

export interface LanguageProfile {
  id: LanguageId;
  label: string;
  shortLabel: string;
  description: string;
  supportsAutoNeuralTTS: boolean;
  supportsParentRecord?: boolean;
}

export interface WordTranslation {
  word: string;
  phonetic: string;
  sentence: string;
}

export const LANGUAGES: LanguageProfile[] = [
  {
    id: 'zh',
    label: '普通话',
    shortLabel: '普通话',
    description: '2-10岁分龄卡通自然神经童声讲解',
    supportsAutoNeuralTTS: true,
  },
  {
    id: 'en',
    label: 'English 英语',
    shortLabel: 'EN',
    description: '美式卡通童声（Ana）双语词汇与自然句式启蒙',
    supportsAutoNeuralTTS: true,
  },
  {
    id: 'yue',
    label: '粤语（广东话）',
    shortLabel: '粤语',
    description: '地道自然粤语早教女声（晓曼）讲解',
    supportsAutoNeuralTTS: true,
  },
  {
    id: 'teochew',
    label: '潮汕话（CSY 神经语音）',
    shortLabel: '潮汕话',
    description: '开源 CSY-Teochew-TTS 离线潮汕话神经语音合成 + 潮拼对照，支持家长覆盖录制家庭原声',
    supportsAutoNeuralTTS: true,
    supportsParentRecord: true,
  },
];

/** 10 大日常实物的普通话规范名称、带声调拼音与分龄初识开场句（确保先认名、再看构成） */
export const ZH_ITEM_INTROS: Record<
  ItemId,
  {
    word: string;
    phonetic: string;
    lookAndFeel: string;
    introByAge: Record<'toddler' | 'explorer' | 'scientist', string>;
  }
> = {
  egg: {
    word: '鸡蛋',
    phonetic: 'jī dàn',
    lookAndFeel: '一头圆润、一头微尖的卵形日常食物，敲开剥壳后里面藏着蛋白和蛋黄。',
    introByAge: {
      toddler: '鸡蛋！这是鸡蛋。圆滚滚滑溜溜的鸡蛋，快来轻轻敲一敲，看看里面藏着什么吧！',
      explorer: '鸡蛋！今天我们先认识鸡蛋。它一头圆钝、一头微尖，接下来亲手敲裂剥壳，一起探索它的内部构成！',
      scientist: '鸡蛋，日常最常见的鸟卵食物。我们先记住它的名称与天然拱形外观，再逐层解剖它的七大生物结构。',
    },
  },
  apple: {
    word: '苹果',
    phonetic: 'píng guǒ',
    lookAndFeel: '红黄条纹相间、清脆多汁的常见水果，横切开正中间藏着一颗五角星果心。',
    introByAge: {
      toddler: '苹果！这是红彤彤的大苹果。香香脆脆的苹果，快来切开看看里面藏着什么小星星吧！',
      explorer: '苹果！我们先认识这颗真实照片扫描的红苹果，看看它的果皮与果柄，再横切寻找藏在中间的五角星！',
      scientist: '苹果，蔷薇科假果代表水果。先观察实拍表皮果点与果蜡，再水平横切了解花托果肉与五心皮果心。',
    },
  },
  orange: {
    word: '橘子',
    phonetic: 'jú zi',
    lookAndFeel: '扁圆鲜橙、表皮布满清香油胞、剥开后一瓣瓣像小月亮的水果。',
    introByAge: {
      toddler: '橘子！这是香喷喷的大橘子。快来揪开小绿帽，一瓣一瓣剥开橘子皮吧！',
      explorer: '橘子！我们先认识橘子的名称和油胞外形，再亲手抠果蒂、剥橘皮，认识橘络与汁胞。',
      scientist: '橘子，柑橘属典型柑果。先认识整体扁圆形态与油胞表皮，再逐层剥离认识中果皮、维管束橘络与汁胞。',
    },
  },
  walnut: {
    word: '核桃',
    phonetic: 'hé tao',
    lookAndFeel: '外表皱褶坚硬如木头铠甲、夹开后里面藏着形似小大脑的香脆坚果。',
    introByAge: {
      toddler: '核桃！这是硬邦邦的小核桃。不能用小牙咬哦，请核桃夹帮它打开吧！',
      explorer: '核桃！我们先认识这颗木质硬壳坚果，再沿着天然合缝线夹开，探索分心木与大脑形核桃仁。',
      scientist: '核桃，胡桃科高油脂木质核果。先认识其高强度内果皮外壳，再沿合缝解理面剖开观察分心木与折叠子叶。',
    },
  },
  tooth: {
    word: '牙齿',
    phonetic: 'yá chǐ',
    lookAndFeel: '每天帮我们咀嚼食物的洁白小卫士，大磨牙顶上有咬合窝沟、下面有稳固双牙根。',
    introByAge: {
      toddler: '牙齿！这是我们的大磨牙。每天早晚认真刷刷牙，再看看牙齿里面藏着什么秘密吧！',
      explorer: '牙齿！今天我们先认识一颗真实的大磨牙，先帮它刷掉窝沟里的牙菌斑，再切开认识牙釉质和牙髓神经。',
      scientist: '牙齿，人体最坚硬的咀嚼器官。先认识磨牙外观与咬合面窝沟，再通过洁牙与纵切解剖掌握牙体三层结构。',
    },
  },
  ...(REAL_SCAN_ZH_INTROS as Record<Exclude<ItemId, 'egg' | 'apple' | 'orange' | 'walnut' | 'tooth'>, {
    word: string;
    phonetic: string;
    lookAndFeel: string;
    introByAge: Record<'toddler' | 'explorer' | 'scientist', string>;
  }>),
};

/** 五大日常实物 × 各解剖部位的多语言词汇与亲子跟读句（英语 / 粤语 / 潮汕话） */
export const MULTILINGUAL_LEXICON: Record<
  ItemId,
  {
    item: Record<Exclude<LanguageId, 'zh'>, WordTranslation>;
    parts: Record<string, Record<Exclude<LanguageId, 'zh'>, WordTranslation>>;
  }
> = {
  egg: {
    item: {
      en: {
        word: 'Egg',
        phonetic: '/eɡ/',
        sentence: 'This is a real egg! Tap the shell to crack it, peel it step by step, and discover the golden yolk inside.',
      },
      yue: {
        word: '鸡蛋',
        phonetic: 'gai1 daan2',
        sentence: '呢只系一只好似真嘅鸡蛋！轻轻敲裂个蛋壳，一片一片剥开，睇下入面圆碌碌嘅蛋黄啦！',
      },
      teochew: {
        word: '鸡卵',
        phonetic: 'goi1 neng6',
        sentence: '只粒是鸡卵！轻轻敲破卵壳，剥开就会睇见白白个卵白同黄黄个卵仁啦。',
      },
    },
    parts: {
      shell: {
        en: { word: 'Eggshell', phonetic: '/ˈeɡ.ʃel/', sentence: 'The hard eggshell protects the egg like a tiny helmet, with thousands of invisible air pores.' },
        yue: { word: '蛋壳', phonetic: 'daan2 hok3', sentence: '蛋壳硬邦邦，好似安全头盔咁保护住入面嘅蛋白同蛋黄，表面仲有好多呼吸小气孔。' },
        teochew: { word: '卵壳', phonetic: 'neng6 kag4', sentence: '硬硬个卵壳保护里面个卵肉，剥干净正好吃。' },
      },
      airCell: {
        en: { word: 'Air Cell', phonetic: '/eər sel/', sentence: 'The air cell hides at the wider end of the egg. A smaller air cell means a fresher egg!' },
        yue: { word: '气室', phonetic: 'hei3 sat1', sentence: '鸡蛋圆啲嗰头有个气室装住空气，气室越细就代表鸡蛋越新鲜。' },
        teochew: { word: '卵气空', phonetic: 'neng6 kui3 kang1', sentence: '鸡卵圆圆许头有个小空气洞，越细就越新鲜。' },
      },
      membrane: {
        en: { word: 'Membrane', phonetic: '/ˈmem.breɪn/', sentence: 'A thin white membrane wraps the egg white and helps keep germs outside.' },
        yue: { word: '蛋壳膜', phonetic: 'daan2 hok3 mok6', sentence: '贴住蛋壳入面有一层薄薄嘅白衣叫蛋壳膜，帮手挡住细菌。' },
        teochew: { word: '卵膜', phonetic: 'neng6 moh8', sentence: '贴在卵壳里面许层白白薄薄个衣，剥开就能看见卵白。' },
      },
      albumen: {
        en: { word: 'Egg White', phonetic: '/eɡ waɪt/', sentence: 'The bouncy egg white is rich in protein to help kids grow tall and strong!' },
        yue: { word: '蛋白', phonetic: 'daan2 baak6', sentence: '白白滑滑嘅蛋白有好多优质蛋白质，食咗可以帮小朋友长高长肌肉！' },
        teochew: { word: '卵白', phonetic: 'neng6 bêh8', sentence: '白白嫩嫩个卵白好有营养，食了会生高大力。' },
      },
      chalaza: {
        en: { word: 'Chalaza', phonetic: '/kəˈleɪ.zə/', sentence: 'Two twisted white ropes hold the yolk safely in the very center of the egg.' },
        yue: { word: '系带', phonetic: 'hai6 daai3', sentence: '蛋黄两边有两条扭埋一齐嘅小白绳叫系带，稳稳挂住蛋黄唔会撞烂。' },
        teochew: { word: '卵带', phonetic: 'neng6 dua3', sentence: '拉住卵仁在正中个两条白白细丝，也是卵白做个，可以食。' },
      },
      yolk: {
        en: { word: 'Egg Yolk', phonetic: '/eɡ joʊk/', sentence: 'The sunny golden yolk is packed with vitamins and nutrients for your eyes and brain!' },
        yue: { word: '蛋黄', phonetic: 'daan2 wong4', sentence: '中间圆圆黄澄澄好似小太阳嘅系蛋黄，里面有好多营养帮眼睛亮晶晶、脑袋更聪明！' },
        teochew: { word: '卵仁', phonetic: 'neng6 rin5', sentence: '正中圆圆黄黄个就是卵仁，食了目睭亮亮、头壳聪明！' },
      },
      germinalDisc: {
        en: { word: 'Germinal Disc', phonetic: '/ˈdʒɜːr.mɪ.nəl dɪsk/', sentence: 'Look closely at the tiny white dot on top of the yolk. That is the germinal disc.' },
        yue: { word: '胚盘', phonetic: 'pui1 pun4', sentence: '蛋黄顶上有一粒细细圆圆嘅小白点叫胚盘，平时超市买嘅鸡蛋系专门食嚟补充营养嘅。' },
        teochew: { word: '卵眼', phonetic: 'neng6 ngang2', sentence: '卵仁顶头许粒细细个白点，就是胚盘。' },
      },
    },
  },

  orange: {
    item: {
      en: {
        word: 'Orange',
        phonetic: '/ˈɔːr.ɪndʒ/',
        sentence: 'Smell this sweet orange! Peel off the bumpy orange skin, see the white pith, and open the juicy segments!',
      },
      yue: {
        word: '柑桔 / 橘子',
        phonetic: 'gam1 gat1',
        sentence: '呢个系香喷喷嘅大橘子！一瓣一瓣剥开橙色橘皮，睇下入面弯弯似月亮嘅橘肉啦！',
      },
      teochew: {
        word: '潮州柑 / 橘',
        phonetic: 'gan1 / gig4',
        sentence: '只粒是香喷喷个潮州柑！剥开柑皮，里面一瓣一瓣甜甜好多汁！',
      },
    },
    parts: {
      peel: {
        en: { word: 'Orange Peel', phonetic: '/ˈɔːr.ɪndʒ piːl/', sentence: 'Tiny oil glands on the orange peel give off a fresh, sweet citrus scent when you peel it.' },
        yue: { word: '橘皮', phonetic: 'gat1 pei4', sentence: '橘子皮表面满布细细嘅油胞小点，剥开嗰阵会散发出好清新嘅香味！' },
        teochew: { word: '柑皮', phonetic: 'gan1 puê5', sentence: '柑皮顶头有好多小油点，剥开满手香喷喷，晒干还能做陈皮。' },
      },
      stem: {
        en: { word: 'Green Stem', phonetic: '/ɡriːn stem/', sentence: 'The green star-shaped stem carried water from the orange tree to help the fruit grow.' },
        yue: { word: '果蒂', phonetic: 'gwo2 dai3', sentence: '顶上绿色五角星形嘅果蒂，系橘子挂喺树上饮水长大嘅吸管。' },
        teochew: { word: '柑蒂', phonetic: 'gan1 di3', sentence: '顶头青青个柑蒂越青，说明只粒柑越新鲜！' },
      },
      pith: {
        en: { word: 'White Pith', phonetic: '/waɪt pɪθ/', sentence: 'These soft white strings are rich in healthy fiber. You can eat them together with the orange!' },
        yue: { word: '橘络', phonetic: 'gat1 lok3', sentence: '缠住橘瓣外面嘅白色细丝叫橘络，富含膳食纤维，连住橘肉一齐食好健康！' },
        teochew: { word: '柑丝 / 橘络', phonetic: 'gan1 si1', sentence: '包在柑瓣外头白白个细丝，同柑肉一齐食对肚困好！' },
      },
      segment: {
        en: { word: 'Juicy Segment', phonetic: '/ˈdʒuː.si ˈseɡ.mənt/', sentence: 'Each moon-shaped segment is bursting with tiny juice vesicles full of Vitamin C!' },
        yue: { word: '橘瓣同汁胞', phonetic: 'gat1 faan6', sentence: '每一瓣弯弯嘅橘肉都挤满一粒粒爆汁嘅维他命 C 果汁粒，酸酸甜甜好好食！' },
        teochew: { word: '柑瓣', phonetic: 'gan1 boin6', sentence: '一瓣一瓣像月娘一样，咬落去甜甜好多汁，补维生素 C！' },
      },
      seed: {
        en: { word: 'Orange Seed', phonetic: '/ˈɔːr.ɪndʒ siːd/', sentence: 'Spit out the slippery little seeds when eating, or plant one in soil to grow a tiny tree!' },
        yue: { word: '橘核 / 种子', phonetic: 'gat1 wat6', sentence: '藏喺橘瓣中间滑溜溜嘅小种子食嗰阵记得吐出嚟，种落泥土仲可以发芽！' },
        teochew: { word: '柑仁 / 籽', phonetic: 'gan1 ji2', sentence: '食柑遇到硬硬个柑籽记得吐出来，勿吞落去哦。' },
      },
    },
  },

  walnut: {
    item: {
      en: {
        word: 'Walnut',
        phonetic: '/ˈwɔːl.nʌt/',
        sentence: 'Crack the bumpy wooden walnut shell along its seam to find a crunchy kernel shaped like a tiny brain!',
      },
      yue: {
        word: '核桃 / 合桃',
        phonetic: 'hap6 tou4',
        sentence: '呢粒硬邦邦嘅系核桃！沿住中间条合缝线夹开，入面藏住好似小大脑咁嘅香脆核桃仁！',
      },
      teochew: {
        word: '核桃',
        phonetic: 'hug8 to5',
        sentence: '只粒硬硬个是核桃，用夹仔沿缝夹开，里面个核桃仁像小小个头脑！',
      },
    },
    parts: {
      huskShell: {
        en: { word: 'Hard Shell', phonetic: '/hɑːrd ʃel/', sentence: 'The thick woody shell is super strong. Always use a nutcracker, never your teeth!' },
        yue: { word: '核桃硬壳', phonetic: 'hap6 tou4 hok3', sentence: '核桃外壳好似木头盔甲咁坚硬，一定要用核桃夹开，千祈唔好用牙咬！' },
        teochew: { word: '核桃壳', phonetic: 'hug8 to5 kag4', sentence: '壳硬硬，着请大人用夹仔夹开，勿用齿去咬！' },
      },
      seam: {
        en: { word: 'Shell Seam', phonetic: '/ʃel siːm/', sentence: 'Press gently along the natural center seam to split the walnut shell cleanly in two.' },
        yue: { word: '合缝线', phonetic: 'hap6 fung6 sin3', sentence: '顺住核桃正中间呢条天然合缝线夹落去，两半硬壳就会好轻松咁裂开！' },
        teochew: { word: '壳缝', phonetic: 'kag4 pang6', sentence: '顺正中许条缝夹落去，最容易开出完整核桃仁。' },
      },
      septum: {
        en: { word: 'Divider', phonetic: '/dɪˈvaɪ.dər/', sentence: 'This thin woody wall separates the two halves of the walnut. Take it out before eating!' },
        yue: { word: '分心木', phonetic: 'fan1 sam1 muk6', sentence: '夹喺核桃仁中间薄薄嘅棕色木片叫分心木，食之前要挑干净。' },
        teochew: { word: '分心木', phonetic: 'hung1 sim1 bhag8', sentence: '夹在中间薄薄硬硬个木片，食前着捡掉。' },
      },
      skin: {
        en: { word: 'Thin Skin', phonetic: '/θɪn skɪn/', sentence: 'The light brown papery skin tastes slightly nutty and holds lots of healthy antioxidants.' },
        yue: { word: '薄种皮', phonetic: 'bok6 zung2 pei4', sentence: '包住核桃仁外面浅棕色嘅薄皮虽然有少少微涩，但藏住好多抗氧化营养。' },
        teochew: { word: '仁薄皮', phonetic: 'rin5 boh8 puê5', sentence: '核桃仁外头浅棕色薄皮好有营养，烘香了一齐食最香。' },
      },
      kernel: {
        en: { word: 'Walnut Kernel', phonetic: '/ˈwɔːl.nʌt ˈkɜːr.nəl/', sentence: 'The brain-shaped kernel is rich in healthy Omega-3 fats. Two or three walnuts a day are just right!' },
        yue: { word: '核桃仁', phonetic: 'hap6 tou4 jan4', sentence: '皱纹似小大脑嘅核桃仁含有丰富欧米伽三好油脂，每日食两三粒帮头脑更灵活！' },
        teochew: { word: '核桃仁', phonetic: 'hug8 to5 rin5', sentence: '香脆个核桃仁像小小头脑，每日食两三粒，补脑又健康！' },
      },
    },
  },

  apple: {
    item: {
      en: {
        word: 'Apple',
        phonetic: '/ˈæp.əl/',
        sentence: 'Peel this crisp red apple and slice it across the middle to reveal a hidden five-pointed star!',
      },
      yue: {
        word: '苹果',
        phonetic: 'ping4 gwo2',
        sentence: '呢个系又红又脆嘅大苹果！削开果皮再横切开，入面竟然藏住一颗五角星！',
      },
      teochew: {
        word: '苹果',
        phonetic: 'peng5 gue2',
        sentence: '红彤彤个大苹果！横横切开，正中藏着一粒漂亮个五角星哦！',
      },
    },
    parts: {
      skin: {
        en: { word: 'Apple Skin', phonetic: '/ˈæp.əl skɪn/', sentence: 'The shiny red skin has natural plant wax and tiny breathing dots called lenticels.' },
        yue: { word: '苹果皮', phonetic: 'ping4 gwo2 pei4', sentence: '红卜卜嘅苹果皮上面有透气小果点同天然果蜡，洗干净连皮食更多纤维。' },
        teochew: { word: '苹果皮', phonetic: 'peng5 gue2 puê5', sentence: '红红亮亮个苹果皮洗清气食，好有营养。' },
      },
      stem: {
        en: { word: 'Stem & Calyx', phonetic: '/stem/', sentence: 'The little wooden stem grew on the branch, and the dry bits at the bottom are from the spring blossom!' },
        yue: { word: '果柄同花萼', phonetic: 'gwo2 beng3', sentence: '顶上系连住树枝嘅小果柄，底下仲留住春天苹果花谢咗之后嘅花萼印记。' },
        teochew: { word: '果蒂', phonetic: 'gue2 di3', sentence: '顶头弯弯个木蒂连着树枝，洗苹果时两头着搓清气。' },
      },
      flesh: {
        en: { word: 'Crisp Flesh', phonetic: '/krɪsp fleʃ/', sentence: 'Crunchy apple flesh is full of sweet juice, pectin fiber, and tiny air pockets that help apples float!' },
        yue: { word: '脆甜果肉', phonetic: 'ceoi3 tim4 gwo2 juk6', sentence: '白白脆脆嘅苹果肉充满果汁同果胶，仲藏住约四分之一微细空气，所以苹果会浮喺水面！' },
        teochew: { word: '苹果肉', phonetic: 'peng5 gue2 bhah4', sentence: '白白脆脆又多汁，食了帮肚困好消化！' },
      },
      core: {
        en: { word: 'Star Core', phonetic: '/stɑːr kɔːr/', sentence: 'Slice an apple sideways and you will see a magical five-pointed star holding the seeds!' },
        yue: { word: '五角星果心', phonetic: 'gwo2 sam1', sentence: '横切开苹果正中间会见到一颗工工整整嘅五角星果心，五个小房间保护住种子！' },
        teochew: { word: '五角星果心', phonetic: 'ngou6 gag4 cên1 gue2 sim1', sentence: '苹果肚正中有一粒五角星，硬硬个食时绕开就好。' },
      },
      seed: {
        en: { word: 'Apple Seeds', phonetic: '/ˈæp.əl siːdz/', sentence: 'The glossy brown apple seeds sit inside the star pockets. Remember not to chew or eat the seeds!' },
        yue: { word: '苹果籽', phonetic: 'ping4 gwo2 zi2', sentence: '深棕色滑亮亮嘅苹果籽藏喺五角星入面，记住唔可以咬碎食落肚哦！' },
        teochew: { word: '苹果籽', phonetic: 'peng5 gue2 ji2', sentence: '棕色滑亮个苹果籽勿咬碎食哦，留出来就好。' },
      },
    },
  },

  tooth: {
    item: {
      en: {
        word: 'Tooth',
        phonetic: '/tuːθ/',
        sentence: 'Brush away the yellow plaque on this big molar tooth, then peek inside to see enamel, dentin, and pulp!',
      },
      yue: {
        word: '牙齿 / 大牙',
        phonetic: 'ngaa4 ci2',
        sentence: '快啲帮呢只大磨牙刷走表面黄黄嘅牙菌斑，再切开睇下牙釉质、牙本质同牙髓神经啦！',
      },
      teochew: {
        word: '牙齿 / 齿',
        phonetic: 'ki2',
        sentence: '快来帮大牙刷掉黄黄个脏物，日早晚暗认真刷齿，牙齿正不会疼！',
      },
    },
    parts: {
      enamel: {
        en: { word: 'Enamel', phonetic: '/ɪˈnæm.əl/', sentence: 'White shiny enamel is the hardest shield in your whole body. Brush twice a day to keep it strong!' },
        yue: { word: '牙釉质', phonetic: 'ngaa4 jau6 zat1', sentence: '最外面珍珠白嘅牙釉质系人体最坚硬嘅盔甲，早晚刷牙两分钟保护佢唔好被酸水侵蚀！' },
        teochew: { word: '牙釉质（齿壳）', phonetic: 'ki2 kag4', sentence: '最外层白白硬硬个盔甲是全身最硬个地方，着早晚认真刷。' },
      },
      dentin: {
        en: { word: 'Dentin', phonetic: '/ˈden.tɪn/', sentence: 'Warm yellow dentin sits under the enamel and acts like a bouncy cushion for chewing.' },
        yue: { word: '牙本质', phonetic: 'ngaa4 bun2 zat1', sentence: '藏喺牙釉质下面淡黄色嘅牙本质好似减震垫，如果蛀牙蛀到呢度，饮冻水就会觉得酸痛。' },
        teochew: { word: '牙本质', phonetic: 'ngê5 bung2 jig4', sentence: '藏在白壳里面淡黄色只层，蛀到这里饮冷水就会酸疼。' },
      },
      pulp: {
        en: { word: 'Tooth Pulp', phonetic: '/tuːθ pʌlp/', sentence: 'Deep in the center lives the pink pulp with nerves and blood vessels. Keep cavities far away!' },
        yue: { word: '牙髓神经', phonetic: 'ngaa4 seoi5 san4 ging1', sentence: '牙齿最中心粉红色嘅牙髓藏满血管同怕痛嘅神经，千祈唔好俾蛀牙钻到入面！' },
        teochew: { word: '齿神经（牙髓）', phonetic: 'ki2 sing5 geng1', sentence: '正中红红个是怕疼个齿神经，认真刷齿才不会齿疼！' },
      },
      gum: {
        en: { word: 'Gums', phonetic: '/ɡʌmz/', sentence: 'Soft pink gums hug the neck of your tooth like a cozy scarf. Brush gently along the gum line!' },
        yue: { word: '牙龈 / 牙肉', phonetic: 'ngaa4 juk6', sentence: '粉红色软绵绵嘅牙肉好似围巾咁抱紧牙齿，刷牙嗰阵要轻柔打圈清洁。' },
        teochew: { word: '齿肉', phonetic: 'ki2 bhah4', sentence: '粉红软软个齿肉抱住牙齿，刷齿着轻轻刷勿刷出血。' },
      },
      root: {
        en: { word: 'Tooth Roots', phonetic: '/tuːθ ruːts/', sentence: 'Strong double roots anchor the molar deep in the jawbone, just like roots of a tall tree!' },
        yue: { word: '双牙根', phonetic: 'ngaa4 gan1', sentence: '埋喺牙肉下面两条粗壮嘅牙根好似大树根咁牢牢抓实骨头，咬嘢先够力气！' },
        teochew: { word: '齿根', phonetic: 'ki2 geng1', sentence: '埋在齿肉下面两条像树根一样牢牢抓住骨头，咬饭正有力！' },
      },
    },
  },
  ...REAL_SCAN_LEXICON,
};
