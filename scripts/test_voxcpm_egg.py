import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "public" / "audio"
BACKUP_DIR = ROOT / "models-tts" / "backup_egg_audio"
MODEL_DIR = ROOT / "models-tts" / "VoxCPM2"

# 鸡蛋 6 条核心开场音频测试清单（普通话三档 + 英语 + 粤语 + 潮汕话克隆）
VOICE_DESIGN_CLIPS = [
    {
        "key": "item_intro_toddler_egg",
        "label": "普通话 2-4岁 (Voice Design 卡通萌童声)",
        "prompt": "(活泼可爱的4岁早教女童声音，语调软糯开心，充满好奇，语速稍慢清晰)",
        "text": "鸡蛋！这是鸡蛋。圆滚滚滑溜溜的鸡蛋，快来轻轻敲一敲，看看里面藏着什么吧！",
    },
    {
        "key": "item_intro_explorer_egg",
        "label": "普通话 5-7岁默认档 (Voice Design 活力早教童声)",
        "prompt": "(活泼开朗的6岁儿童早教主播声音，清脆甜美，语气亲切充满探索感，语速自然)",
        "text": "鸡蛋！今天我们先认识鸡蛋。它一头圆钝、一头微尖，接下来亲手敲裂剥壳，一起探索它的内部构成！",
    },
    {
        "key": "item_intro_scientist_egg",
        "label": "普通话 8-10岁 (Voice Design 温柔科普姐姐)",
        "prompt": "(温柔知性的年轻早教科普姐姐声音，发音标准清晰，亲切自然，带着鼓励和好奇)",
        "text": "鸡蛋，日常最常见的鸟卵食物。我们先记住它的名称与天然拱形外观，再逐层解剖它的七大生物结构。",
    },
    {
        "key": "lang_en_egg_item",
        "label": "English 英语 (Voice Design 美式卡通童声)",
        "prompt": "(A cheerful and cute 6-year-old American child voice, warm, bright, clear pronunciation for kids learning)",
        "text": "Egg! This is a real egg! Tap the shell to crack it, peel it step by step, and discover the golden yolk inside.",
    },
    {
        "key": "lang_yue_egg_item",
        "label": "粤语广东话 (Voice Design 亲切粤语早教姐姐)",
        "prompt": "(标准粤语，年轻亲切的广东话早教女声，语气活泼开心、温柔自然，发音清晰)",
        "text": "鸡蛋！呢只系一只好似真嘅鸡蛋！轻轻敲裂个蛋壳，一片一片剥开，睇下入面圆碌碌嘅蛋黄啦！",
    },
]

TEOCHEW_CLONE_CLIP = {
    "key": "lang_teochew_egg_item",
    "label": "潮汕话 (Ultimate Cloning，基于 CSY 蛋黄音频参考)",
    "ref_mp3": "lang_teochew_egg_part_yolk.mp3",
    "ref_text": "卵仁！正中圆圆黄黄个就是卵仁，食了目睭亮亮、头壳聪明！",
    "text": "鸡卵！只粒是鸡卵！轻轻敲破卵壳，剥开就会睇见白白个卵白同黄黄个卵仁啦。",
}


def ensure_model_downloaded() -> Path:
    """确保 OpenBMB/VoxCPM2 权重已下载到本地目录（优先 ModelScope，失败回退 Hugging Face）"""
    if (MODEL_DIR / "config.json").exists():
        print(f"[Model] 已存在本地缓存: {MODEL_DIR}")
        return MODEL_DIR

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[Model] 开始下载 OpenBMB/VoxCPM2 至 {MODEL_DIR} ...")
    t0 = time.time()
    try:
        from modelscope import snapshot_download as ms_download

        ms_download("OpenBMB/VoxCPM2", local_dir=str(MODEL_DIR))
        print(f"[Model] ModelScope 下载完成，耗时 {time.time() - t0:.1f}s")
    except Exception as ms_err:
        print(f"[Model] ModelScope 下载失败 ({ms_err})，尝试回退 Hugging Face ...")
        from huggingface_hub import snapshot_download as hf_download

        hf_download("openbmb/VoxCPM2", local_dir=str(MODEL_DIR))
        print(f"[Model] Hugging Face 下载完成，耗时 {time.time() - t0:.1f}s")
    return MODEL_DIR


def backup_original_audio(keys: list[str]) -> None:
    """备份原有音频文件，便于随时回滚对比"""
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    for key in keys:
        src = AUDIO_DIR / f"{key}.mp3"
        dst = BACKUP_DIR / f"{key}.mp3"
        if src.exists() and not dst.exists():
            shutil.copy2(src, dst)
            print(f"[Backup] 已备份原音频: {dst.name}")


def save_wav_as_mp3(wav: np.ndarray, sr: int, mp3_path: Path) -> float:
    """将 48kHz 浮点波形归一化后编码为高音质 MP3"""
    wav = np.asarray(wav, dtype=np.float32).squeeze()
    peak = float(np.max(np.abs(wav))) if wav.size > 0 else 1.0
    if peak > 1e-4:
        wav = wav * (0.88 / peak)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        sf.write(tmp.name, wav, sr, subtype="PCM_16")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                tmp.name,
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "128k",
                str(mp3_path),
            ],
            check=True,
        )
    return wav.size / sr


def load_voxcpm_model(model_dir: Path):
    """在 Apple Silicon 优先使用 MPS，若遇到算子限制则自动回退 CPU"""
    from voxcpm import VoxCPM

    preferred = "mps" if torch.backends.mps.is_available() else "cpu"
    print(f"[Load] 正在加载 VoxCPM2 (device={preferred}, optimize=False, load_denoiser=False)...")
    t0 = time.time()
    try:
        model = VoxCPM.from_pretrained(
            str(model_dir),
            load_denoiser=False,
            optimize=False,
            device=preferred,
        )
        print(f"[Load] 模型加载成功 ({preferred})，耗时 {time.time() - t0:.1f}s，采样率={model.tts_model.sample_rate}Hz")
        return model, preferred
    except Exception as err:
        if preferred == "mps":
            print(f"[Load] MPS 加载失败 ({err})，回退 CPU ...")
            model = VoxCPM.from_pretrained(
                str(model_dir),
                load_denoiser=False,
                optimize=False,
                device="cpu",
            )
            print(f"[Load] 模型加载成功 (cpu)，耗时 {time.time() - t0:.1f}s，采样率={model.tts_model.sample_rate}Hz")
            return model, "cpu"
        raise


def main() -> None:
    # Apple Silicon M2 Pro (16GB) 启用 MPS 半精度 bfloat16（较 float32 提速 80 倍以上且零内存交换）
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    os.environ.setdefault("VOXCPM_MPS_DTYPE", "bfloat16")

    all_keys = [c["key"] for c in VOICE_DESIGN_CLIPS] + [TEOCHEW_CLONE_CLIP["key"]]
    backup_original_audio(all_keys)
    model_dir = ensure_model_downloaded()
    model, active_device = load_voxcpm_model(model_dir)
    sr = model.tts_model.sample_rate

    print("\n===== 开始生成鸡蛋 VoxCPM2 对比样音 =====")
    for item in VOICE_DESIGN_CLIPS:
        t0 = time.time()
        full_text = f"{item['prompt']}{item['text']}"
        wav = model.generate(
            text=full_text,
            cfg_value=2.0,
            inference_timesteps=10,
            normalize=False,
            denoise=False,
            retry_badcase=True,
            retry_badcase_max_times=2,
        )
        elapsed = time.time() - t0
        out_mp3 = AUDIO_DIR / f"{item['key']}.mp3"
        dur = save_wav_as_mp3(wav, sr, out_mp3)
        rtf = elapsed / max(dur, 0.01)
        size_kb = out_mp3.stat().st_size / 1024
        print(f"[OK] {item['label']} -> {out_mp3.name} | 时长={dur:.2f}s | 推理={elapsed:.1f}s (RTF={rtf:.2f}) | {size_kb:.1f}KB")
        if active_device == "mps":
            torch.mps.empty_cache()

    # 潮汕话 Ultimate Cloning：把 CSY 生成的潮汕蛋黄参考音转成 16kHz WAV 喂给 VoxCPM2
    ref_src = AUDIO_DIR / TEOCHEW_CLONE_CLIP["ref_mp3"]
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as ref_wav:
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(ref_src), "-ar", "16000", "-ac", "1", ref_wav.name],
            check=True,
        )
        t0 = time.time()
        wav = model.generate(
            text=TEOCHEW_CLONE_CLIP["text"],
            prompt_wav_path=ref_wav.name,
            prompt_text=TEOCHEW_CLONE_CLIP["ref_text"],
            reference_wav_path=ref_wav.name,
            cfg_value=2.0,
            inference_timesteps=10,
            normalize=False,
            denoise=False,
            retry_badcase=True,
            retry_badcase_max_times=2,
        )
        elapsed = time.time() - t0
        out_mp3 = AUDIO_DIR / f"{TEOCHEW_CLONE_CLIP['key']}.mp3"
        dur = save_wav_as_mp3(wav, sr, out_mp3)
        rtf = elapsed / max(dur, 0.01)
        size_kb = out_mp3.stat().st_size / 1024
        print(
            f"[OK] {TEOCHEW_CLONE_CLIP['label']} -> {out_mp3.name} | 时长={dur:.2f}s | 推理={elapsed:.1f}s (RTF={rtf:.2f}) | {size_kb:.1f}KB"
        )

    print(f"\n全部 6 条 VoxCPM2 (48kHz, device={active_device}) 鸡蛋样音生成完毕！")


if __name__ == "__main__":
    main()
