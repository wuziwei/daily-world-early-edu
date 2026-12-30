import argparse
import asyncio
import hashlib
import json
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = ROOT / "scripts" / ".voice_manifest.json"

# 鸡蛋 6 条 VoxCPM2 48kHz 样音保护列表，默认永不被 Edge-TTS 覆盖
PROTECTED_KEYS = {
    "item_intro_toddler_egg",
    "item_intro_explorer_egg",
    "item_intro_scientist_egg",
    "lang_en_egg_item",
    "lang_yue_egg_item",
    "lang_teochew_egg_item",
}

# 普通话三档分龄卡通声线 + 英语卡通童声(Ana) + 粤语亲切自然女声(晓佳)
VOICE_PRESETS = {
    "toddler": {"voice": "zh-CN-YunxiaNeural", "rate": "-4%", "pitch": "+4Hz"},
    "explorer": {"voice": "zh-CN-XiaoyiNeural", "rate": "+0%", "pitch": "+2Hz"},
    "scientist": {"voice": "zh-CN-XiaoxiaoNeural", "rate": "+2%", "pitch": "+0Hz"},
    "en": {"voice": "en-US-AnaNeural", "rate": "-2%", "pitch": "+2Hz"},
    "yue": {"voice": "zh-HK-HiuGaaiNeural", "rate": "-2%", "pitch": "+1Hz"},
}

EXTRACT_NODE_CODE = r"""
import { ALL_DAILY_ITEMS } from './src/data/itemsCatalog.ts';
import { MULTILINGUAL_LEXICON, ZH_ITEM_INTROS } from './src/data/languages.ts';

const clips = [];
const ages = ['toddler', 'explorer', 'scientist'];

// 第一步：所有物品的普通话「先教物品名称」开场语音（item_intro_{age}_{itemId}）与纯单词教学语音（word_zh_{itemId}）
for (const [itemId, intro] of Object.entries(ZH_ITEM_INTROS)) {
  clips.push({ itemId, key: `word_zh_${itemId}`, preset: 'explorer', text: intro.word });
  for (const age of ages) {
    clips.push({ itemId, key: `item_intro_${age}_${itemId}`, preset: age, text: intro.introByAge[age] });
  }
}

for (const item of ALL_DAILY_ITEMS) {
  const prefix = item.id === 'egg' ? '' : `${item.id}_`;
  for (const st of item.stages) {
    for (const age of ages) {
      clips.push({ itemId: item.id, key: `${prefix}stage_${age}_${st.id}`, preset: age, text: st.instruction[age].narration });
    }
  }
  for (const part of item.parts) {
    const cleanPartName = part.content.explorer.name.replace(/[（(][^）)]*[）)]/g, '').trim();
    clips.push({ itemId: item.id, key: `word_zh_${item.id}_part_${part.id}`, preset: 'explorer', text: cleanPartName });
    for (const age of ages) {
      clips.push({ itemId: item.id, key: `${prefix}part_${age}_${part.id}`, preset: age, text: part.content[age].narration });
    }
  }
  for (const age of ages) {
    const n = item.nutrition[age];
    clips.push({ itemId: item.id, key: `${prefix}nutrition_${age}`, preset: age, text: `${n.headline}。${n.dailyTip}` });
  }
  for (const age of ages) {
    item.quizzes[age].forEach((q, idx) => {
      clips.push({ itemId: item.id, key: `${prefix}quiz_${age}_${idx}`, preset: age, text: q.explanation });
    });
  }
}

// 英语美式卡通童声（en-US-AnaNeural）与粤语自然女声（zh-HK-HiuGaaiNeural）：完整例句 + 独立纯单词教学音
for (const [itemId, lex] of Object.entries(MULTILINGUAL_LEXICON)) {
  for (const lang of ['en', 'yue']) {
    clips.push({
      itemId,
      key: `word_${lang}_${itemId}`,
      preset: lang,
      text: lex.item[lang].word,
    });
    clips.push({
      itemId,
      key: `lang_${lang}_${itemId}_item`,
      preset: lang,
      text: `${lex.item[lang].word}. ${lex.item[lang].sentence}`,
    });
    for (const [partId, byLang] of Object.entries(lex.parts)) {
      const entry = byLang[lang];
      clips.push({
        itemId,
        key: `word_${lang}_${itemId}_part_${partId}`,
        preset: lang,
        text: entry.word,
      });
      clips.push({
        itemId,
        key: `lang_${lang}_${itemId}_part_${partId}`,
        preset: lang,
        text: `${entry.word}. ${entry.sentence}`,
      });
    }
  }
}

process.stdout.write(JSON.stringify(clips));
"""


def text_digest(preset: str, text: str) -> str:
    return hashlib.sha1(f"{preset}::{text}".encode("utf-8")).hexdigest()[:16]


async def synthesize_one(sem: asyncio.Semaphore, clip: dict) -> bool:
    out_path = OUT_DIR / f"{clip['key']}.mp3"
    preset = VOICE_PRESETS[clip["preset"]]
    async with sem:
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(
                    text=clip["text"],
                    voice=preset["voice"],
                    rate=preset["rate"],
                    pitch=preset["pitch"],
                )
                await comm.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 500:
                    return True
            except Exception as err:
                if attempt == 3:
                    raise RuntimeError(f"Failed {clip['key']}: {err}") from err
                await asyncio.sleep(0.8 * (attempt + 1))
    return False


async def main() -> None:
    parser = argparse.ArgumentParser(description="批量/增量合成普通话分龄、English 与粤语神经语音 MP3")
    parser.add_argument("--refresh-items", nargs="*", default=[], help="强制重新合成指定 itemId 列表的全部语音")
    parser.add_argument("--refresh-prefix", nargs="*", default=[], help="强制重新合成匹配前缀的语音 key")
    parser.add_argument("--concurrency", type=int, default=12, help="并发合成数（默认 12）")
    args = parser.parse_args()

    refresh_items = set(args.refresh_items)
    refresh_prefixes = tuple(args.refresh_prefix)

    manifest: dict[str, str] = {}
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}

    proc = subprocess.run(
        ["node", "--input-type=module", "-e", EXTRACT_NODE_CODE],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    clips = json.loads(proc.stdout)

    todo = []
    for c in clips:
        key = c["key"]
        out_path = OUT_DIR / f"{key}.mp3"
        digest = text_digest(c["preset"], c["text"])
        exists = out_path.exists() and out_path.stat().st_size > 500

        if key in PROTECTED_KEYS and exists:
            manifest[key] = digest
            continue

        need_refresh = (
            not exists
            or c["itemId"] in refresh_items
            or (refresh_prefixes and key.startswith(refresh_prefixes))
            or (key in manifest and manifest[key] != digest)
        )
        if need_refresh:
            todo.append((c, digest))
        else:
            manifest[key] = digest

    print(f"Total clips: {len(clips)}, cached: {len(clips) - len(todo)}, synthesizing: {len(todo)}...", flush=True)

    sem = asyncio.Semaphore(args.concurrency)
    batch_size = 60
    generated = 0
    for start in range(0, len(todo), batch_size):
        chunk = todo[start : start + batch_size]
        results = await asyncio.gather(*(synthesize_one(sem, c) for c, _ in chunk))
        for (c, digest), ok in zip(chunk, results):
            if ok:
                generated += 1
                manifest[c["key"]] = digest
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"  progress: {min(start + batch_size, len(todo))}/{len(todo)} synthesized", flush=True)

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total_mb = sum(p.stat().st_size for p in OUT_DIR.glob("*.mp3")) / (1024 * 1024)
    print(f"Done! Synthesized: {generated}, total clips defined: {len(clips)} ({total_mb:.2f} MB in public/audio).", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
