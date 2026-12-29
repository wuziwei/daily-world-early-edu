import asyncio
import json
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)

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

// 第一步：所有物品的普通话「先教物品名称」开场语音（item_intro_{age}_{itemId}）
for (const [itemId, intro] of Object.entries(ZH_ITEM_INTROS)) {
  for (const age of ages) {
    clips.push({ key: `item_intro_${age}_${itemId}`, preset: age, text: intro.introByAge[age] });
  }
}

for (const item of ALL_DAILY_ITEMS) {
  const prefix = item.id === 'egg' ? '' : `${item.id}_`;
  for (const st of item.stages) {
    for (const age of ages) {
      clips.push({ key: `${prefix}stage_${age}_${st.id}`, preset: age, text: st.instruction[age].narration });
    }
  }
  for (const part of item.parts) {
    for (const age of ages) {
      clips.push({ key: `${prefix}part_${age}_${part.id}`, preset: age, text: part.content[age].narration });
    }
  }
  for (const age of ages) {
    const n = item.nutrition[age];
    clips.push({ key: `${prefix}nutrition_${age}`, preset: age, text: `${n.headline}。${n.dailyTip}` });
  }
  for (const age of ages) {
    item.quizzes[age].forEach((q, idx) => {
      clips.push({ key: `${prefix}quiz_${age}_${idx}`, preset: age, text: q.explanation });
    });
  }
}

// 英语美式卡通童声（en-US-AnaNeural）与粤语自然女声（zh-HK-HiuGaaiNeural）
for (const [itemId, lex] of Object.entries(MULTILINGUAL_LEXICON)) {
  for (const lang of ['en', 'yue']) {
    clips.push({
      key: `lang_${lang}_${itemId}_item`,
      preset: lang,
      text: `${lex.item[lang].word}. ${lex.item[lang].sentence}`,
    });
    for (const [partId, byLang] of Object.entries(lex.parts)) {
      const entry = byLang[lang];
      clips.push({
        key: `lang_${lang}_${itemId}_part_${partId}`,
        preset: lang,
        text: `${entry.word}. ${entry.sentence}`,
      });
    }
  }
}

process.stdout.write(JSON.stringify(clips));
"""


async def synthesize_one(sem: asyncio.Semaphore, clip: dict) -> bool:
    out_path = OUT_DIR / f"{clip['key']}.mp3"
    if out_path.exists() and out_path.stat().st_size > 500:
        return False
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
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", EXTRACT_NODE_CODE],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    clips = json.loads(proc.stdout)
    todo = [c for c in clips if not ((OUT_DIR / f"{c['key']}.mp3").exists() and (OUT_DIR / f"{c['key']}.mp3").stat().st_size > 500)]
    print(f"Total clips: {len(clips)}, already cached: {len(clips) - len(todo)}, generating: {len(todo)}...")

    sem = asyncio.Semaphore(10)
    results = await asyncio.gather(*(synthesize_one(sem, c) for c in todo))
    generated = sum(1 for r in results if r)
    total_mb = sum(p.stat().st_size for p in OUT_DIR.glob("*.mp3")) / (1024 * 1024)
    print(f"Done! Newly generated: {generated}, total archive: {len(clips)} clips ({total_mb:.2f} MB).")


if __name__ == "__main__":
    asyncio.run(main())
