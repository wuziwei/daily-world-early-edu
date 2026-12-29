# 日常万物 · 规模化新增 3D 早教物品标准作业指南（SOP）

本系统已升级为**声明式单一数据源（Single-Source Item Registry）**，新增任意 Poly Haven CC0 棚拍扫描物品只需 **4 步**，**无需修改 `RealScanScene.ts`、`main.ts` 或 `languages.ts` 任何业务代码**。

---

## 第 1 步：挑选并一键拉取 Poly Haven CC0 模型

```bash
# 拉取 1 个或多个 1k 分辨率 CC0 棚拍扫描 .gltf 模型至 public/models/<asset_id>/
python3 scripts/fetch_polyhaven_models.py wooden_spoon pot_enamel_01 rubber_boots
```

也可随时校验并补齐源码中已引用的全部缺失模型：

```bash
python3 scripts/fetch_polyhaven_models.py --sync-registry
```

> 建议优先选择贴合 2–10 岁日常生活与科学认知的实体模型（总大小通常 0.4–3 MB，移动端秒加载）。

---

## 第 2 步：在主题蓝图包中追加 `ScanItemBlueprint`

按知识领域在 `src/data/packs/` 中打开已有包（或新建主题包如 `kitchenPack.ts` / `musicPack.ts` 并在 `src/data/realScanItems.ts` 中 `...NEW_PACK` 注册）：

- `src/data/packs/fruitPack.ts`：水果类
- `src/data/packs/foodLifePack.ts`：食材蔬菜、烘焙美食与日常器物
- `src/data/packs/sciencePack.ts`：科学探索仪器（光学 / 磁学 / 电学 / 测量）
- `src/data/packs/natureLifePack.ts`：自然生态、儿童玩趣与体育生活

每份 `ScanItemBlueprint` 一站式声明：
1. **元信息**：`id`、`name`、`pinyin`、`categoryId`、`aliases`、`valueTabTitle`
2. **3D 渲染参数 (`model`)**：
   - `url`：`/models/<asset_id>/<asset_id>_1k.gltf`
   - `targetSize`：通常 `2.2`–`2.85`
   - `standY`：可省略（引擎会按缩放后包围盒自动贴合木底座）
   - `defaultRotation`：可选 `[rx, ry, rz]`，用于让平放物体（如指南针、相机、海螺）以最佳角度迎向孩子
   - `splitAxis`：`'none' | 'x' | 'y'` 与可选 `cutFace`
3. **先认名开场句 (`intros`)**：普通话 `toddler / explorer / scientist` 三档初识句
4. **三大构成部位 (`parts`)**：每个部位均须包含：
   - 3D 空间锚点 `anchor: [x, y, z]`
   - 真正的三档分龄差异化文案（`toddlerDesc` / `explorerDesc` / `scientistDesc`）
   - 真正的三外语部位词卡（`en`、`yue`、`teochew`，**严禁**使用 `Outer/Inside/Core` 占位）
5. **分龄价值 (`nutrition`) 与双题趣味问答 (`quizzes`)**：前端会自动确定性乱序选项，只需把正确答案写在合理位置并标好 `correctIndex`。

---

## 第 3 步：一键增量合成四语神经语音

两个脚本均内置**文案摘要缓存（manifest）**与**鸡蛋 VoxCPM2 48kHz 保护列表**，仅增量合成新增或文案改动过的音频：

```bash
# 1. 合成普通话三档 / English / 粤语神经语音
python3 scripts/generate_voices.py

# 2. 离线合成潮汕话神经语音（依赖 models-tts/csy-teochew-tts/）
python3 scripts/generate_teochew_voices.py
```

---

## 第 4 步：自动化质检 + 生产编译验证

```bash
# 校验所有数据结构、四语质量、3D 模型引用与音频 100% 完整度
npm run check

# 验证 TypeScript 编译并刷新静态生产包
npm run build
```

---

## 推荐的下一批高价值扩充候选清单（Poly Haven CC0 实测可用）

| 领域 | 推荐 Poly Haven ID | 中文名称 | 核心早教知识点 |
| :--- | :--- | :--- | :--- |
| 烘焙食物 | `hamburger_buns` | 汉堡面包 | 酵母发酵、芝麻种子、均衡搭配 |
| 厨房生活 | `wooden_spoon` | 天然木勺 | 不伤锅涂层、杠杆与导热常识 |
| 厨房生活 | `pot_enamel_01` | 搪瓷汤锅 | 金属传热、热对流、防烫安全 |
| 厨房生活 | `vintage_electric_kettle` | 电水壶 | 100℃ 沸腾汽化、蒸汽防烫 |
| 日常服饰 | `rubber_boots` | 小雨靴 | 橡胶防水、鞋底防滑花纹与摩擦力 |
| 自然植物 | `potted_plant_01` | 盆栽绿植 | 光合作用、根茎叶吸水与照料生命 |
| 运动益智 | `baseball_01` | 棒球 | 缝线空气阻力、手眼协调 |
| 运动益智 | `chess_set` | 国际象棋 | 棋盘坐标、逻辑推演与规则意识 |
| 生活照明 | `desk_lamp_arm_01` | 折叠台灯 | 护眼坐姿照明、平行四边形连杆 |
| 工具机械 | `cross_pein_hammer` | 羊角锤 / 铁锤 | 动量冲击、安全用锤 |
