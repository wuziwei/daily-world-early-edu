#!/usr/bin/env python3
"""
Poly Haven CC0 棚拍扫描 3D 模型一键拉取脚本
用法:
  python3 scripts/fetch_polyhaven_models.py alarm_clock_01 magnifying_glass_01 ...
  python3 scripts/fetch_polyhaven_models.py --res 1k --list-from-registry

默认将资产下载至 public/models/<asset_id>/（保留 1k .gltf + .bin + textures/），
已存在且完整的目录自动跳过，便于持续规模化扩充日常早教 3D 实物库。
"""

import argparse
import concurrent.futures
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "public" / "models"
API_BASE = "https://api.polyhaven.com"
UA = "daily-world-early-edu/1.0 (CC0 early-edu catalog pipeline)"


def http_get_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def fetch_asset(asset_id: str, res: str = "1k", force: bool = False) -> tuple[str, str, int]:
    """下载单个 Poly Haven CC0 模型的 gltf + bin + textures。"""
    target_dir = MODELS_DIR / asset_id
    gltf_name = f"{asset_id}_{res}.gltf"
    gltf_path = target_dir / gltf_name

    meta = json.loads(http_get_bytes(f"{API_BASE}/files/{asset_id}").decode("utf-8"))
    gltf_info = meta.get("gltf", {}).get(res, {}).get("gltf")
    if not gltf_info or not gltf_info.get("url"):
        raise RuntimeError(f"Asset '{asset_id}' has no gltf/{res} bundle on Poly Haven")

    files_to_download: list[tuple[str, Path, int]] = [
        (gltf_info["url"], gltf_path, int(gltf_info.get("size", 0))),
    ]
    for rel_path, info in gltf_info.get("include", {}).items():
        # 防止路径越界，保持 Poly Haven 相对结构（如 .bin、textures/*.jpg）
        clean_rel = Path(rel_path)
        if clean_rel.is_absolute() or ".." in clean_rel.parts:
            raise ValueError(f"Unsafe relative path in manifest: {rel_path}")
        files_to_download.append((info["url"], target_dir / clean_rel, int(info.get("size", 0))))

    if not force and all(p.exists() and p.stat().st_size > 0 for _, p, _ in files_to_download):
        total = sum(p.stat().st_size for _, p, _ in files_to_download)
        return asset_id, "cached", total

    target_dir.mkdir(parents=True, exist_ok=True)
    downloaded_bytes = 0
    for url, dest, _expected_size in files_to_download:
        if not force and dest.exists() and dest.stat().st_size > 0:
            downloaded_bytes += dest.stat().st_size
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        raw = http_get_bytes(url, timeout=60)
        dest.write_bytes(raw)
        downloaded_bytes += len(raw)

    return asset_id, "downloaded", downloaded_bytes


def discover_registry_assets() -> list[str]:
    """扫描 src/data/ 中所有 /models/<dir>/ 引用，实现缺啥补啥。"""
    pattern = re.compile(r"['\"]/models/([^/'\"]+)/")
    found: set[str] = set()
    for ts_file in (ROOT / "src" / "data").glob("*.ts"):
        found.update(pattern.findall(ts_file.read_text(encoding="utf-8")))
    for ts_file in (ROOT / "src" / "scene").glob("*.ts"):
        found.update(pattern.findall(ts_file.read_text(encoding="utf-8")))
    return sorted(found)


def main() -> None:
    parser = argparse.ArgumentParser(description="批量下载 Poly Haven CC0 实拍扫描 glTF 模型")
    parser.add_argument("assets", nargs="*", help="Poly Haven 资产 ID 列表，例如 alarm_clock_01 football")
    parser.add_argument("--res", default="1k", choices=["1k", "2k"], help="贴图分辨率（默认 1k，移动端流畅）")
    parser.add_argument("--force", action="store_true", help="强制重新下载覆盖已有文件")
    parser.add_argument("--sync-registry", action="store_true", help="自动扫描源码中引用的全部模型并补齐缺失项")
    parser.add_argument("--workers", type=int, default=4, help="并发下载线程数")
    args = parser.parse_args()

    asset_ids = list(args.assets)
    if args.sync_registry:
        asset_ids = sorted(set(asset_ids) | set(discover_registry_assets()))

    if not asset_ids:
        parser.print_help()
        sys.exit(1)

    print(f"Preparing {len(asset_ids)} Poly Haven CC0 model(s) at {args.res} -> {MODELS_DIR}")
    total_bytes = 0
    failed: list[tuple[str, str]] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        future_map = {pool.submit(fetch_asset, aid, args.res, args.force): aid for aid in asset_ids}
        for fut in concurrent.futures.as_completed(future_map):
            aid = future_map[fut]
            try:
                _, status, nbytes = fut.result()
                total_bytes += nbytes
                print(f"  [{status:10s}] {aid:26s} ({nbytes / 1024 / 1024:.2f} MB)")
            except Exception as err:
                failed.append((aid, str(err)))
                print(f"  [FAILED    ] {aid:26s} -> {err}", file=sys.stderr)

    print(f"\nSummary: {len(asset_ids) - len(failed)}/{len(asset_ids)} ready, total {total_bytes / 1024 / 1024:.2f} MB.")
    if failed:
        sys.exit(2)


if __name__ == "__main__":
    main()
