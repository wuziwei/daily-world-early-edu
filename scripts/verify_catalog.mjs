#!/usr/bin/env node
/**
 * 日常万物 · 数据与资产全量一致性自动质检脚本（npm run check）
 * 每次新增或修改日常物品后执行，确保：
 *  1. 所有物品 ID 唯一、分类有效、普通话初识卡与四语词卡完备；
 *  2. 禁止任何模板占位英文部位词（如 Outer / Inside / Core）或空音标；
 *  3. 所有实拍扫描物品的 .gltf + .bin + textures/* 均完整存在；
 *  4. 所有分龄讲解、部位、价值、问答、四语音频 MP3 100% 存在且无损坏（>500B），并报告孤儿音频。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_DAILY_ITEMS, ITEM_CATEGORIES } from '../src/data/itemsCatalog.ts';
import { MULTILINGUAL_LEXICON, ZH_ITEM_INTROS } from '../src/data/languages.ts';
import { REAL_SCAN_MODEL_CONFIGS } from '../src/data/realScanItems.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');

const errors = [];
const warnings = [];
const validCategories = new Set(ITEM_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id));
const ages = ['toddler', 'explorer', 'scientist'];
const seenIds = new Set();
const expectedAudio = new Set();

for (const item of ALL_DAILY_ITEMS) {
  if (seenIds.has(item.id)) {
    errors.push(`重复的物品 ID: ${item.id}`);
  }
  seenIds.add(item.id);

  if (!validCategories.has(item.categoryId)) {
    errors.push(`[${item.id}] 无效分类 categoryId="${item.categoryId}"`);
  }

  // 1. 普通话先认名开场卡检查
  const intro = ZH_ITEM_INTROS[item.id];
  if (!intro) {
    errors.push(`[${item.id}] 缺少 ZH_ITEM_INTROS 普通话认名开场定义`);
  } else {
    if (!intro.phonetic?.trim()) errors.push(`[${item.id}] 缺少普通话拼音`);
    expectedAudio.add(`word_zh_${item.id}`);
    for (const age of ages) {
      if (!intro.introByAge?.[age]?.trim()) {
        errors.push(`[${item.id}] 缺少 ${age} 普通话认名开场句`);
      }
      expectedAudio.add(`item_intro_${age}_${item.id}`);
    }
  }

  // 2. 四语词卡 + 部位词卡质量校验
  const lex = MULTILINGUAL_LEXICON[item.id];
  if (!lex) {
    errors.push(`[${item.id}] 缺少 MULTILINGUAL_LEXICON 四语词卡`);
  } else {
    for (const lang of ['en', 'yue', 'teochew']) {
      const entry = lex.item?.[lang];
      if (!entry?.word?.trim() || !entry?.phonetic?.trim() || !entry?.sentence?.trim()) {
        errors.push(`[${item.id}] 物品级 ${lang} 词卡不完整`);
      }
      expectedAudio.add(`word_${lang}_${item.id}`);
      expectedAudio.add(`lang_${lang}_${item.id}_item`);
    }
    for (const part of item.parts) {
      const partLex = lex.parts?.[part.id];
      if (!partLex) {
        errors.push(`[${item.id}.${part.id}] 缺少部位多语言词卡`);
        continue;
      }
      for (const lang of ['en', 'yue', 'teochew']) {
        const entry = partLex[lang];
        if (!entry?.word?.trim() || !entry?.phonetic?.trim() || !entry?.sentence?.trim()) {
          errors.push(`[${item.id}.${part.id}] 部位 ${lang} 词卡不完整`);
        }
        const itemEnWord = lex.item?.en?.word?.trim() ?? '';
        if (
          lang === 'en' &&
          itemEnWord &&
          (entry?.word === `${itemEnWord} Outer` ||
            entry?.word === `${itemEnWord} Inside` ||
            entry?.word === `${itemEnWord} Core`)
        ) {
          errors.push(`[${item.id}.${part.id}] 英文部位词疑似模板占位: "${entry.word}"`);
        }
        expectedAudio.add(`word_${lang}_${item.id}_part_${part.id}`);
        expectedAudio.add(`lang_${lang}_${item.id}_part_${part.id}`);
      }
    }
    // 兼容检查 lex.parts 中的额外键（如历史 apple 附加部位）
    for (const extraPartId of Object.keys(lex.parts ?? {})) {
      for (const lang of ['en', 'yue', 'teochew']) {
        expectedAudio.add(`word_${lang}_${item.id}_part_${extraPartId}`);
        expectedAudio.add(`lang_${lang}_${item.id}_part_${extraPartId}`);
      }
    }
  }

  // 3. 分龄阶段、部位、价值、问答检查
  const prefix = item.id === 'egg' ? '' : `${item.id}_`;
  for (const st of item.stages) {
    for (const age of ages) {
      if (!st.instruction?.[age]?.narration?.trim()) {
        errors.push(`[${item.id}] 阶段 ${st.id} 缺少 ${age} 旁白`);
      }
      expectedAudio.add(`${prefix}stage_${age}_${st.id}`);
    }
  }
  for (const part of item.parts) {
    expectedAudio.add(`word_zh_${item.id}_part_${part.id}`);
    const tDesc = part.content?.toddler?.structure?.trim();
    const sDesc = part.content?.scientist?.structure?.trim();
    if (tDesc && sDesc && tDesc === sDesc) {
      warnings.push(`[${item.id}.${part.id}] toddler 与 scientist 结构说明完全一致，建议做分龄差异化`);
    }
    for (const age of ages) {
      if (!part.content?.[age]?.narration?.trim()) {
        errors.push(`[${item.id}.${part.id}] 缺少 ${age} 旁白`);
      }
      expectedAudio.add(`${prefix}part_${age}_${part.id}`);
    }
  }
  for (const age of ages) {
    const n = item.nutrition?.[age];
    if (!n?.headline?.trim() || !n?.dailyTip?.trim()) {
      errors.push(`[${item.id}] 缺少 ${age} 价值指南`);
    }
    expectedAudio.add(`${prefix}nutrition_${age}`);

    const qs = item.quizzes?.[age] ?? [];
    if (qs.length < 1) {
      errors.push(`[${item.id}] 缺少 ${age} 趣味问答`);
    }
    qs.forEach((q, idx) => {
      if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
        errors.push(`[${item.id}] ${age} 第 ${idx + 1} 题 correctIndex 越界`);
      }
      expectedAudio.add(`${prefix}quiz_${age}_${idx}`);
    });
  }

  // 4. 实拍扫描 3D 模型文件完整度检查（支持 .gltf + buffers/images 以及单文件 .glb 二进制格式）
  const scanCfg = REAL_SCAN_MODEL_CONFIGS[item.id];
  if (scanCfg) {
    const gltfFullPath = path.join(PUBLIC_DIR, scanCfg.url.replace(/^\//, ''));
    if (!fs.existsSync(gltfFullPath)) {
      errors.push(`[${item.id}] 缺少 3D 模型文件: ${scanCfg.url}`);
    } else if (gltfFullPath.endsWith('.glb')) {
      try {
        const buf = fs.readFileSync(gltfFullPath);
        if (buf.length < 1024 || buf.toString('ascii', 0, 4) !== 'glTF') {
          errors.push(`[${item.id}] 无效或损坏的 .glb 二进制文件: ${scanCfg.url}`);
        } else {
          const jsonLen = buf.readUInt32LE(12);
          JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf-8'));
        }
      } catch (err) {
        errors.push(`[${item.id}] 解析 .glb 失败: ${err instanceof Error ? err.message : String(err)}`);
      }
    } else {
      try {
        const gltfDir = path.dirname(gltfFullPath);
        const gltfJson = JSON.parse(fs.readFileSync(gltfFullPath, 'utf-8'));
        for (const buf of gltfJson.buffers ?? []) {
          if (buf.uri && !buf.uri.startsWith('data:')) {
            const p = path.join(gltfDir, buf.uri);
            if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
              errors.push(`[${item.id}] 缺少 glTF buffer: ${buf.uri}`);
            }
          }
        }
        for (const img of gltfJson.images ?? []) {
          if (img.uri && !img.uri.startsWith('data:')) {
            const p = path.join(gltfDir, img.uri);
            if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
              errors.push(`[${item.id}] 缺少 glTF 贴图: ${img.uri}`);
            }
          }
        }
      } catch (err) {
        errors.push(`[${item.id}] 解析 glTF 失败: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    for (const part of item.parts) {
      if (!scanCfg.anchors[part.id]) {
        errors.push(`[${item.id}] 实拍模型缺少部位 3D 锚点: ${part.id}`);
      }
    }
  }
}

// 5. 音频文件存在性与体积校验
const actualAudioFiles = new Set(
  fs
    .readdirSync(AUDIO_DIR)
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.replace(/\.mp3$/, ''))
);

let missingAudioCount = 0;
for (const key of expectedAudio) {
  const mp3Path = path.join(AUDIO_DIR, `${key}.mp3`);
  if (!actualAudioFiles.has(key) || !fs.existsSync(mp3Path) || fs.statSync(mp3Path).size < 500) {
    missingAudioCount += 1;
    if (missingAudioCount <= 25) {
      errors.push(`缺失或损坏音频: public/audio/${key}.mp3`);
    }
  }
}
if (missingAudioCount > 25) {
  errors.push(`... 共缺失 ${missingAudioCount} 条音频（运行 generate_voices.py / generate_teochew_voices.py 自动补齐）`);
}

const orphanAudio = [...actualAudioFiles].filter((k) => !expectedAudio.has(k));
if (orphanAudio.length > 0) {
  warnings.push(`发现 ${orphanAudio.length} 条未被引用的孤儿音频: ${orphanAudio.slice(0, 10).join(', ')}${orphanAudio.length > 10 ? ' ...' : ''}`);
}

// 汇总输出
const catCounts = {};
for (const it of ALL_DAILY_ITEMS) {
  catCounts[it.category] = (catCounts[it.category] || 0) + 1;
}

console.log('=== 日常万物 · 数据与资产一致性校验报告 ===');
console.log(`物品总数: ${ALL_DAILY_ITEMS.length} 种（实拍 CC0 扫描 ${Object.keys(REAL_SCAN_MODEL_CONFIGS).length} 种 + 精细程序化 ${ALL_DAILY_ITEMS.length - Object.keys(REAL_SCAN_MODEL_CONFIGS).length} 种）`);
console.log('分类分布:', Object.entries(catCounts).map(([k, v]) => `${k}(${v})`).join(' · '));
console.log(`预期音频: ${expectedAudio.size} 条 | 实际 MP3: ${actualAudioFiles.size} 条`);

if (warnings.length > 0) {
  console.log(`\n⚠️ 提醒 (${warnings.length}):`);
  for (const w of warnings) console.log(`  - ${w}`);
}

if (errors.length > 0) {
  console.error(`\n❌ 发现 ${errors.length} 个错误:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('\n✅ 全部数据结构、3D 模型引用、四语词卡与音频资产校验通过！');
