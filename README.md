# 日常万物 · 3D 拟真日常生活早教系统（原型）

面向 **Apple TV (tvOS)、iOS (iPhone/iPad)、macOS、Android TV** 的多平台日常生活早教系统原型。核心聚焦**高质量拟真 3D 模型**，遵循「**先用各语言认物品名称 → 再交互拆解认识内部构成**」的儿童认知路径，提供 **2–10 岁分龄深度讲解**（`2–4岁` / `5–7岁` / `8–10岁`）及**四语自然神经语音教学**（普通话、English、粤语、潮汕话）。

## 核心特性

- **23 种日常实物（4 大分类）**：
  - **水果（10）**：苹果、橘子、香蕉、牛油果、猕猴桃、石榴、柠檬、青柠、雪梨、荔枝
  - **食材蔬菜（5）**：标杆级可敲壳/剥壳/揭膜/掰蛋白/看蛋黄 3D 鸡蛋、核桃、洋葱、红薯、生姜
  - **烘焙美食（3）**：牛角包、胡萝卜蛋糕、草莓蛋糕
  - **生活与身体（5）**：大磨牙（刷除牙菌斑+三层纵切）、茶具、怀表、木碗、棘轮扳手
- **高拟真 3D 资产**：集成 19 个 Poly Haven CC0 真实棚拍扫描 `.gltf` 模型（保留真实外壳 + 实时硬件剖切面）与 4 个精细程序化交互模型，全局单 `WebGLRenderer` 缓存池实现 0ms 瞬切。
- **多端交互适配**：针对 iPad（横/竖屏）、iPhone（安全区避让 + 底部手势抽屉 Bottom Sheet + 沉浸全屏）、桌面浏览器与 TV 遥控器方向键做了专项交互优化。
- **四语神经语音与方言支持**：
  - `public/audio/` 内置全部 999 条预合成四语语音 MP3（普通话分龄 / English / 粤语 / 潮汕话），并支持家长在浏览器内录制家庭原声覆盖。
  - `scripts/test_voxcpm_egg.py` 提供基于开源 Apache-2.0 **OpenBMB/VoxCPM2（48kHz）** 的 Voice Design 与 Ultimate Cloning 实测脚本（含 Apple Silicon MPS `bfloat16` 加速）。

## 本地运行与局域网真机预览

```bash
npm install
npm run build
# 启动生产静态预览（推荐用于 iPad / iPhone 局域网流畅访问）
npm run preview -- --host 0.0.0.0 --port 4173
```

在同一 Wi-Fi 下，用 iPad / iPhone 浏览器访问 `http://<本机局域网IP>:4173` 即可全屏体验。

## 语音合成脚本说明

本地模型权重目录 `models-tts/` 与虚拟环境 `.venv-voxcpm/` 不纳入 Git 跟踪，按需执行对应脚本即可自动下载模型与生成音频：

- `scripts/generate_voices.py`：批量合成普通话分龄 / English / 粤语语音
- `scripts/generate_teochew_voices.py`：基于 `CSY-Teochew-TTS-Edge` 离线批量合成潮汕话语音
- `scripts/test_voxcpm_egg.py`：基于 `OpenBMB/VoxCPM2` 在本机生成 48kHz 对比样音

## 跨平台正式版架构

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)（Unity URP 单代码库覆盖 tvOS / iOS / macOS / Android TV + 混合 3D 资产管线 + 商用多语语音方案）。
