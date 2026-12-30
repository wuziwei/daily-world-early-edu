import argparse
import hashlib
import json
import re
import subprocess
import tempfile
import wave
from pathlib import Path
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
MODEL_DIR = ROOT / "models-tts" / "csy-teochew-tts"
OUT_DIR = ROOT / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = ROOT / "scripts" / ".teochew_manifest.json"

# 保护鸡蛋 VoxCPM2 潮汕克隆开场样音，避免被覆盖
PROTECTED_KEYS = {"lang_teochew_egg_item"}

EXTRACT_NODE_CODE = r"""
import { MULTILINGUAL_LEXICON } from './src/data/languages.ts';

const clips = [];
for (const [itemId, lex] of Object.entries(MULTILINGUAL_LEXICON)) {
  const itemTc = lex.item.teochew;
  const primaryItemWord = itemTc.word.split('/')[0].replace(/[（(][^）)]*[）)]/g, '').trim();
  clips.push({
    itemId,
    key: `word_teochew_${itemId}`,
    text: primaryItemWord,
  });
  clips.push({
    itemId,
    key: `lang_teochew_${itemId}_item`,
    text: `${primaryItemWord}！${itemTc.sentence}`,
  });
  for (const [partId, byLang] of Object.entries(lex.parts)) {
    const pTc = byLang.teochew;
    const primaryPartWord = pTc.word.split('/')[0].replace(/[（(][^）)]*[）)]/g, '').trim();
    clips.push({
      itemId,
      key: `word_teochew_${itemId}_part_${partId}`,
      text: primaryPartWord,
    });
    clips.push({
      itemId,
      key: `lang_teochew_${itemId}_part_${partId}`,
      text: `${primaryPartWord}！${pTc.sentence}`,
    });
  }
}
process.stdout.write(JSON.stringify(clips));
"""

PUNCT_MAP = {
    "，": ",",
    "、": ",",
    "。": ".",
    "！": "!",
    "？": "?",
    "；": ";",
    "：": ":",
    "（": " ",
    "）": " ",
    "(": " ",
    ")": " ",
    "“": "",
    "”": "",
    "「": "",
    "」": "",
    "·": " ",
    "–": " ",
    "—": ",",
    "-": " ",
}

# 针对早教中极少数冷僻/数字/英文缩写字符补全地道的潮汕白话字替换
TEOCHEW_TEXT_NORMALIZE = [
    ("LED", "节能"),
    ("119", "一一九"),
    ("L 字", "弯字"),
    ("维生素 C", "维他命"),
    ("维 C", "维他命"),
    ("Omega-3", "好油脂"),
    ("100g", "一百克"),
    ("10", "十"),
    ("5", "五"),
    ("3", "三"),
    ("2", "两"),
    ("1", "一"),
    ("8", "八"),
    ("6", "六"),
    ("4", "四"),
    ("9", "九"),
    ("7", "七"),
    ("0", "零"),
    ("涂下", "地下"),
    ("目睭", "目珠"),
    ("肚困", "肚子"),
    ("勿", "嫑"),
]


class TeochewSynthesizer:
    def __init__(self, model_dir: Path):
        self.meta = json.loads((model_dir / "meta.json").read_text())
        self.symbols = json.loads((model_dir / "tts_symbols.json").read_text())
        self.sym2id = {s: i for i, s in enumerate(self.symbols)}
        g2p = json.loads((model_dir / "tts_g2p.json").read_text())
        self.words: dict[str, str] = g2p["words"]
        self.chars: dict[str, str] = g2p["chars"]
        self.max_word_len = max((len(w) for w in self.words), default=4)
        self.max_word_len = min(self.max_word_len, 6)

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 4
        self.mel_sess = ort.InferenceSession(str(model_dir / "matcha_mel.onnx"), sess_options=opts, providers=["CPUExecutionProvider"])
        self.voc_sess = ort.InferenceSession(str(model_dir / "vocoder.onnx"), sess_options=opts, providers=["CPUExecutionProvider"])
        self.sr = int(self.meta.get("sample_rate", 22050))
        self.scales = np.array(
            [float(self.meta.get("temperature", 0.5)), float(self.meta.get("default_length_scale", 0.92))],
            dtype=np.float32,
        )
        self.spk = np.array([0], dtype=np.int64)

    def text_to_pengim(self, raw_text: str) -> str:
        text = raw_text
        for old, new in TEOCHEW_TEXT_NORMALIZE:
            text = text.replace(old, new)

        tokens: list[str] = []
        i = 0
        n = len(text)
        while i < n:
            ch = text[i]
            if ch in PUNCT_MAP:
                mapped = PUNCT_MAP[ch]
                if mapped and mapped in self.sym2id:
                    tokens.append(mapped)
                i += 1
                continue
            if ch in ",.!?;:":
                tokens.append(ch)
                i += 1
                continue
            if ch.isspace():
                i += 1
                continue

            matched = None
            for length in range(min(self.max_word_len, n - i), 1, -1):
                sub = text[i : i + length]
                if sub in self.words:
                    matched = self.words[sub]
                    i += length
                    break
            if matched is not None:
                tokens.append(matched)
                continue

            if ch in self.chars:
                tokens.append(self.chars[ch])
            i += 1

        joined = " ".join(tokens)
        joined = re.sub(r"\s+([,.!?;:])", r"\1", joined)
        joined = re.sub(r"\s+", " ", joined).strip()
        if joined and joined[-1] not in ".!?":
            joined += "."
        return joined

    def synthesize_to_mp3(self, text: str, mp3_path: Path) -> tuple[str, float]:
        pengim = self.text_to_pengim(text)
        ids_plain = [self.sym2id[ch] for ch in pengim if ch in self.sym2id]
        if not ids_plain:
            raise ValueError(f"Empty phoneme sequence for: {text}")

        ids = [0]
        for tid in ids_plain:
            ids.extend([tid, 0])

        x = np.array([ids], dtype=np.int64)
        xl = np.array([len(ids)], dtype=np.int64)
        mel, _ = self.mel_sess.run(None, {"x": x, "x_lengths": xl, "scales": self.scales, "spks": self.spk})
        wav = self.voc_sess.run(None, {"mel": mel})[0].squeeze().astype(np.float32)

        peak = float(np.max(np.abs(wav))) if len(wav) > 0 else 1.0
        if peak > 1e-4:
            wav = wav * (0.84 / peak)
        pcm16 = np.clip(wav * 32767.0, -32768, 32767).astype(np.int16)

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
            with wave.open(tmp.name, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(self.sr)
                wf.writeframes(pcm16.tobytes())
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-codec:a", "libmp3lame", "-b:a", "96k", str(mp3_path)],
                check=True,
            )
        return pengim, len(wav) / self.sr


def text_digest(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def main() -> None:
    parser = argparse.ArgumentParser(description="增量/全量离线合成 CSY-Teochew-TTS 潮汕话神经语音")
    parser.add_argument("--refresh-items", nargs="*", default=[], help="强制重新合成指定 itemId 列表的潮汕语音")
    parser.add_argument("--force-all", action="store_true", help="重新合成除保护列表外的全部潮汕语音")
    args = parser.parse_args()

    refresh_items = set(args.refresh_items)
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
    for clip in clips:
        key = clip["key"]
        out_path = OUT_DIR / f"{key}.mp3"
        digest = text_digest(clip["text"])
        exists = out_path.exists() and out_path.stat().st_size > 500
        if key in PROTECTED_KEYS and exists:
            manifest[key] = digest
            continue
        if (
            not exists
            or args.force_all
            or clip["itemId"] in refresh_items
            or (key in manifest and manifest[key] != digest)
        ):
            todo.append((clip, digest))
        else:
            manifest[key] = digest

    print(f"Teochew clips total: {len(clips)}, cached: {len(clips) - len(todo)}, synthesizing: {len(todo)}...", flush=True)
    if not todo:
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        return

    synth = TeochewSynthesizer(MODEL_DIR)
    total_kb = 0.0
    for idx, (clip, digest) in enumerate(todo, 1):
        out_path = OUT_DIR / f"{clip['key']}.mp3"
        pengim, dur = synth.synthesize_to_mp3(clip["text"], out_path)
        kb = out_path.stat().st_size / 1024
        total_kb += kb
        manifest[clip["key"]] = digest
        if idx <= 6 or idx % 15 == 0 or idx == len(todo):
            print(f"  [{idx:3d}/{len(todo)}] {clip['key']} ({dur:.2f}s, {kb:.1f}KB) -> {pengim[:60]}", flush=True)

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Done! {len(todo)} Teochew clips synthesized ({total_kb/1024:.2f} MB).", flush=True)


if __name__ == "__main__":
    main()
