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

EXTRACT_NODE_CODE = r"""
import { MULTILINGUAL_LEXICON } from './src/data/languages.ts';

const clips = [];
for (const [itemId, lex] of Object.entries(MULTILINGUAL_LEXICON)) {
  const itemTc = lex.item.teochew;
  // 去掉斜杠备选词，取最地道的主潮汕名称放最前面
  const primaryItemWord = itemTc.word.split('/')[0].replace(/[（(][^）)]*[）)]/g, '').trim();
  clips.push({
    key: `lang_teochew_${itemId}_item`,
    text: `${primaryItemWord}！${itemTc.sentence}`,
  });
  for (const [partId, byLang] of Object.entries(lex.parts)) {
    const pTc = byLang.teochew;
    const primaryPartWord = pTc.word.split('/')[0].replace(/[（(][^）)]*[）)]/g, '').trim();
    clips.push({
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

# 针对早教中极少数冷僻/数字字符补全最地道的潮汕白话字替换
TEOCHEW_TEXT_NORMALIZE = [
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
        # spk=0 为柔和清晰的虚拟潮汕音色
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

            # 最长正向匹配 40,944 潮汕连读词典，未命中回退 9,180 单字词典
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
        # 紧贴标点去掉多余前空格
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

        # Matcha-TTS 标准 blank-intersperse 序列
        ids = [0]
        for tid in ids_plain:
            ids.extend([tid, 0])

        x = np.array([ids], dtype=np.int64)
        xl = np.array([len(ids)], dtype=np.int64)
        mel, _ = self.mel_sess.run(None, {"x": x, "x_lengths": xl, "scales": self.scales, "spks": self.spk})
        wav = self.voc_sess.run(None, {"mel": mel})[0].squeeze().astype(np.float32)

        # 温和峰值归一化至 -1.5 dBFS，消除杂音并确保在 iPad 扬声器清晰响亮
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


def main() -> None:
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", EXTRACT_NODE_CODE],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    clips = json.loads(proc.stdout)
    synth = TeochewSynthesizer(MODEL_DIR)
    print(f"Synthesizing {len(clips)} Teochew neural voice clips via CSY-Teochew-TTS-Edge...", flush=True)

    total_kb = 0.0
    for idx, clip in enumerate(clips, 1):
        out_path = OUT_DIR / f"{clip['key']}.mp3"
        pengim, dur = synth.synthesize_to_mp3(clip["text"], out_path)
        kb = out_path.stat().st_size / 1024
        total_kb += kb
        if idx <= 6 or idx % 15 == 0 or idx == len(clips):
            print(f"  [{idx:3d}/{len(clips)}] {clip['key']} ({dur:.2f}s, {kb:.1f}KB) -> {pengim[:60]}", flush=True)

    print(f"Done! {len(clips)} Teochew clips generated, total {total_kb/1024:.2f} MB.", flush=True)


if __name__ == "__main__":
    main()
