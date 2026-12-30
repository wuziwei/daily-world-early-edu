# 日常万物 · 3D 拟真日常生活早教系统（原型）

面向 **Apple TV (tvOS)、iOS (iPhone/iPad)、macOS、Android TV** 的多平台日常生活早教系统原型。核心聚焦**高质量拟真 3D 模型**，遵循「**先用各语言认物品名称 → 再交互拆解认识内部构成**」的儿童认知路径，提供 **2–10 岁分龄深度讲解**（`2–4岁` / `5–7岁` / `8–10岁`）及**四语自然神经语音教学**（普通话、English、粤语、潮汕话）。

## 核心特性

- **50 种日常实物（7 大生活与科学分类）**：
  - **水果（10）**：苹果、牛油果、猕猴桃、石榴、柠檬、青柠、雪梨、荔枝、香蕉、橘子
  - **食材蔬菜（5）**：标杆级可敲壳/剥壳/揭膜/掰蛋白/看蛋黄 3D 鸡蛋、核桃、洋葱、红薯、生姜
  - **烘焙美食（4）**：牛角包、胡萝卜蛋糕、草莓蛋糕、汉堡面包（支持纵切展示蓬松气孔截面）
  - **科学探索（10）**：放大镜、指南针、双筒望远镜、显微镜、照相机、LED 灯泡、卷尺、手电筒、笔记本电脑、扩音喇叭
  - **自然玩趣（8）**：大海螺、蒲公英、小黄鸭、足球、棒球、橄榄球、绿植盆栽、浇花水壶
  - **音乐与益智（4）**：尤克里里、国际象棋、木雕小象、手提小灯笼
  - **生活与身体（9）**：大磨牙（刷除牙菌斑+三层纵切）、中式茶具、复古怀表、天然木碗、棘轮扳手、小闹钟、灭火器、烧水壶、木勺
- **3 大 3D 互动学习游戏与成长激励**：
  - **🌑 3D 影子猜猜乐**：直接复用全局 WebGL 舞台实时渲染深蓝立体剪影，支持 360° 自由拖动观察，答对瞬间解锁真实原色 + 彩带庆祝 + 单词朗读。
  - **🎧 四语听音认词**：复用普通话 / English / 粤语 / 潮汕话独立纯净单词音频，按 2–4 岁与 5–10 岁自动分龄匹配听力认词挑战。
  - **🧺 生活分类小管家**：旋转观察 3D 实物并归类到 7 大生活与科学篮子中，累计 `⭐` 星星徽章、连对纪录与 `已探索 X/50` 进度（`localStorage` 本地持久化）。
- **可扩展单一数据源架构**：集成 46 套 Poly Haven CC0 真实棚拍扫描 `.gltf` 模型（支持 WebGL Stencil 像素级精准剖切与轮廓贴合距离场切面）+ 4 套精细程序化多层交互模型；全局单 `WebGLRenderer` 缓存池实现 0ms 瞬切。新增实物只需按主题蓝图包注册配置并运行拉取/合成脚本，详见 [docs/ADD_ITEM_GUIDE.md](./docs/ADD_ITEM_GUIDE.md)。
- **多端交互适配**：针对 iPad（横/竖屏）、iPhone（安全区避让 + 底部手势抽屉 Bottom Sheet + 游戏分屏无遮挡答题 + 沉浸全屏）、桌面浏览器与 TV 遥控器方向键做了专项交互优化。
- **四语神经语音与独立单词教学**：
  - `public/audio/` 内置全部 50 种实物的 **3,033 条**预合成四语 MP3，彻底分离「**只读物品名/单词**」与「**朗读完整介绍/例句**」两套语音，方便亲子单词教学；并支持家长在浏览器内录制潮汕话家庭原声覆盖；鸡蛋 6 条核心开场音保留 48kHz VoxCPM2 样音。
  - `scripts/test_voxcpm_egg.py` 提供基于开源 Apache-2.0 **OpenBMB/VoxCPM2（48kHz）** 的 Voice Design 与 Ultimate Cloning 实测脚本（含 Apple Silicon MPS `bfloat16` 加速）。

## 本地运行、质检与局域网真机预览

```bash
npm install
# 校验全部数据结构、四语部位词卡、3D 模型与音频 100% 完整度
npm run check
npm run build
# 启动生产静态预览（推荐用于 iPad / iPhone 局域网流畅访问）
npm run preview -- --host 0.0.0.0 --port 4173
```

在同一 Wi-Fi 下，用 iPad / iPhone 浏览器访问 `http://<本机局域网IP>:4173` 即可全屏体验。

## 资产拉取与语音合成流水线

本地模型权重目录 `models-tts/` 与虚拟环境 `.venv-voxcpm/` 不纳入 Git 跟踪，按需执行对应脚本即可自动化扩展新物品：

- `scripts/fetch_polyhaven_models.py`：一键拉取 Poly Haven CC0 1k 实拍 `.gltf` 模型（支持 `--sync-registry`）
- `scripts/generate_voices.py`：智能增量合成普通话分龄 / English / 粤语神经语音（自动保护鸡蛋 VoxCPM2 样音）
- `scripts/generate_teochew_voices.py`：基于 `CSY-Teochew-TTS-Edge` 离线增量合成潮汕话神经语音
- `scripts/verify_catalog.mjs`：全量数据、3D 模型与音频一致性校验（`npm run check`）
- `scripts/test_voxcpm_egg.py`：基于 `OpenBMB/VoxCPM2` 在本机生成 48kHz 对比样音

## 跨平台正式版架构

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)（Unity URP 单代码库覆盖 tvOS / iOS / macOS / Android TV + 混合 3D 资产管线 + 商用多语语音方案）。
