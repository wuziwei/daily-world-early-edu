import './styles.css';
import { SoundAndSpeechEngine } from './audio/soundEngine';
import { AGE_PROFILES, AgeGroup, EggPartId, EggStage, STAGE_ORDER } from './data/eggKnowledge';
import {
  ALL_DAILY_ITEMS,
  DailyItemDefinition,
  findDailyItem,
  ITEM_CATEGORIES,
  ITEM_MAP,
  ItemCategoryId,
  ItemId,
} from './data/itemsCatalog';
import { LanguageId, MULTILINGUAL_LEXICON, ZH_ITEM_INTROS } from './data/languages';
import { getFoodAnatomyProfile } from './data/foodAnatomy';
import { getRealScanModelConfig, isRealScanItem } from './data/realScanItems';
import {
  CATEGORY_META,
  createGameRound,
  GAME_MODES,
  GameModeId,
  GameRound,
  getPkOutcome,
  getRushMedal,
  PK_TOTAL_ROUNDS,
  PkPlayerRole,
  ProgressStore,
  RealCategoryId,
} from './game/gameEngine';
import { DailyItemScene, GenericHotspot, GenericSceneState, ProceduralItemId } from './scene/DailyItemScene';
import { EggScene, EggSceneState, ProjectedHotspot } from './scene/EggScene';
import { RealScanScene } from './scene/RealScanScene';
import { SharedStageRuntime } from './scene/sharedRuntime';
import { ShellVariety } from './scene/textures';

const ITEM_OVERVIEW_ID = '__item__';

/** 基于题目唯一 key 生成稳定选项顺序，确保选项不总是第一位且重渲染不抖动 */
function getShuffledOptionOrder(seedKey: string, length: number): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = length - 1; i > 0; i--) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = (hash >>> 0) % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

interface UnifiedViewState {
  stageIndex: number;
  selectedPart: string;
  xrayMode: boolean;
  progressCurrent: number;
  progressTotal: number;
  progressLabel: string;
  showProgress: boolean;
  showPeelAll: boolean;
  crackLeft: number;
  isSplitOpen: boolean;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

class EarlyEduApp {
  private currentItemId: ItemId = 'egg';
  private activeCategory: ItemCategoryId = 'all';
  private ageGroup: AgeGroup = 'explorer';
  private language: LanguageId = 'zh';
  private activeTab: 'structure' | 'nutrition' | 'quiz' = 'structure';
  private tvMode = false;
  private immersiveMode = false;
  private sheetOpen = false;
  private showLabels = true;
  private userAutoSpin = false;
  private stopDialectRecFn: (() => Promise<boolean>) | null = null;
  private quizAnswers = new Map<string, number>();

  private progressStore = new ProgressStore();
  private gameActive = false;
  private gameMode: GameModeId = 'silhouette';
  private currentRound: GameRound | null = null;
  private gameStreak = 0;
  private recentGameItems: string[] = [];
  private itemBeforeGame: ItemId = 'egg';
  private reviewMistakesOnly = false;
  private albumFilter: 'all' | 'unexplored' | 'explored' | 'missed' = 'all';
  private rushSecondsLeft = 60;
  private rushScore = 0;
  private rushFinished = false;
  private rushTimerId: number | null = null;
  private rushAutoNextId: number | null = null;

  private pkTurnIndex = 0;
  private pkKidScore = 0;
  private pkParentScore = 0;
  private pkFinished = false;

  private viewState: UnifiedViewState = {
    stageIndex: 0,
    selectedPart: ITEM_OVERVIEW_ID,
    xrayMode: false,
    progressCurrent: 0,
    progressTotal: 18,
    progressLabel: '',
    showProgress: false,
    showPeelAll: false,
    crackLeft: 3,
    isSplitOpen: false,
  };

  private audio = new SoundAndSpeechEngine();
  private runtime: SharedStageRuntime | null = null;
  private eggScene: EggScene | null = null;
  private dailySceneCache = new Map<ProceduralItemId, DailyItemScene>();
  private dailyScene: DailyItemScene | null = null;
  private realScanCache = new Map<string, RealScanScene>();
  private realScanScene: RealScanScene | null = null;

  private canvasHost = byId<HTMLDivElement>('canvas-host');
  private confettiLayerEl = byId<HTMLDivElement>('confetti-layer');
  private gameStageHudEl = byId<HTMLDivElement>('game-stage-hud');
  private gameStagePillEl = byId<HTMLSpanElement>('game-stage-pill');
  private gameTimerPillEl = byId<HTMLSpanElement>('game-timer-pill');
  private stageLoadingEl = byId<HTMLDivElement>('stage-loading');
  private stageLoadingTextEl = byId<HTMLSpanElement>('stage-loading-text');
  private hotspotsLayer = byId<HTMLDivElement>('hotspots-layer');
  private hotspotNodes = new Map<string, HTMLButtonElement>();

  private stageTitleEl = byId<HTMLHeadingElement>('stage-title');
  private stageHintEl = byId<HTMLParagraphElement>('stage-hint');
  private primaryCtaEl = byId<HTMLButtonElement>('btn-primary-action');
  private peelAllBtnEl = byId<HTMLButtonElement>('btn-peel-all');
  private peelProgressEl = byId<HTMLDivElement>('peel-progress-bar');
  private peelProgressTextEl = byId<HTMLSpanElement>('peel-progress-text');
  private peelFillEl = byId<HTMLDivElement>('peel-fill');
  private stageStepperEl = byId<HTMLElement>('stage-stepper');
  private eggVarietyGroupEl = byId<HTMLDivElement>('egg-variety-group');
  private cutAxisGroupEl = byId<HTMLDivElement>('cut-axis-group');
  private autoSpinBtnEl = byId<HTMLButtonElement>('btn-autospin');
  private dissectScrubberEl = byId<HTMLDivElement>('dissect-scrubber');
  private dissectRangeEl = byId<HTMLInputElement>('dissect-range');
  private dissectPctEl = byId<HTMLSpanElement>('dissect-pct');
  private anatomyCardEl = byId<HTMLElement>('anatomy-card');
  private anatomyTaxonomyEl = byId<HTMLSpanElement>('anatomy-taxonomy');
  private anatomyHighlightEl = byId<HTMLSpanElement>('anatomy-highlight');
  private anatomyOrganEl = byId<HTMLParagraphElement>('anatomy-organ');
  private anatomyLayersEl = byId<HTMLDivElement>('anatomy-layers');
  private anatomyInquiryEl = byId<HTMLParagraphElement>('anatomy-inquiry');
  private anatomyDualTipEl = byId<HTMLParagraphElement>('anatomy-dual-tip');

  private tvDockEl = byId<HTMLDivElement>('tv-dock');
  private tvHintEl = byId<HTMLSpanElement>('tv-hint-text');

  private gameToggleBtnEl = byId<HTMLButtonElement>('btn-game-mode');
  private badgeStarsEl = byId<HTMLElement>('badge-stars');
  private badgeExploredEl = byId<HTMLSpanElement>('badge-explored');
  private explorePanelEl = byId<HTMLDivElement>('explore-panel');
  private gamePanelEl = byId<HTMLElement>('game-panel');
  private gameStatStarsEl = byId<HTMLElement>('game-stat-stars');
  private gameStatStreakEl = byId<HTMLElement>('game-stat-streak');
  private gameStatExploredEl = byId<HTMLElement>('game-stat-explored');
  private gamePkBarEl = byId<HTMLDivElement>('game-pk-bar');
  private pkTeamKidEl = byId<HTMLDivElement>('pk-team-kid');
  private pkTeamParentEl = byId<HTMLDivElement>('pk-team-parent');
  private pkKidScoreEl = byId<HTMLElement>('pk-kid-score');
  private pkParentScoreEl = byId<HTMLElement>('pk-parent-score');
  private pkRoundBadgeEl = byId<HTMLSpanElement>('pk-round-badge');
  private pkTurnBannerEl = byId<HTMLParagraphElement>('pk-turn-banner');
  private gameReviewBannerEl = byId<HTMLDivElement>('game-review-banner');
  private gameReviewTextEl = byId<HTMLSpanElement>('game-review-text');
  private gameRushSummaryEl = byId<HTMLDivElement>('game-rush-summary');
  private rushMedalIconEl = byId<HTMLDivElement>('rush-medal-icon');
  private rushMedalTitleEl = byId<HTMLHeadingElement>('rush-medal-title');
  private rushScoreLineEl = byId<HTMLParagraphElement>('rush-score-line');
  private rushMedalTipEl = byId<HTMLParagraphElement>('rush-medal-tip');
  private rushRestartBtnEl = byId<HTMLButtonElement>('btn-rush-restart');
  private gamePromptCardEl = byId<HTMLDivElement>('game-prompt-card');
  private gamePromptTitleEl = byId<HTMLHeadingElement>('game-prompt-title');
  private gamePromptSubEl = byId<HTMLParagraphElement>('game-prompt-sub');
  private gameReplayBtnEl = byId<HTMLButtonElement>('btn-game-replay');
  private gameHintBtnEl = byId<HTMLButtonElement>('btn-game-hint');
  private gameHintBoxEl = byId<HTMLParagraphElement>('game-hint-box');
  private gameOptionsEl = byId<HTMLDivElement>('game-options');
  private gameFeedbackCardEl = byId<HTMLDivElement>('game-feedback-card');
  private gameFeedbackTextEl = byId<HTMLParagraphElement>('game-feedback-text');
  private gameNextActionsEl = byId<HTMLDivElement>('game-next-actions');
  private gameNextBtnEl = byId<HTMLButtonElement>('btn-game-next');

  private albumModalEl = byId<HTMLDivElement>('album-modal');
  private albumStatStarsEl = byId<HTMLElement>('album-stat-stars');
  private albumStatExploredEl = byId<HTMLElement>('album-stat-explored');
  private albumStatRushEl = byId<HTMLElement>('album-stat-rush');
  private albumStatMissedEl = byId<HTMLElement>('album-stat-missed');
  private albumOverallFillEl = byId<HTMLDivElement>('album-overall-fill');
  private albumCatBarsEl = byId<HTMLDivElement>('album-cat-bars');
  private albumGridEl = byId<HTMLDivElement>('album-grid');
  private startReviewGameBtnEl = byId<HTMLButtonElement>('btn-start-review-game');

  private ageHeadingEl = byId<HTMLHeadingElement>('age-stage-heading');
  private ageSubtitleEl = byId<HTMLParagraphElement>('age-stage-subtitle');
  private tabBtnStructureEl = byId<HTMLButtonElement>('tab-btn-structure');
  private tabBtnNutritionEl = byId<HTMLButtonElement>('tab-btn-nutrition');
  private partsSelectorEl = byId<HTMLDivElement>('parts-selector');
  private partTitleEl = byId<HTMLHeadingElement>('part-title');
  private partNicknameEl = byId<HTMLParagraphElement>('part-nickname');
  private partStructureEl = byId<HTMLParagraphElement>('part-structure');
  private partNutritionEl = byId<HTMLParagraphElement>('part-nutrition');
  private partFunfactEl = byId<HTMLParagraphElement>('part-funfact');

  private nutritionHeadlineEl = byId<HTMLHeadingElement>('nutrition-headline');
  private nutritionDailyTipEl = byId<HTMLParagraphElement>('nutrition-daily-tip');
  private nutritionListEl = byId<HTMLDivElement>('nutrition-list');
  private quizContainerEl = byId<HTMLDivElement>('quiz-container');

  private catalogBannerEl = byId<HTMLDivElement>('catalog-banner');
  private catalogTitleEl = byId<HTMLHeadingElement>('catalog-banner-title');
  private catalogDescEl = byId<HTMLParagraphElement>('catalog-banner-desc');
  private catalogLayersEl = byId<HTMLDivElement>('catalog-banner-layers');

  private langCardEl = byId<HTMLDivElement>('lang-card');
  private langWordTriggerEl = byId<HTMLButtonElement>('btn-lang-word-trigger');
  private langWordEl = byId<HTMLElement>('lang-word');
  private langPhoneticEl = byId<HTMLSpanElement>('lang-phonetic');
  private langSentenceEl = byId<HTMLParagraphElement>('lang-sentence');
  private langNoteEl = byId<HTMLParagraphElement>('lang-note');
  private langWordBtnEl = byId<HTMLButtonElement>('btn-lang-word');
  private langSpeakBtnEl = byId<HTMLButtonElement>('btn-lang-speak');
  private dialectRecBtnEl = byId<HTMLButtonElement>('btn-dialect-rec');

  private infoSheetEl = byId<HTMLElement>('info-sheet');
  private sheetBackdropEl = byId<HTMLDivElement>('sheet-backdrop');
  private openSheetBtnEl = byId<HTMLButtonElement>('btn-open-sheet');
  private teaserPartNameEl = byId<HTMLElement>('teaser-part-name');
  private teaserPartSubEl = byId<HTMLSpanElement>('teaser-part-sub');
  private mobileSearchBtnEl = byId<HTMLButtonElement>('btn-mobile-search');
  private fullscreenBtnEl = byId<HTMLButtonElement>('btn-fullscreen');
  private exitFullscreenBtnEl = byId<HTMLButtonElement>('btn-exit-fullscreen');

  constructor() {
    this.progressStore.markExplored(this.currentItemId);
    this.renderItemPickers();
    this.bindUIEvents();
    this.bindGameEvents();
    this.bindSheetAndFullscreen();
    this.bindKeyboardAndTVControls();

    // 先同步渲染首屏 UI，再延迟一帧挂载 WebGL 保证毫秒级开屏零闪烁
    this.rebuildItemChrome(this.getItem());
    this.renderAgeContent();
    this.renderState();
    this.renderProgressBadges();

    requestAnimationFrame(() => {
      this.initSharedRuntime();
      this.activateSceneForItem(this.currentItemId);
      // 错峰在后台静默预热其余 3 个高拟真程序化 3D 实物，确保首次点击切换也是 0ms 瞬开
      const preloadOrder: ProceduralItemId[] = ['orange', 'walnut', 'tooth'];
      preloadOrder.forEach((id, idx) => {
        window.setTimeout(() => {
          this.ensureDailyScene(id);
        }, 420 + idx * 320);
      });
    });
  }

  private initSharedRuntime(): void {
    if (this.runtime) return;
    try {
      this.runtime = new SharedStageRuntime(this.canvasHost);
    } catch {
      this.canvasHost.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:center;height:100%;padding:24px;text-align:center;color:#4a5b6c;">当前浏览器环境未启用 WebGL 渲染，请在支持 WebGL 的桌面或移动浏览器中打开体验高拟真 3D 实物模型。</div>';
    }
  }

  private getItem(): DailyItemDefinition {
    return ITEM_MAP[this.currentItemId];
  }

  private renderItemPickers(): void {
    const catBoxes = [
      byId<HTMLDivElement>('desktop-cat-tabs'),
      byId<HTMLDivElement>('mobile-cat-tabs'),
    ];
    for (const cBox of catBoxes) {
      cBox.innerHTML = '';
      for (const cat of ITEM_CATEGORIES) {
        const count =
          cat.id === 'all'
            ? ALL_DAILY_ITEMS.length
            : ALL_DAILY_ITEMS.filter((it) => it.categoryId === cat.id).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cat-tab-btn';
        btn.dataset.catId = cat.id;
        btn.textContent = `${cat.label} (${count})`;
        btn.classList.toggle('is-active', cat.id === this.activeCategory);
        btn.addEventListener('click', () => {
          this.activeCategory = cat.id;
          this.audio.playSelect();
          this.renderItemPickers();
        });
        cBox.appendChild(btn);
      }
    }

    const filtered =
      this.activeCategory === 'all'
        ? ALL_DAILY_ITEMS
        : ALL_DAILY_ITEMS.filter((it) => it.categoryId === this.activeCategory);

    const containers = [
      byId<HTMLDivElement>('desktop-item-picks'),
      byId<HTMLDivElement>('mobile-item-picks'),
    ];
    for (const box of containers) {
      box.innerHTML = '';
      for (const item of filtered) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'item-pick-btn';
        btn.dataset.itemId = item.id;
        btn.textContent = item.name;
        btn.addEventListener('click', () => {
          this.selectItem(item.id, true);
          document.body.classList.remove('is-mobile-search-open');
          this.mobileSearchBtnEl.setAttribute('aria-expanded', 'false');
        });
        box.appendChild(btn);
      }
    }

    // 同步 datalist 提示所有 23 种物品
    const dl = byId<HTMLDataListElement>('daily-suggestions');
    dl.innerHTML = ALL_DAILY_ITEMS.map((it) => `<option value="${it.name}"></option>`).join('');
    this.syncItemPickerActive();
  }

  private syncItemPickerActive(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-item-id]').forEach((btn) => {
      const active = btn.dataset.itemId === this.currentItemId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const name = this.getItem().name;
    this.mobileSearchBtnEl.textContent = `${name} ▾`;
    byId<HTMLInputElement>('term-input').value = this.gameActive ? '' : name;
  }

  /** 0ms 瞬切当前 3D 实物模型（共享单 WebGL 上下文 + 场景缓存复用） */
  private selectItem(itemId: ItemId, speakWord = false): void {
    if (this.currentItemId === itemId && this.runtime) {
      this.resetActiveScene();
      if (!this.gameActive) {
        this.progressStore.markExplored(itemId);
        this.renderProgressBadges();
      }
      if (speakWord) this.speakItemWord();
      return;
    }

    this.audio.stopSpeech();
    this.cancelDialectRecording();
    this.currentItemId = itemId;
    this.catalogBannerEl.hidden = true;

    const item = this.getItem();
    this.viewState = {
      stageIndex: 0,
      selectedPart: ITEM_OVERVIEW_ID,
      xrayMode: false,
      progressCurrent: 0,
      progressTotal: itemId === 'egg' ? 18 : itemId === 'orange' ? 8 : itemId === 'tooth' ? 6 : 0,
      progressLabel: '',
      showProgress: false,
      showPeelAll: false,
      crackLeft: AGE_PROFILES[this.ageGroup].tapsToCrack,
      isSplitOpen: false,
    };

    if (!this.gameActive) {
      this.progressStore.markExplored(itemId);
      this.renderProgressBadges();
    }

    this.syncItemPickerActive();
    this.rebuildItemChrome(item);
    this.renderAgeContent();
    this.renderState();
    this.activateSceneForItem(itemId);

    if (speakWord) {
      this.speakItemWord();
    }
  }

  private rebuildItemChrome(item: DailyItemDefinition): void {
    // 1. 重建 3D 标注点 DOM
    this.hotspotsLayer.innerHTML = '';
    this.hotspotNodes.clear();
    for (const part of item.parts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotspot-pin';
      btn.hidden = true;
      btn.innerHTML = `<span class="hotspot-dot" style="background:${part.color}"></span><span class="hotspot-name"></span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.focusActivePart(part.id);
        this.switchTab('structure');
      });
      this.hotspotsLayer.appendChild(btn);
      this.hotspotNodes.set(part.id, btn);
    }

    // 2. 重建底部 5 步真实流程条
    this.stageStepperEl.innerHTML = '';
    item.stages.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'step-item';
      btn.dataset.stageIdx = String(idx);
      btn.textContent = `${idx + 1}. ${st.shortName}`;
      btn.addEventListener('click', () => {
        this.jumpActiveStage(idx);
        this.audio.playSelect();
      });
      this.stageStepperEl.appendChild(btn);
    });

    // 3. 重建右侧部位选择器（第一项永远是「认识物品名称」，再是各个内部构成）
    this.partsSelectorEl.innerHTML = '';
    const introBtn = document.createElement('button');
    introBtn.type = 'button';
    introBtn.className = 'part-option';
    introBtn.dataset.partId = ITEM_OVERVIEW_ID;
    introBtn.innerHTML = `<span class="part-dot" style="background:#c96a08"></span><span class="part-opt-label">认识${ZH_ITEM_INTROS[item.id].word}</span>`;
    introBtn.addEventListener('click', () => {
      this.viewState.selectedPart = ITEM_OVERVIEW_ID;
      this.runtime?.snapCameraDefault();
      this.audio.playSelect();
      this.renderState();
      this.speakItemWord();
    });
    this.partsSelectorEl.appendChild(introBtn);

    for (const part of item.parts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part-option';
      btn.dataset.partId = part.id;
      btn.innerHTML = `<span class="part-dot" style="background:${part.color}"></span><span class="part-opt-label"></span>`;
      btn.addEventListener('click', () => {
        this.focusActivePart(part.id);
      });
      this.partsSelectorEl.appendChild(btn);
    }

    // 4. 更新物品专属控件与标签标题
    this.eggVarietyGroupEl.hidden = !item.hasVarietyToggle;
    this.tabBtnStructureEl.textContent = `${item.name}构成`;
    this.tabBtnNutritionEl.textContent = item.valueTabTitle;
  }

  private ensureEggScene(): EggScene | null {
    if (!this.runtime) return null;
    if (this.eggScene) return this.eggScene;
    this.eggScene = new EggScene(
      this.runtime,
      {
        onStateChange: (s: EggSceneState) => {
          const stageIndex = STAGE_ORDER.indexOf(s.stage);
          const preserveOverview = stageIndex === 0 && this.viewState.selectedPart === ITEM_OVERVIEW_ID;
          this.viewState = {
            stageIndex,
            selectedPart: preserveOverview ? ITEM_OVERVIEW_ID : s.selectedPart,
            xrayMode: s.xrayMode,
            progressCurrent: s.peeledCount,
            progressTotal: s.totalShards,
            progressLabel: `已剥离 ${s.peeledCount} / ${s.totalShards} 片蛋壳`,
            showProgress: s.stage === 'peeling',
            showPeelAll: s.stage === 'peeling',
            crackLeft: Math.max(1, s.tapsToCrack - s.crackClicks),
            isSplitOpen: s.albumenSplit,
          };
          this.renderState();
        },
        onTapShell: (_lvl, reachedPeeling) => {
          if (reachedPeeling) {
            this.audio.playCrack();
            this.speakStage(2);
          } else {
            this.audio.playTap(1);
            this.speakStage(1);
          }
        },
        onPeelShard: (peeledCount, totalShards, allDone) => {
          this.audio.playPeel(peeledCount / Math.max(1, totalShards));
          if (allDone) {
            window.setTimeout(() => {
              this.audio.playSelect();
              this.speakStage(3);
            }, 260);
          }
        },
        onPeelMembrane: () => {
          this.audio.playMembrane();
          window.setTimeout(() => {
            this.audio.playSplit();
            this.audio.playCelebrate();
            this.speakStage(4);
          }, 320);
        },
        onToggleSplit: () => this.audio.playSplit(),
        onSelectPart: (partId) => {
          this.audio.playSelect();
          this.speakPart(partId);
        },
        onHotspotsUpdate: (hs: ProjectedHotspot[]) => this.updateHotspotsDOM(hs),
      },
      AGE_PROFILES[this.ageGroup].tapsToCrack
    );
    return this.eggScene;
  }

  private ensureDailyScene(itemId: ProceduralItemId): DailyItemScene | null {
    if (!this.runtime) return null;
    const cached = this.dailySceneCache.get(itemId);
    if (cached) return cached;

    const scene = new DailyItemScene(this.runtime, itemId, {
      onStateChange: (s: GenericSceneState) => {
        const showProg =
          (itemId === 'orange' && (s.stageIndex === 1 || s.stageIndex === 2)) ||
          (itemId === 'tooth' && (s.stageIndex === 0 || s.stageIndex === 1));
        const preserveOverview = s.stageIndex === 0 && this.viewState.selectedPart === ITEM_OVERVIEW_ID;
        this.viewState = {
          stageIndex: s.stageIndex,
          selectedPart: preserveOverview ? ITEM_OVERVIEW_ID : s.selectedPart,
          xrayMode: s.xrayMode,
          progressCurrent: s.progressCurrent,
          progressTotal: s.progressTotal,
          progressLabel: s.progressLabel,
          showProgress: showProg && s.progressTotal > 0,
          showPeelAll: showProg && s.progressTotal > 0,
          crackLeft: 0,
          isSplitOpen: s.isSplitOpen,
        };
        this.renderState();
      },
      onActionSound: (kind, ratio = 0.5) => {
        if (kind === 'tap') this.audio.playTap(1);
        else if (kind === 'crack') this.audio.playCrack();
        else if (kind === 'peel') this.audio.playPeel(ratio);
        else if (kind === 'membrane') this.audio.playMembrane();
        else if (kind === 'split') this.audio.playSplit();
        else if (kind === 'celebrate') this.audio.playCelebrate();
      },
      onStageReached: (idx) => this.speakStage(idx),
      onSelectPart: (partId) => {
        this.audio.playSelect();
        this.speakPart(partId);
      },
      onHotspotsUpdate: (hs: GenericHotspot[]) => this.updateHotspotsDOM(hs),
    });
    this.dailySceneCache.set(itemId, scene);
    return scene;
  }

  private setStageLoadingState(loading: boolean, errorMessage?: string): void {
    if (errorMessage) {
      this.stageLoadingEl.hidden = false;
      this.stageLoadingEl.classList.add('is-error');
      this.stageLoadingTextEl.textContent = errorMessage;
      return;
    }
    this.stageLoadingEl.classList.remove('is-error');
    this.stageLoadingEl.hidden = !loading;
    if (loading) {
      this.stageLoadingTextEl.textContent = this.gameActive
        ? '正在准备 3D 神秘物品…'
        : `正在加载 ${this.getItem().name} 实拍 3D 模型…`;
    }
  }

  private readonly maxCachedRealScans = 14;

  private ensureRealScanScene(itemId: string): RealScanScene | null {
    if (!this.runtime) return null;
    const cached = this.realScanCache.get(itemId);
    if (cached) {
      // 刷新 LRU 热度顺序，常用物品 0ms 瞬切
      this.realScanCache.delete(itemId);
      this.realScanCache.set(itemId, cached);
      return cached;
    }

    const modelConfig = getRealScanModelConfig(itemId);
    if (!modelConfig) return null;

    // 超出缓存上限时优雅淘汰最早未使用的 3D 场景并释放显存（保障 iPhone / iPad 流畅浏览 130+ 物品）
    while (this.realScanCache.size >= this.maxCachedRealScans) {
      const oldestKey = this.realScanCache.keys().next().value;
      if (!oldestKey || oldestKey === itemId) break;
      const oldestScene = this.realScanCache.get(oldestKey);
      this.realScanCache.delete(oldestKey);
      oldestScene?.dispose();
    }

    const scene = new RealScanScene(this.runtime, itemId, modelConfig, {
      onStateChange: (s: GenericSceneState) => {
        const preserveOverview = s.stageIndex === 0 && this.viewState.selectedPart === ITEM_OVERVIEW_ID;
        this.viewState = {
          stageIndex: s.stageIndex,
          selectedPart: preserveOverview ? ITEM_OVERVIEW_ID : s.selectedPart,
          xrayMode: s.xrayMode,
          progressCurrent: 0,
          progressTotal: 0,
          progressLabel: '',
          showProgress: false,
          showPeelAll: false,
          crackLeft: 0,
          isSplitOpen: s.isSplitOpen,
        };
        this.renderState();
      },
      onActionSound: (kind, ratio = 0.5) => {
        if (kind === 'tap') {
          if (!this.audio.playItemEffect(itemId)) {
            this.audio.playTap(1);
          }
        } else if (kind === 'crack') this.audio.playCrack();
        else if (kind === 'peel') this.audio.playPeel(ratio);
        else if (kind === 'membrane') this.audio.playMembrane();
        else if (kind === 'split') this.audio.playSplit();
        else if (kind === 'celebrate') this.audio.playCelebrate();
      },
      onStageReached: (idx) => this.speakStage(idx),
      onSelectPart: (partId) => {
        this.audio.playSelect();
        this.speakPart(partId);
      },
      onHotspotsUpdate: (hs: GenericHotspot[]) => this.updateHotspotsDOM(hs),
      onLoadingChange: (loading, errorMessage) => this.setStageLoadingState(loading, errorMessage),
      onDissectChange: () => this.syncDissectUI(),
    });
    this.realScanCache.set(itemId, scene);
    return scene;
  }

  private activateSceneForItem(itemId: ItemId): void {
    if (!this.runtime) return;
    this.eggScene?.setActive(false);
    this.dailySceneCache.forEach((sc) => sc.setActive(false));
    this.realScanCache.forEach((sc) => sc.setActive(false));
    this.dailyScene = null;
    this.realScanScene = null;
    this.setStageLoadingState(false);

    if (itemId === 'egg') {
      this.ensureEggScene()?.setActive(true);
    } else if (isRealScanItem(itemId)) {
      const target = this.ensureRealScanScene(itemId);
      this.realScanScene = target;
      target?.setActive(true);
    } else {
      const target = this.ensureDailyScene(itemId as ProceduralItemId);
      this.dailyScene = target;
      target?.setActive(true);
    }
    this.syncDissectUI();
  }

  private performActivePrimaryAction(): void {
    if (this.currentItemId === 'egg') this.eggScene?.performPrimaryAction();
    else if (this.realScanScene) this.realScanScene.performPrimaryAction();
    else this.dailyScene?.performPrimaryAction();
  }

  private peelAllActive(): void {
    if (this.currentItemId === 'egg') this.eggScene?.peelAllRemaining();
    else this.dailyScene?.peelAllRemaining();
  }

  private resetActiveScene(): void {
    this.viewState.selectedPart = ITEM_OVERVIEW_ID;
    this.userAutoSpin = false;
    this.runtime?.setAutoSpin(false);
    if (this.currentItemId === 'egg') this.eggScene?.reset();
    else if (this.realScanScene) this.realScanScene.reset();
    else this.dailyScene?.reset();
    this.syncDissectUI();
    this.renderState();
  }

  private setActiveXray(enabled: boolean): void {
    if (this.currentItemId === 'egg') this.eggScene?.setXrayMode(enabled);
    else if (this.realScanScene) this.realScanScene.setXrayMode(enabled);
    else this.dailyScene?.setXrayMode(enabled);
  }

  private setActiveSilhouette(enabled: boolean): void {
    if (this.currentItemId === 'egg') this.eggScene?.setSilhouetteMode(enabled);
    else if (this.realScanScene) this.realScanScene.setSilhouetteMode(enabled);
    else this.dailyScene?.setSilhouetteMode(enabled);
  }

  private clearAllSilhouettes(): void {
    this.eggScene?.setSilhouetteMode(false);
    this.dailySceneCache.forEach((sc) => sc.setSilhouetteMode(false));
    this.realScanCache.forEach((sc) => sc.setSilhouetteMode(false));
  }

  private jumpActiveStage(idx: number): void {
    if (idx === 0) {
      this.viewState.selectedPart = ITEM_OVERVIEW_ID;
    } else if (this.viewState.selectedPart === ITEM_OVERVIEW_ID) {
      this.viewState.selectedPart = this.getItem().parts[0].id;
    }
    if (this.currentItemId === 'egg') {
      const stage = STAGE_ORDER[Math.max(0, Math.min(STAGE_ORDER.length - 1, idx))] as EggStage;
      this.eggScene?.jumpToStage(stage);
    } else if (this.realScanScene) {
      this.realScanScene.jumpToStage(idx, false);
    } else {
      this.dailyScene?.jumpToStage(idx, false);
    }
  }

  private focusActivePart(partId: string): void {
    this.viewState.selectedPart = partId;
    if (this.currentItemId === 'egg') this.eggScene?.focusPart(partId as EggPartId);
    else if (this.realScanScene) this.realScanScene.focusPart(partId, true);
    else this.dailyScene?.focusPart(partId, true);
  }

  private rotateActive(dx: number, dy: number): void {
    this.runtime?.rotateBy(dx, dy);
  }

  private zoomActive(factor: number): void {
    this.runtime?.zoomBy(factor);
  }

  // =========================================================================
  // 多语言与多语音核心播报逻辑（普通话 / English / 粤语 / 潮汕话亲子原声）
  // =========================================================================
  private getStageClipKey(stageIdx: number): string {
    const item = this.getItem();
    const stageId = item.stages[stageIdx]?.id ?? item.stages[0].id;
    return this.currentItemId === 'egg'
      ? `stage_${this.ageGroup}_${stageId}`
      : `${this.currentItemId}_stage_${this.ageGroup}_${stageId}`;
  }

  private getPartClipKey(partId: string): string {
    return this.currentItemId === 'egg'
      ? `part_${this.ageGroup}_${partId}`
      : `${this.currentItemId}_part_${this.ageGroup}_${partId}`;
  }

  private getNutritionClipKey(): string {
    return this.currentItemId === 'egg'
      ? `nutrition_${this.ageGroup}`
      : `${this.currentItemId}_nutrition_${this.ageGroup}`;
  }

  private getQuizClipKey(qIdx: number): string {
    return this.currentItemId === 'egg'
      ? `quiz_${this.ageGroup}_${qIdx}`
      : `${this.currentItemId}_quiz_${this.ageGroup}_${qIdx}`;
  }

  /** 纯单词认读：只播报物品本身的名称（支持四语与潮汕家长原声），专供儿童识字/单词跟读教学 */
  private speakItemWord(): void {
    if (this.language === 'en' || this.language === 'yue') {
      const lex = MULTILINGUAL_LEXICON[this.currentItemId].item[this.language];
      this.audio.speak(
        lex.word,
        this.ageGroup,
        `word_${this.language}_${this.currentItemId}`,
        this.language === 'en' ? 'en-US' : 'zh-HK'
      );
      return;
    }
    if (this.language === 'teochew') {
      const recKey = `teochew_${this.currentItemId}_item`;
      if (this.audio.hasCustomRecording(recKey)) {
        this.audio.speak('', this.ageGroup, recKey);
      } else {
        const lex = MULTILINGUAL_LEXICON[this.currentItemId].item.teochew;
        this.audio.speak(lex.word, this.ageGroup, `word_teochew_${this.currentItemId}`, 'zh-CN');
      }
      return;
    }

    const intro = ZH_ITEM_INTROS[this.currentItemId];
    this.audio.speak(intro.word, this.ageGroup, `word_zh_${this.currentItemId}`, 'zh-CN');
  }

  /** 纯单词认读：根据当前选中状态，只读物品名称或只读当前构成部位词（绝不连带朗读整段介绍） */
  private speakCurrentWord(): void {
    const partId = this.viewState.selectedPart;
    if (partId === ITEM_OVERVIEW_ID) {
      this.speakItemWord();
      return;
    }
    if (this.language === 'en' || this.language === 'yue') {
      const lex = MULTILINGUAL_LEXICON[this.currentItemId].parts[partId]?.[this.language];
      if (lex) {
        this.audio.speak(
          lex.word,
          this.ageGroup,
          `word_${this.language}_${this.currentItemId}_part_${partId}`,
          this.language === 'en' ? 'en-US' : 'zh-HK'
        );
        return;
      }
      this.speakItemWord();
      return;
    }
    if (this.language === 'teochew') {
      const recKey = `teochew_${this.currentItemId}_${partId}`;
      if (this.audio.hasCustomRecording(recKey)) {
        this.audio.speak('', this.ageGroup, recKey);
      } else {
        const lex = MULTILINGUAL_LEXICON[this.currentItemId].parts[partId]?.teochew;
        this.audio.speak(
          lex?.word ?? '',
          this.ageGroup,
          `word_teochew_${this.currentItemId}_part_${partId}`,
          'zh-CN'
        );
      }
      return;
    }

    const part = this.getItem().parts.find((p) => p.id === partId);
    if (!part) {
      this.speakItemWord();
      return;
    }
    const cleanName = part.content.explorer.name.replace(/[（(][^）)]*[）)]/g, '').trim();
    this.audio.speak(cleanName, this.ageGroup, `word_zh_${this.currentItemId}_part_${partId}`, 'zh-CN');
  }

  /** 完整介绍播报：朗读物品的完整分龄介绍或外语/方言完整例句 */
  private speakItemNameIntro(): void {
    if (this.language === 'en' || this.language === 'yue') {
      const lex = MULTILINGUAL_LEXICON[this.currentItemId].item[this.language];
      this.audio.speak(
        `${lex.word}. ${lex.sentence}`,
        this.ageGroup,
        `lang_${this.language}_${this.currentItemId}_item`,
        this.language === 'en' ? 'en-US' : 'zh-HK'
      );
      return;
    }
    if (this.language === 'teochew') {
      const recKey = `teochew_${this.currentItemId}_item`;
      if (this.audio.hasCustomRecording(recKey)) {
        this.audio.speak('', this.ageGroup, recKey);
      } else {
        const lex = MULTILINGUAL_LEXICON[this.currentItemId].item.teochew;
        this.audio.speak(lex.sentence, this.ageGroup, `lang_teochew_${this.currentItemId}_item`, 'zh-CN');
      }
      return;
    }

    const intro = ZH_ITEM_INTROS[this.currentItemId];
    this.audio.speak(
      intro.introByAge[this.ageGroup],
      this.ageGroup,
      `item_intro_${this.ageGroup}_${this.currentItemId}`,
      'zh-CN'
    );
  }

  private speakStage(stageIdx: number): void {
    if (stageIdx === 0) {
      this.speakItemWord();
      return;
    }
    if (this.language === 'en' || this.language === 'yue') {
      const lex = MULTILINGUAL_LEXICON[this.currentItemId].item[this.language];
      this.audio.speak(
        lex.sentence,
        this.ageGroup,
        `lang_${this.language}_${this.currentItemId}_item`,
        this.language === 'en' ? 'en-US' : 'zh-HK'
      );
      return;
    }
    if (this.language === 'teochew') {
      const isOverview = this.viewState.selectedPart === ITEM_OVERVIEW_ID;
      const suffix = isOverview ? 'item' : this.viewState.selectedPart;
      const recKey = `teochew_${this.currentItemId}_${suffix}`;
      if (this.audio.hasCustomRecording(recKey)) {
        this.audio.speak('', this.ageGroup, recKey);
      } else {
        const aiKey = isOverview
          ? `lang_teochew_${this.currentItemId}_item`
          : `lang_teochew_${this.currentItemId}_part_${this.viewState.selectedPart}`;
        const lex = MULTILINGUAL_LEXICON[this.currentItemId].item.teochew;
        this.audio.speak(lex.sentence, this.ageGroup, aiKey, 'zh-CN');
      }
      return;
    }

    const item = this.getItem();
    const st = item.stages[stageIdx];
    if (!st) return;
    this.audio.speak(st.instruction[this.ageGroup].narration, this.ageGroup, this.getStageClipKey(stageIdx), 'zh-CN');
  }

  private speakPart(partId: string): void {
    if (partId === ITEM_OVERVIEW_ID) {
      this.speakItemNameIntro();
      return;
    }
    if (this.language === 'en' || this.language === 'yue') {
      const lex = MULTILINGUAL_LEXICON[this.currentItemId].parts[partId]?.[this.language];
      if (lex) {
        this.audio.speak(
          `${lex.word}. ${lex.sentence}`,
          this.ageGroup,
          `lang_${this.language}_${this.currentItemId}_part_${partId}`,
          this.language === 'en' ? 'en-US' : 'zh-HK'
        );
        return;
      }
    }
    if (this.language === 'teochew') {
      const recKey = `teochew_${this.currentItemId}_${partId}`;
      if (this.audio.hasCustomRecording(recKey)) {
        this.audio.speak('', this.ageGroup, recKey);
      } else {
        const lex = MULTILINGUAL_LEXICON[this.currentItemId].parts[partId]?.teochew;
        this.audio.speak(
          lex?.sentence ?? '',
          this.ageGroup,
          `lang_teochew_${this.currentItemId}_part_${partId}`,
          'zh-CN'
        );
      }
      return;
    }

    const part = this.getItem().parts.find((p) => p.id === partId);
    if (!part) return;
    this.audio.speak(part.content[this.ageGroup].narration, this.ageGroup, this.getPartClipKey(partId), 'zh-CN');
  }

  private cancelDialectRecording(): void {
    if (this.stopDialectRecFn) {
      void this.stopDialectRecFn();
      this.stopDialectRecFn = null;
      this.dialectRecBtnEl.classList.remove('is-recording');
    }
  }

  private bindUIEvents(): void {
    const searchForm = byId<HTMLFormElement>('search-form');
    const termInput = byId<HTMLInputElement>('term-input');
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSearch(termInput.value);
      document.body.classList.remove('is-mobile-search-open');
      this.mobileSearchBtnEl.setAttribute('aria-expanded', 'false');
    });

    this.mobileSearchBtnEl.addEventListener('click', () => {
      const opening = !document.body.classList.contains('is-mobile-search-open');
      document.body.classList.toggle('is-mobile-search-open', opening);
      this.mobileSearchBtnEl.setAttribute('aria-expanded', String(opening));
    });

    byId<HTMLButtonElement>('btn-back-current').addEventListener('click', () => {
      this.catalogBannerEl.hidden = true;
      termInput.value = this.getItem().name;
      this.audio.playSelect();
    });

    // 2-10 岁分龄切换
    document.querySelectorAll<HTMLButtonElement>('[data-age]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setAgeGroup(btn.dataset.age as AgeGroup);
      });
    });

    // 多语言 / 方言教学切换
    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang as LanguageId;
        this.setLanguage(nextLang);
      });
    });

    // 单独只读名称/单词（点词条本身或「读名称/读单词」按钮）
    this.langWordTriggerEl.addEventListener('click', () => {
      this.speakCurrentWord();
    });
    this.langWordBtnEl.addEventListener('click', () => {
      this.speakCurrentWord();
    });

    // 单独朗读完整介绍 / 例句
    this.langSpeakBtnEl.addEventListener('click', () => {
      this.speakPart(this.viewState.selectedPart);
    });

    // 潮汕话亲子原声录制按钮（支持先录物品名称，再录各个构成部位）
    this.dialectRecBtnEl.addEventListener('click', async () => {
      const suffix = this.viewState.selectedPart === ITEM_OVERVIEW_ID ? 'item' : this.viewState.selectedPart;
      const recKey = `teochew_${this.currentItemId}_${suffix}`;
      if (this.stopDialectRecFn) {
        const stop = this.stopDialectRecFn;
        this.stopDialectRecFn = null;
        this.dialectRecBtnEl.classList.remove('is-recording');
        const ok = await stop();
        if (ok) {
          this.audio.playCelebrate();
          this.renderLanguageCard();
          this.audio.speak('', this.ageGroup, recKey);
        }
        return;
      }

      try {
        this.stopDialectRecFn = await this.audio.startDialectRecording(recKey);
        this.dialectRecBtnEl.classList.add('is-recording');
        this.dialectRecBtnEl.textContent = '停止并保存';
        this.langNoteEl.hidden = false;
        this.langNoteEl.textContent = '正在录音，请用家里地道潮汕话读出当前词语，再点击“停止并保存”。';
      } catch (err) {
        this.langNoteEl.hidden = false;
        this.langNoteEl.textContent =
          err instanceof Error ? err.message : '浏览器未授权麦克风（局域网 HTTP 下 iPad 浏览器限制录音，可在 Mac 本机 localhost 录制）。';
      }
    });

    // 语音与音效开关
    const soundBtn = byId<HTMLButtonElement>('btn-sound');
    soundBtn.addEventListener('click', () => {
      const nextMuted = !this.audio.isMuted();
      this.audio.setMuted(nextMuted);
      soundBtn.classList.toggle('is-active', !nextMuted);
      soundBtn.setAttribute('aria-pressed', String(!nextMuted));
      soundBtn.textContent = nextMuted ? '静音' : '语音开';
    });

    // TV 遥控模式开关
    const tvBtn = byId<HTMLButtonElement>('btn-tv');
    tvBtn.addEventListener('click', () => {
      this.tvMode = !this.tvMode;
      document.body.classList.toggle('is-tv-mode', this.tvMode);
      tvBtn.classList.toggle('is-active', this.tvMode);
      tvBtn.setAttribute('aria-pressed', String(this.tvMode));
      this.tvDockEl.hidden = !this.tvMode;
      this.audio.playSelect();
      this.renderState();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-tv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.tv;
        if (key === 'left') this.rotateActive(-0.36, 0);
        if (key === 'right') this.rotateActive(0.36, 0);
        if (key === 'up') this.rotateActive(0, -0.22);
        if (key === 'down') this.rotateActive(0, 0.22);
        if (key === 'ok') this.performActivePrimaryAction();
      });
    });

    // 土鸡蛋 / 白壳蛋切换
    document.querySelectorAll<HTMLButtonElement>('[data-variety]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const variety = btn.dataset.variety as ShellVariety;
        this.eggScene?.setShellVariety(variety);
        document.querySelectorAll<HTMLButtonElement>('[data-variety]').forEach((b) => {
          const active = b.dataset.variety === variety;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        this.audio.playSelect();
      });
    });

    // 纵切 / 横切 双切面方向实时切换
    document.querySelectorAll<HTMLButtonElement>('[data-cut-axis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const axis = btn.dataset.cutAxis as 'x' | 'y';
        this.realScanScene?.setCutAxis(axis);
        this.syncDissectUI();
      });
    });

    // 360° 慢速自转展示开关（全站 130 种 3D 实物通用）
    this.autoSpinBtnEl.addEventListener('click', () => {
      this.userAutoSpin = !this.userAutoSpin;
      this.runtime?.setAutoSpin(this.userAutoSpin, 1.35);
      this.syncDissectUI();
      this.audio.playSelect();
    });

    // 3D 连续拆解滑块（0% 完整 → 50% 切开剖面 → 100% 3D 生物核心立体拆出）
    this.dissectRangeEl.addEventListener('input', () => {
      const pct = Number(this.dissectRangeEl.value);
      this.realScanScene?.setDissectLevel(pct / 100, true);
    });

    // 3D 拆解三档快捷按钮（完整 / 切开剖面 / 立体拆解）
    document.querySelectorAll<HTMLButtonElement>('[data-dissect-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pct = Number(btn.dataset.dissectPreset);
        const stageIdx = pct === 0 ? 0 : pct === 50 ? 1 : 2;
        if (this.realScanScene) {
          const item = this.getItem();
          if (stageIdx === 0) {
            this.viewState.selectedPart = ITEM_OVERVIEW_ID;
          } else {
            this.viewState.selectedPart = item.parts[Math.min(stageIdx, item.parts.length - 1)].id;
          }
          this.realScanScene.jumpToStage(stageIdx, true);
          this.syncDissectUI();
        }
      });
    });

    // 透视与标注开关
    byId<HTMLButtonElement>('btn-xray').addEventListener('click', () => {
      this.setActiveXray(!this.viewState.xrayMode);
      this.audio.playSelect();
    });

    const labelsBtn = byId<HTMLButtonElement>('btn-labels');
    labelsBtn.addEventListener('click', () => {
      this.showLabels = !this.showLabels;
      labelsBtn.classList.toggle('is-active', this.showLabels);
      labelsBtn.setAttribute('aria-pressed', String(this.showLabels));
      if (!this.showLabels) {
        this.hotspotNodes.forEach((n) => {
          n.hidden = true;
        });
      }
      this.audio.playSelect();
    });

    // 底部操作按钮
    this.primaryCtaEl.addEventListener('click', () => this.performActivePrimaryAction());
    this.peelAllBtnEl.addEventListener('click', () => this.peelAllActive());
    byId<HTMLButtonElement>('btn-reset').addEventListener('click', () => {
      this.resetActiveScene();
      this.audio.playSelect();
    });

    // 右侧 Tab 切换
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.dataset.tab as 'structure' | 'nutrition' | 'quiz');
      });
    });

    // 朗读按钮
    byId<HTMLButtonElement>('btn-speak').addEventListener('click', () => {
      if (this.language !== 'zh') {
        this.speakPart(this.viewState.selectedPart);
        return;
      }
      if (this.activeTab === 'nutrition') {
        const overview = this.getItem().nutrition[this.ageGroup];
        this.audio.speak(`${overview.headline}。${overview.dailyTip}`, this.ageGroup, this.getNutritionClipKey(), 'zh-CN');
        return;
      }
      this.speakPart(this.viewState.selectedPart);
    });
  }

  private bindSheetAndFullscreen(): void {
    const setSheet = (open: boolean) => {
      this.sheetOpen = open;
      document.body.classList.toggle('is-sheet-open', open);
      this.sheetBackdropEl.hidden = !open;
      this.openSheetBtnEl.setAttribute('aria-expanded', String(open));
      this.infoSheetEl.style.transform = '';
    };

    this.openSheetBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      setSheet(true);
    });
    byId<HTMLButtonElement>('btn-close-sheet').addEventListener('click', () => setSheet(false));
    this.sheetBackdropEl.addEventListener('click', () => setSheet(false));

    const dragHandle = byId<HTMLDivElement>('sheet-drag-handle');
    let dragStartY = 0;
    let dragging = false;

    dragHandle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      dragging = true;
      dragStartY = e.clientY;
      document.body.classList.add('is-sheet-dragging');
      dragHandle.setPointerCapture(e.pointerId);
    });
    dragHandle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = Math.max(0, e.clientY - dragStartY);
      this.infoSheetEl.style.transform = `translateY(${dy}px)`;
    });
    const finishDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-sheet-dragging');
      if (e.clientY - dragStartY > 90) setSheet(false);
      else this.infoSheetEl.style.transform = '';
    };
    dragHandle.addEventListener('pointerup', finishDrag);
    dragHandle.addEventListener('pointercancel', finishDrag);

    let teaserStartY = 0;
    this.openSheetBtnEl.addEventListener('pointerdown', (e) => {
      teaserStartY = e.clientY;
    });
    this.openSheetBtnEl.addEventListener('pointerup', (e) => {
      if (teaserStartY - e.clientY > 28) setSheet(true);
    });

    const applyImmersive = (enabled: boolean) => {
      this.immersiveMode = enabled;
      document.body.classList.toggle('is-immersive', enabled);
      this.fullscreenBtnEl.classList.toggle('is-active', enabled);
      this.fullscreenBtnEl.setAttribute('aria-pressed', String(enabled));
      this.exitFullscreenBtnEl.hidden = !enabled;
      if (enabled) {
        setSheet(false);
        document.body.classList.remove('is-mobile-search-open');
        const el = document.documentElement;
        if (el.requestFullscreen && !document.fullscreenElement) {
          void el.requestFullscreen().catch(() => {});
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    };

    this.fullscreenBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      applyImmersive(!this.immersiveMode);
    });
    this.exitFullscreenBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      applyImmersive(false);
    });
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && this.immersiveMode) applyImmersive(false);
    });
  }

  private bindKeyboardAndTVControls(): void {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          this.rotateActive(-0.28, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.rotateActive(0.28, 0);
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.rotateActive(0, -0.18);
          break;
        case 'ArrowDown':
          e.preventDefault();
          this.rotateActive(0, 0.18);
          break;
        case ' ':
        case 'Enter':
          if (tag !== 'BUTTON') {
            e.preventDefault();
            if (this.gameActive) {
              if (!this.rushFinished && !this.pkFinished && (this.currentRound?.solved || this.currentRound?.failed)) {
                this.advanceAfterRound();
              }
            } else {
              this.performActivePrimaryAction();
            }
          }
          break;
        case 'Escape':
          if (!this.albumModalEl.hidden) {
            e.preventDefault();
            this.closeAlbumModal();
          } else if (this.gameActive) {
            e.preventDefault();
            this.exitGameMode();
          }
          break;
        case 'x':
        case 'X':
          if (!this.gameActive) {
            this.setActiveXray(!this.viewState.xrayMode);
            this.audio.playSelect();
          }
          break;
        case 'r':
        case 'R':
          if (!this.gameActive) {
            this.resetActiveScene();
            this.audio.playSelect();
          }
          break;
        case '1':
          this.setAgeGroup('toddler');
          break;
        case '2':
          this.setAgeGroup('explorer');
          break;
        case '3':
          this.setAgeGroup('scientist');
          break;
        case '[':
        case ']': {
          if (this.gameActive) break;
          const parts = this.getItem().parts;
          const idx = parts.findIndex((p) => p.id === this.viewState.selectedPart);
          const dir = e.key === ']' ? 1 : -1;
          const next = parts[(idx + dir + parts.length) % parts.length];
          this.focusActivePart(next.id);
          this.switchTab('structure');
          break;
        }
        case '+':
        case '=':
          this.zoomActive(0.88);
          break;
        case '-':
        case '_':
          this.zoomActive(1.14);
          break;
      }
    });
  }

  private setAgeGroup(age: AgeGroup): void {
    this.ageGroup = age;
    document.querySelectorAll<HTMLButtonElement>('[data-age]').forEach((btn) => {
      const active = btn.dataset.age === age;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const profile = AGE_PROFILES[age];
    this.eggScene?.setTapsToCrack(profile.tapsToCrack);

    this.showLabels = age !== 'toddler';
    const labelsBtn = byId<HTMLButtonElement>('btn-labels');
    labelsBtn.classList.toggle('is-active', this.showLabels);
    labelsBtn.setAttribute('aria-pressed', String(this.showLabels));
    if (!this.showLabels) {
      this.hotspotNodes.forEach((n) => {
        n.hidden = true;
      });
    }

    this.audio.playSelect();
    this.renderAgeContent();
    this.renderState();
    if (this.gameActive) {
      if (this.gameMode === 'rush') this.startRushSession();
      else if (this.gameMode === 'pk') this.startPkSession();
      else this.startNextGameRound();
    }
  }

  private setLanguage(lang: LanguageId): void {
    this.cancelDialectRecording();
    this.language = lang;
    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    this.audio.playSelect();
    this.renderState();

    if (this.gameActive) {
      if (this.rushFinished || this.pkFinished) return;
      if (this.currentRound?.solved || this.currentRound?.failed) {
        // 已答完揭晓后切换语言：直接朗读新语言的纯单词，方便亲子四语对比
        this.speakItemWord();
      } else {
        // 未作答前切换语言：立即刷新本轮语言题目（防止剪影模式提前播报答案剧透）
        this.startNextGameRound();
      }
      return;
    }

    // 探索模式切换语言：仅播报该语言下的纯净物品名/部位单词，便于四语单词对比跟读教学
    this.speakCurrentWord();
  }

  private renderLanguageCard(): void {
    const isOverview = this.viewState.selectedPart === ITEM_OVERVIEW_ID;

    // 全四语（含普通话）与物品/部位任意阶段都保持独立词卡可见，随时可单独点读名称或完整介绍
    this.langCardEl.hidden = false;
    this.langWordBtnEl.hidden = false;
    this.langSpeakBtnEl.hidden = false;

    if (this.language === 'zh') {
      const zh = ZH_ITEM_INTROS[this.currentItemId];
      this.dialectRecBtnEl.hidden = true;
      this.langNoteEl.hidden = true;
      if (isOverview) {
        this.langWordEl.textContent = zh.word;
        this.langPhoneticEl.textContent = zh.phonetic;
        this.langSentenceEl.textContent = zh.introByAge[this.ageGroup];
        this.langWordBtnEl.textContent = '读名称';
        this.langSpeakBtnEl.textContent = '读介绍';
      } else {
        const part = this.getItem().parts.find((p) => p.id === this.viewState.selectedPart);
        const partContent = part?.content[this.ageGroup];
        this.langWordEl.textContent = partContent?.name ?? zh.word;
        this.langPhoneticEl.textContent = `${zh.word} · 构成词`;
        this.langSentenceEl.textContent = partContent?.structure ?? zh.introByAge[this.ageGroup];
        this.langWordBtnEl.textContent = '读词名';
        this.langSpeakBtnEl.textContent = '读介绍';
      }
      return;
    }

    const lexGroup = MULTILINGUAL_LEXICON[this.currentItemId];
    const partLex = isOverview
      ? lexGroup.item[this.language]
      : (lexGroup.parts[this.viewState.selectedPart]?.[this.language] ?? lexGroup.item[this.language]);

    this.langWordEl.textContent = partLex.word;
    this.langPhoneticEl.textContent = partLex.phonetic;
    this.langSentenceEl.textContent = partLex.sentence;

    if (this.language === 'teochew') {
      const suffix = isOverview ? 'item' : this.viewState.selectedPart;
      const recKey = `teochew_${this.currentItemId}_${suffix}`;
      const hasRec = this.audio.hasCustomRecording(recKey);
      this.dialectRecBtnEl.hidden = false;
      this.dialectRecBtnEl.textContent = hasRec ? '重录原声' : '录家人原声';
      this.langWordBtnEl.textContent = hasRec ? '播家长原声' : isOverview ? '读名称' : '读词名';
      this.langSpeakBtnEl.textContent = '读例句';
      this.langNoteEl.hidden = false;
      this.langNoteEl.textContent = hasRec
        ? '已覆盖为家庭真实潮汕原声，点击“播家长原声”单读词名教宝宝！'
        : '点「读名称/读词名」只读单词，点「读例句」听整句介绍，也支持随时录制阿公阿嬷原声覆盖。';
    } else if (this.language === 'en') {
      this.dialectRecBtnEl.hidden = true;
      this.langWordBtnEl.textContent = '读单词';
      this.langSpeakBtnEl.textContent = '读例句';
      this.langNoteEl.hidden = true;
    } else {
      this.dialectRecBtnEl.hidden = true;
      this.langWordBtnEl.textContent = isOverview ? '读名称' : '读词名';
      this.langSpeakBtnEl.textContent = '读例句';
      this.langNoteEl.hidden = true;
    }
  }

  private switchTab(tab: 'structure' | 'nutrition' | 'quiz'): void {
    this.activeTab = tab;
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    byId('tab-structure').hidden = tab !== 'structure';
    byId('tab-nutrition').hidden = tab !== 'nutrition';
    byId('tab-quiz').hidden = tab !== 'quiz';
  }

  private handleSearch(raw: string): void {
    const { item, query } = findDailyItem(raw);
    this.audio.playSelect();

    if (item) {
      if (this.gameActive) {
        this.exitGameMode(item.id);
      } else {
        this.selectItem(item.id, true);
      }
      return;
    }

    if (this.gameActive) {
      this.exitGameMode();
    }

    // 词库外长尾词条：展示混合 AI 实时 3D 生成管线预览
    const profile = AGE_PROFILES[this.ageGroup];
    this.catalogBannerEl.hidden = false;
    this.catalogTitleEl.textContent = `AI 实时生成管线预览：${query}`;
    this.catalogDescEl.textContent = `「${query}」暂未收录在当前 ${ALL_DAILY_ITEMS.length} 种本地高拟真 3D 实物库中。正式版将自动调用 3D 生成 API 并按「${profile.range} · ${profile.stageName}」实时生成多语言语音讲解。`;
    this.catalogLayersEl.textContent = `实时管线：输入「${query}」→ 生成高拟真 3D PBR 模型 → 自动匹配普通话 / 英语 / 粤语 / 方言词卡。`;

    if (window.innerWidth <= 960 && !this.sheetOpen) {
      document.body.classList.add('is-sheet-open');
      this.sheetBackdropEl.hidden = false;
      this.sheetOpen = true;
    }
  }

  private renderAgeContent(): void {
    const profile = AGE_PROFILES[this.ageGroup];
    const item = this.getItem();
    this.ageHeadingEl.textContent = `${profile.range} · ${profile.stageName}`;
    if (item.id === 'egg') {
      this.ageSubtitleEl.textContent = profile.subtitle;
    } else if (this.ageGroup === 'toddler') {
      this.ageSubtitleEl.textContent = `观察真实的${item.name}外观与颜色，跟着四语语音先认名称、再看构造。`;
    } else if (this.ageGroup === 'explorer') {
      this.ageSubtitleEl.textContent = `多角度互动观察${item.name}，认识各部位作用、生活常识与四语词汇。`;
    } else {
      this.ageSubtitleEl.textContent = `深入解析${item.name}的内部构成、科学原理与中英粤潮术语表达。`;
    }

    for (const part of item.parts) {
      const name = part.content[this.ageGroup].name;
      const optBtn = this.partsSelectorEl.querySelector<HTMLButtonElement>(`[data-part-id="${part.id}"]`);
      if (optBtn) {
        const label = optBtn.querySelector('.part-opt-label');
        if (label) label.textContent = name;
      }
      const pin = this.hotspotNodes.get(part.id);
      if (pin) {
        const label = pin.querySelector('.hotspot-name');
        if (label) label.textContent = name;
      }
    }

    const nutrition = item.nutrition[this.ageGroup];
    this.nutritionHeadlineEl.textContent = nutrition.headline;
    this.nutritionDailyTipEl.textContent = nutrition.dailyTip;
    this.nutritionListEl.innerHTML = '';
    for (const rowItem of nutrition.highlights) {
      const row = document.createElement('div');
      row.className = 'nutrition-row';
      row.innerHTML = `
        <div class="nutrition-row-head">
          <span class="nutrition-row-title">${rowItem.title}</span>
          <span class="nutrition-row-value">${rowItem.value}</span>
        </div>
        <p class="muted-copy">${rowItem.detail}</p>
      `;
      this.nutritionListEl.appendChild(row);
    }

    this.renderQuizzes();
    this.renderAnatomyCard();
  }

  private renderQuizzes(): void {
    const item = this.getItem();
    const items = item.quizzes[this.ageGroup];
    this.quizContainerEl.innerHTML = '';
    items.forEach((quiz, qIdx) => {
      const key = `${this.currentItemId}:${this.ageGroup}:${qIdx}`;
      const chosen = this.quizAnswers.get(key);

      const block = document.createElement('div');
      block.className = 'quiz-item';

      const qTitle = document.createElement('p');
      qTitle.className = 'quiz-q';
      qTitle.textContent = `${qIdx + 1}. ${quiz.question}`;
      block.appendChild(qTitle);

      const optsWrap = document.createElement('div');
      optsWrap.className = 'quiz-options';

      const order = getShuffledOptionOrder(key, quiz.options.length);
      order.forEach((origIdx) => {
        const optText = quiz.options[origIdx];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt';
        btn.textContent = optText;
        if (chosen !== undefined) {
          if (origIdx === quiz.correctIndex) btn.classList.add('is-correct');
          else if (origIdx === chosen) btn.classList.add('is-wrong');
        }
        btn.addEventListener('click', () => {
          this.quizAnswers.set(key, origIdx);
          if (origIdx === quiz.correctIndex) {
            this.progressStore.recordQuizStar(key);
            this.renderProgressBadges();
            this.audio.playCelebrate();
            this.audio.speak(quiz.explanation, this.ageGroup, this.getQuizClipKey(qIdx), 'zh-CN');
          } else {
            this.progressStore.recordMistake(this.currentItemId);
            this.audio.playTap(0.7);
          }
          this.renderQuizzes();
        });
        optsWrap.appendChild(btn);
      });

      block.appendChild(optsWrap);

      if (chosen !== undefined) {
        const feedback = document.createElement('p');
        feedback.className = 'quiz-feedback';
        feedback.textContent =
          chosen === quiz.correctIndex ? quiz.explanation : '再想一想，转一转 3D 模型再试一次吧！';
        block.appendChild(feedback);
      }

      this.quizContainerEl.appendChild(block);
    });
  }

  private renderState(): void {
    const item = this.getItem();
    const state = this.viewState;
    const stageSpec = item.stages[state.stageIndex] ?? item.stages[0];
    const inst = stageSpec.instruction[this.ageGroup];

    const isOverview = state.selectedPart === ITEM_OVERVIEW_ID;
    const zhIntro = ZH_ITEM_INTROS[this.currentItemId];
    const langItemWord =
      this.language === 'zh'
        ? `${zhIntro.word}（${zhIntro.phonetic}）`
        : `${MULTILINGUAL_LEXICON[this.currentItemId].item[this.language].word} · ${zhIntro.word}`;

    // Stage 0 初始阶段，大标题最先醒目教孩子“这个物品叫什么”（随语言同步）
    this.stageTitleEl.textContent = isOverview ? langItemWord : inst.title;
    this.stageHintEl.textContent = this.tvMode ? inst.tvHint : inst.hint;
    this.tvHintEl.textContent = inst.tvHint;

    const scanCfg = getRealScanModelConfig(this.currentItemId);
    const isLastStage = state.stageIndex === item.stages.length - 1;
    if (this.currentItemId === 'egg' && state.stageIndex === 1) {
      this.primaryCtaEl.textContent = `${inst.actionLabel}（还需 ${state.crackLeft} 下）`;
    } else if (state.stageIndex === 4) {
      this.primaryCtaEl.textContent = state.isSplitOpen ? `合上${item.name}` : `展开${item.name}剖面`;
    } else if (scanCfg && scanCfg.splitAxis !== 'none' && isLastStage) {
      this.primaryCtaEl.textContent = state.isSplitOpen ? `合拢${item.name}` : `再拆解${item.name}`;
    } else {
      this.primaryCtaEl.textContent = inst.actionLabel;
    }

    this.peelProgressEl.hidden = !state.showProgress;
    this.peelAllBtnEl.hidden = !state.showPeelAll;
    if (state.showProgress) {
      const pct = Math.round((state.progressCurrent / Math.max(1, state.progressTotal)) * 100);
      this.peelProgressTextEl.textContent = state.progressLabel;
      this.peelFillEl.style.width = `${pct}%`;
      this.peelAllBtnEl.textContent = this.currentItemId === 'tooth' ? '一键刷净' : '一键剥净';
    }

    const xrayBtn = byId<HTMLButtonElement>('btn-xray');
    xrayBtn.classList.toggle('is-active', state.xrayMode);
    xrayBtn.setAttribute('aria-pressed', String(state.xrayMode));

    this.stageStepperEl.querySelectorAll<HTMLButtonElement>('[data-stage-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.stageIdx);
      btn.classList.toggle('is-active', idx === state.stageIndex);
      btn.classList.toggle('is-completed', idx < state.stageIndex);
    });

    if (isOverview) {
      const lex = this.language === 'zh' ? null : MULTILINGUAL_LEXICON[this.currentItemId].item[this.language];
      this.partTitleEl.textContent = lex ? `${lex.word}（${zhIntro.word}）` : `${zhIntro.word} · ${zhIntro.phonetic}`;
      this.partNicknameEl.textContent = '第一步：先认识它叫什么，再开始探索内部构成';
      this.partStructureEl.textContent = zhIntro.lookAndFeel;
      this.partNutritionEl.textContent = item.nutrition[this.ageGroup].headline + '。' + item.nutrition[this.ageGroup].dailyTip;
      this.partFunfactEl.textContent = `点下方「${inst.actionLabel}」或点选上方各个部位，就能一步步看清${zhIntro.word}里面的完整构成！`;
      this.teaserPartNameEl.textContent = lex ? `${lex.word} · ${zhIntro.word}` : `${zhIntro.word}（${zhIntro.phonetic}）`;
      this.teaserPartSubEl.textContent = '先认识物品名称，再看内部构成';
    } else {
      const partObj = item.parts.find((p) => p.id === state.selectedPart) ?? item.parts[0];
      const partData = partObj.content[this.ageGroup];
      this.partTitleEl.textContent = partData.name;
      this.partNicknameEl.textContent = partData.nickname;
      this.partStructureEl.textContent = partData.structure;
      this.partNutritionEl.textContent = partData.nutrition;
      this.partFunfactEl.textContent = partData.funFact;
      this.teaserPartNameEl.textContent = `${zhIntro.word} · ${partData.name}`;
      this.teaserPartSubEl.textContent = partData.nickname;
    }

    this.partsSelectorEl.querySelectorAll<HTMLButtonElement>('.part-option').forEach((btn) => {
      const active = btn.dataset.partId === state.selectedPart;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.syncDissectUI();
    this.renderAnatomyCard();
    this.renderLanguageCard();
  }

  /** 同步 3D 舞台连续拆解滑块、纵/横双切面切换与 360° 自转按钮状态 */
  private syncDissectUI(): void {
    const canDissect = !this.gameActive && Boolean(this.realScanScene?.canDissect());
    const canToggleAxis = !this.gameActive && Boolean(this.realScanScene?.canToggleCutAxis());

    this.dissectScrubberEl.hidden = !canDissect;
    this.cutAxisGroupEl.hidden = !canToggleAxis;

    this.autoSpinBtnEl.classList.toggle('is-active', this.userAutoSpin);
    this.autoSpinBtnEl.setAttribute('aria-pressed', String(this.userAutoSpin));

    if (canDissect && this.realScanScene) {
      const pct = Math.round(this.realScanScene.getDissectLevel() * 100);
      this.dissectRangeEl.value = String(pct);
      this.dissectPctEl.textContent =
        pct < 8 ? '完整 0%' : pct < 72 ? `切开剖面 ${pct}%` : `立体拆解 ${pct}%`;

      const activePreset = pct < 15 ? 0 : pct < 72 ? 50 : 100;
      document.querySelectorAll<HTMLButtonElement>('[data-dissect-preset]').forEach((btn) => {
        btn.classList.toggle('is-active', Number(btn.dataset.dissectPreset) === activePreset);
      });
    }

    if (canToggleAxis && this.realScanScene) {
      const axis = this.realScanScene.getCutAxis();
      document.querySelectorAll<HTMLButtonElement>('[data-cut-axis]').forEach((btn) => {
        const active = btn.dataset.cutAxis === axis;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }
  }

  /** 渲染食物专属生物学解剖小档案（分类学徽章 + 可点击由外向内 3D 联动层级 + 分龄探究） */
  private renderAnatomyCard(): void {
    const profile = getFoodAnatomyProfile(this.currentItemId);
    if (!profile) {
      this.anatomyCardEl.hidden = true;
      return;
    }

    this.anatomyCardEl.hidden = false;
    this.anatomyTaxonomyEl.textContent = profile.taxonomy;
    this.anatomyHighlightEl.textContent = profile.dissectHighlight;
    this.anatomyOrganEl.textContent = `🔬 食用组织：${profile.edibleOrgan}`;
    this.anatomyInquiryEl.textContent = `💡 解剖观察：${profile.inquiryByAge[this.ageGroup]}`;

    const showDualTip = Boolean(profile.dualAxisTip && this.realScanScene?.canToggleCutAxis());
    this.anatomyDualTipEl.hidden = !showDualTip;
    if (showDualTip && profile.dualAxisTip) {
      this.anatomyDualTipEl.textContent = `✂️ ${profile.dualAxisTip}`;
    }

    const item = this.getItem();
    this.anatomyLayersEl.innerHTML = '';
    profile.layers.forEach((layer, idx) => {
      // 鸡蛋 6 部位特殊映射到 [shell, albumen, yolk] 三个代表性解剖大层
      const eggPartIds = ['shell', 'albumen', 'yolk'] as const;
      const part =
        this.currentItemId === 'egg'
          ? (item.parts.find((p) => p.id === eggPartIds[layer.partIndex]) ?? item.parts[0])
          : (item.parts[Math.min(layer.partIndex, item.parts.length - 1)] ?? item.parts[0]);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'anatomy-layer-btn';
      btn.dataset.anatomyDepth = String(layer.depth);
      btn.classList.toggle('is-active', this.viewState.selectedPart === part.id);
      btn.innerHTML = `
        <span class="anatomy-layer-step">第 ${idx + 1} 层</span>
        <span class="anatomy-layer-name">${layer.label}</span>
        <span class="anatomy-layer-bio">${layer.bioTerm}</span>
      `;
      btn.addEventListener('click', () => {
        if (this.realScanScene?.canDissect()) {
          this.realScanScene.setDissectLevel(layer.depth, true);
        } else if (this.currentItemId === 'egg' && this.eggScene) {
          const targetStage: EggStage = layer.depth === 0 ? 'whole' : layer.depth === 0.5 ? 'membrane' : 'yolk';
          this.eggScene.jumpToStage(targetStage);
        } else if (this.dailyScene) {
          const targetStage = layer.depth === 0 ? 0 : layer.depth === 0.5 ? 2 : 4;
          this.dailyScene.jumpToStage(targetStage, false);
        }
        this.focusActivePart(part.id);
      });
      this.anatomyLayersEl.appendChild(btn);
    });
  }

  private updateHotspotsDOM(hotspots: Array<{ id: string; x: number; y: number; visible: boolean }>): void {
    if (!this.showLabels || this.gameActive) return;
    const selected = this.viewState.selectedPart;
    for (const h of hotspots) {
      const node = this.hotspotNodes.get(h.id);
      if (!node) continue;
      node.hidden = !h.visible;
      if (h.visible) {
        node.style.left = `${h.x.toFixed(1)}px`;
        node.style.top = `${h.y.toFixed(1)}px`;
        node.classList.toggle('is-selected', h.id === selected);
      }
    }
  }

  // =========================================================================
  // 3D 互动学习游戏引擎（影子 / 听音 / 分类 / 60秒大闯关 / 亲子 PK）与我的探索图鉴
  // =========================================================================
  private bindGameEvents(): void {
    this.gameToggleBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      if (this.gameActive) {
        this.exitGameMode();
      } else {
        this.enterGameMode(this.gameMode);
      }
    });

    byId<HTMLButtonElement>('btn-game-exit-stage').addEventListener('click', () => {
      this.audio.playSelect();
      this.exitGameMode();
    });

    // 顶栏星星图鉴按钮 + 游戏面板图鉴按钮 + 闯关/PK 结算图鉴按钮
    byId<HTMLButtonElement>('btn-album').addEventListener('click', () => {
      this.audio.playSelect();
      this.openAlbumModal();
    });
    byId<HTMLButtonElement>('btn-game-open-album').addEventListener('click', () => {
      this.audio.playSelect();
      this.openAlbumModal();
    });
    byId<HTMLButtonElement>('btn-rush-album').addEventListener('click', () => {
      this.audio.playSelect();
      this.openAlbumModal();
    });
    byId<HTMLButtonElement>('btn-close-album').addEventListener('click', () => {
      this.audio.playSelect();
      this.closeAlbumModal();
    });
    byId<HTMLDivElement>('album-backdrop').addEventListener('click', () => {
      this.closeAlbumModal();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-album-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.albumFilter = btn.dataset.albumFilter as 'all' | 'unexplored' | 'explored' | 'missed';
        this.audio.playSelect();
        this.renderAlbumModal();
      });
    });

    this.startReviewGameBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      this.closeAlbumModal();
      this.reviewMistakesOnly = true;
      this.enterGameMode('silhouette');
    });

    byId<HTMLButtonElement>('btn-exit-review').addEventListener('click', () => {
      this.audio.playSelect();
      this.reviewMistakesOnly = false;
      this.startNextGameRound();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-game-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.gameMode as GameModeId;
        this.audio.playSelect();
        this.gameMode = nextMode;
        this.syncGameModeTabs();
        if (nextMode === 'rush') {
          this.reviewMistakesOnly = false;
          this.startRushSession();
        } else if (nextMode === 'pk') {
          this.reviewMistakesOnly = false;
          this.startPkSession();
        } else {
          this.stopRushTimers();
          this.rushFinished = false;
          this.pkFinished = false;
          this.gameTimerPillEl.hidden = true;
          this.gamePkBarEl.hidden = true;
          this.gameRushSummaryEl.hidden = true;
          this.gamePromptCardEl.hidden = false;
          this.gameOptionsEl.hidden = false;
          this.startNextGameRound();
        }
      });
    });

    this.rushRestartBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      if (this.gameMode === 'pk') this.startPkSession();
      else this.startRushSession();
    });

    this.gameReplayBtnEl.addEventListener('click', () => {
      if (!this.currentRound) return;
      this.speakItemWord();
    });

    this.gameHintBtnEl.addEventListener('click', () => {
      if (!this.currentRound) return;
      this.currentRound.hintUsed = true;
      this.gameHintBoxEl.hidden = false;
      this.gameHintBoxEl.textContent = this.currentRound.hintText;
      this.audio.playSelect();
    });

    this.gameNextBtnEl.addEventListener('click', () => {
      this.audio.playSelect();
      this.advanceAfterRound();
    });

    byId<HTMLButtonElement>('btn-game-explore-item').addEventListener('click', () => {
      const targetId = this.currentRound?.targetItem.id ?? this.currentItemId;
      this.audio.playSelect();
      this.exitGameMode(targetId);
    });
  }

  private getCurrentPkPlayer(): PkPlayerRole {
    return this.pkTurnIndex % 2 === 0 ? 'kid' : 'parent';
  }

  private updatePkUI(): void {
    if (!this.gameActive || this.gameMode !== 'pk') {
      this.gamePkBarEl.hidden = true;
      return;
    }
    this.gamePkBarEl.hidden = false;
    this.pkKidScoreEl.textContent = String(this.pkKidScore);
    this.pkParentScoreEl.textContent = String(this.pkParentScore);

    if (this.pkFinished) {
      this.pkRoundBadgeEl.textContent = '对决结束';
      this.pkTeamKidEl.classList.toggle('is-turn', this.pkKidScore >= this.pkParentScore);
      this.pkTeamParentEl.classList.toggle('is-turn', this.pkParentScore >= this.pkKidScore);
      this.pkTurnBannerEl.textContent = `🏁 6 轮亲子大对决完成 · 最终比分 ${this.pkKidScore} : ${this.pkParentScore}`;
      return;
    }

    const isKid = this.getCurrentPkPlayer() === 'kid';
    this.pkRoundBadgeEl.textContent = `第 ${this.pkTurnIndex + 1}/${PK_TOTAL_ROUNDS} 轮`;
    this.pkTeamKidEl.classList.toggle('is-turn', isKid);
    this.pkTeamParentEl.classList.toggle('is-turn', !isKid);
    this.pkTurnBannerEl.textContent = isKid
      ? '👦 轮到宝宝出招！（当前年龄难度 · 1 次机会）'
      : '👨‍👩‍👧 轮到家长接招！（8–10岁高难让分 · 1 次机会）';
  }

  private startPkSession(): void {
    this.stopRushTimers();
    this.rushFinished = false;
    this.pkTurnIndex = 0;
    this.pkKidScore = 0;
    this.pkParentScore = 0;
    this.pkFinished = false;
    this.gameStreak = 0;

    this.gameTimerPillEl.hidden = true;
    this.gameRushSummaryEl.hidden = true;
    this.gamePromptCardEl.hidden = false;
    this.gameOptionsEl.hidden = false;
    this.updatePkUI();
    this.audio.playPkTurn(true);
    this.startNextGameRound();
  }

  private finishPkSession(): void {
    this.stopRushTimers();
    this.pkFinished = true;
    this.setActiveSilhouette(false);
    this.runtime?.setAutoSpin(true, 1.0);

    const outcome = getPkOutcome(this.pkKidScore, this.pkParentScore);
    this.progressStore.addBonusStars(outcome.bonusStars);

    this.gameStagePillEl.textContent = `⚔️ 亲子 PK 颁奖 · 宝宝 ${this.pkKidScore} : ${this.pkParentScore} 家长`;
    this.updatePkUI();

    this.gamePromptCardEl.hidden = true;
    this.gameOptionsEl.hidden = true;
    this.gameFeedbackCardEl.hidden = true;
    this.gameRushSummaryEl.hidden = false;

    this.rushMedalIconEl.textContent = outcome.icon;
    this.rushMedalTitleEl.textContent = outcome.title;
    this.rushScoreLineEl.textContent = outcome.scoreLine;
    this.rushMedalTipEl.textContent = outcome.tip;
    this.rushRestartBtnEl.textContent = '再来一局亲子 PK';

    this.burstConfetti();
    this.audio.playPkVictory();
    this.renderProgressBadges();
  }

  private advanceAfterRound(): void {
    if (this.gameMode === 'pk') {
      this.pkTurnIndex += 1;
      if (this.pkTurnIndex >= PK_TOTAL_ROUNDS) {
        this.finishPkSession();
        return;
      }
      this.audio.playPkTurn(this.getCurrentPkPlayer() === 'kid');
      this.updatePkUI();
      this.startNextGameRound();
      return;
    }
    this.startNextGameRound();
  }

  private renderProgressBadges(): void {
    const snap = this.progressStore.getSnapshot();
    const exploredText = `${snap.exploredCount}/${snap.totalCount}`;
    this.badgeStarsEl.textContent = String(snap.stars);
    this.badgeExploredEl.textContent = exploredText;
    this.gameStatStarsEl.textContent = String(snap.stars);
    this.gameStatStreakEl.textContent = String(this.gameStreak);
    this.gameStatExploredEl.textContent = exploredText;
  }

  private syncGameModeTabs(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-game-mode]').forEach((btn) => {
      const active = btn.dataset.gameMode === this.gameMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  private stopRushTimers(): void {
    if (this.rushTimerId !== null) {
      window.clearInterval(this.rushTimerId);
      this.rushTimerId = null;
    }
    if (this.rushAutoNextId !== null) {
      window.clearTimeout(this.rushAutoNextId);
      this.rushAutoNextId = null;
    }
  }

  private updateRushTimerUI(): void {
    if (!this.gameActive || this.gameMode !== 'rush') {
      this.gameTimerPillEl.hidden = true;
      return;
    }
    this.gameTimerPillEl.hidden = false;
    this.gameTimerPillEl.textContent = `⏱️ ${this.rushSecondsLeft}s · 答对 ${this.rushScore}`;
    this.gameTimerPillEl.classList.toggle('is-urgent', this.rushSecondsLeft <= 10 && !this.rushFinished);
  }

  private startRushSession(): void {
    this.stopRushTimers();
    this.rushSecondsLeft = 60;
    this.rushScore = 0;
    this.rushFinished = false;
    this.pkFinished = false;
    this.gameStreak = 0;

    this.gamePkBarEl.hidden = true;
    this.gameRushSummaryEl.hidden = true;
    this.gamePromptCardEl.hidden = false;
    this.gameOptionsEl.hidden = false;
    this.updateRushTimerUI();
    this.startNextGameRound();

    this.rushTimerId = window.setInterval(() => {
      if (!this.gameActive || this.gameMode !== 'rush') {
        this.stopRushTimers();
        return;
      }
      this.rushSecondsLeft = Math.max(0, this.rushSecondsLeft - 1);
      this.updateRushTimerUI();
      if (this.rushSecondsLeft <= 0) {
        this.finishRushSession();
      }
    }, 1000);
  }

  private finishRushSession(): void {
    this.stopRushTimers();
    this.rushFinished = true;
    this.setActiveSilhouette(false);
    this.runtime?.setAutoSpin(true, 1.0);

    const isNewRecord = this.progressStore.recordRushScore(this.rushScore);
    const snap = this.progressStore.getSnapshot();
    const medal = getRushMedal(this.rushScore);

    this.gameStagePillEl.textContent = `⏱️ 60 秒大闯关结束 · 共答对 ${this.rushScore} 题！`;
    this.updateRushTimerUI();

    this.gamePromptCardEl.hidden = true;
    this.gameOptionsEl.hidden = true;
    this.gameFeedbackCardEl.hidden = true;
    this.gameRushSummaryEl.hidden = false;

    this.rushMedalIconEl.textContent = medal.icon;
    this.rushMedalTitleEl.textContent = medal.title;
    this.rushScoreLineEl.textContent = isNewRecord && this.rushScore > 0
      ? `🎉 新纪录！60 秒共答对 ${this.rushScore} 题 · 历史最高 ${snap.bestRushScore} 题`
      : `60 秒共答对 ${this.rushScore} 题 · 历史最高 ${snap.bestRushScore} 题`;
    this.rushMedalTipEl.textContent = medal.tip;
    this.rushRestartBtnEl.textContent = '再来一局 60 秒';

    this.burstConfetti();
    this.audio.playCelebrate();
    this.renderProgressBadges();
  }

  private enterGameMode(mode?: GameModeId): void {
    if (!this.gameActive) {
      this.itemBeforeGame = this.currentItemId;
    }
    if (mode) this.gameMode = mode;

    // 退出全屏沉浸/移动端搜索弹层/抽屉遮罩，确保 3D 游戏舞台干净
    if (this.immersiveMode) {
      this.immersiveMode = false;
      document.body.classList.remove('is-immersive');
      this.fullscreenBtnEl.classList.remove('is-active');
      this.fullscreenBtnEl.setAttribute('aria-pressed', 'false');
      this.exitFullscreenBtnEl.hidden = true;
    }
    this.sheetOpen = false;
    document.body.classList.remove('is-sheet-open', 'is-mobile-search-open');
    this.sheetBackdropEl.hidden = true;
    this.mobileSearchBtnEl.setAttribute('aria-expanded', 'false');

    this.gameActive = true;
    this.userAutoSpin = false;
    document.body.classList.add('is-game-mode');
    this.explorePanelEl.hidden = true;
    this.gamePanelEl.hidden = false;
    this.gameStageHudEl.hidden = false;
    this.gameToggleBtnEl.classList.add('is-active');
    this.gameToggleBtnEl.setAttribute('aria-pressed', 'true');
    this.gameToggleBtnEl.textContent = '退出游戏';
    this.syncDissectUI();

    this.syncGameModeTabs();
    this.renderProgressBadges();

    if (this.gameMode === 'rush') {
      this.startRushSession();
    } else if (this.gameMode === 'pk') {
      this.startPkSession();
    } else {
      this.stopRushTimers();
      this.rushFinished = false;
      this.pkFinished = false;
      this.gameTimerPillEl.hidden = true;
      this.gamePkBarEl.hidden = true;
      this.gameRushSummaryEl.hidden = true;
      this.gamePromptCardEl.hidden = false;
      this.gameOptionsEl.hidden = false;
      this.startNextGameRound();
    }
  }

  private exitGameMode(targetItemId?: ItemId): void {
    this.stopRushTimers();
    this.audio.stopSpeech();
    this.gameActive = false;
    this.userAutoSpin = false;
    this.rushFinished = false;
    this.pkFinished = false;
    this.reviewMistakesOnly = false;
    this.currentRound = null;
    this.clearAllSilhouettes();
    if (this.runtime) {
      this.runtime.interactionLocked = false;
      this.runtime.setAutoSpin(false);
    }

    document.body.classList.remove('is-game-mode');
    this.explorePanelEl.hidden = false;
    this.gamePanelEl.hidden = true;
    this.gameStageHudEl.hidden = true;
    this.gameTimerPillEl.hidden = true;
    this.gamePkBarEl.hidden = true;
    this.gameRushSummaryEl.hidden = true;
    this.gameToggleBtnEl.classList.remove('is-active');
    this.gameToggleBtnEl.setAttribute('aria-pressed', 'false');
    this.gameToggleBtnEl.textContent = '🎮 互动游戏';

    const dest = targetItemId ?? this.itemBeforeGame;
    this.selectItem(dest, Boolean(targetItemId));
    this.syncDissectUI();
  }

  private startNextGameRound(): void {
    if (this.rushAutoNextId !== null) {
      window.clearTimeout(this.rushAutoNextId);
      this.rushAutoNextId = null;
    }
    this.audio.stopSpeech();
    this.clearAllSilhouettes();

    const missedPool = this.reviewMistakesOnly ? this.progressStore.getMissedIds() : undefined;
    if (this.reviewMistakesOnly && (!missedPool || missedPool.length === 0)) {
      this.reviewMistakesOnly = false;
    }

    // 亲子 PK 公平让分机制：宝宝用当前年龄段，家长自动升至 8-10 岁最高难度
    const effectiveAge: AgeGroup =
      this.gameMode === 'pk' && this.getCurrentPkPlayer() === 'parent' ? 'scientist' : this.ageGroup;

    const round = createGameRound(
      this.gameMode,
      effectiveAge,
      this.language,
      this.recentGameItems,
      this.reviewMistakesOnly ? missedPool : undefined
    );
    this.currentRound = round;
    this.recentGameItems.push(round.targetItem.id);
    if (this.recentGameItems.length > 22) {
      this.recentGameItems.shift();
    }

    // 复用全球唯一共享 WebGL 上下文，静默加载目标 3D 实物并立即应用剪影与自动旋转
    this.selectItem(round.targetItem.id, false);
    this.setActiveSilhouette(round.useSilhouette);
    if (this.runtime) {
      this.runtime.interactionLocked = true;
      this.runtime.setAutoSpin(true, 1.9);
    }

    this.updatePkUI();
    this.renderGameRound();
    this.renderProgressBadges();

    if (round.autoSpeakWord) {
      const roundId = round.roundId;
      window.setTimeout(() => {
        if (this.gameActive && !this.rushFinished && !this.pkFinished && this.currentRound?.roundId === roundId) {
          this.speakItemWord();
        }
      }, 200);
    }
  }

  private handleGameAnswer(optionId: string): void {
    const round = this.currentRound;
    if (!round || round.solved || round.failed || this.rushFinished || this.pkFinished) return;
    const opt = round.options.find((o) => o.id === optionId);
    if (!opt) return;

    const isPk = this.gameMode === 'pk';
    const isKidTurn = !isPk || this.getCurrentPkPlayer() === 'kid';

    if (opt.isCorrect) {
      round.solved = true;
      this.progressStore.markExplored(round.targetItem.id);

      if (isPk) {
        if (isKidTurn) {
          this.pkKidScore += 1;
          this.gameStreak += 1;
          this.progressStore.clearMistake(round.targetItem.id);
          this.progressStore.recordGameWin(this.gameStreak);
        } else {
          this.pkParentScore += 1;
        }
        this.updatePkUI();
      } else {
        this.gameStreak += 1;
        if (this.gameMode === 'rush') {
          this.rushScore += 1;
          this.updateRushTimerUI();
        }
        this.progressStore.clearMistake(round.targetItem.id);
        this.progressStore.recordGameWin(this.gameStreak);
      }
      this.renderProgressBadges();

      // 揭晓 3D 实物原色 + 彩带庆祝 + 播报纯净单词强化记忆
      this.setActiveSilhouette(false);
      this.runtime?.setAutoSpin(true, 1.25);
      this.burstConfetti();
      this.audio.playCelebrate();
      const roundId = round.roundId;
      window.setTimeout(() => {
        if (this.gameActive && !this.rushFinished && !this.pkFinished && this.currentRound?.roundId === roundId) {
          this.speakItemWord();
        }
      }, 220);

      // 60 秒大闯关模式下答对后 1.05 秒自动丝滑切入下一题
      if (this.gameMode === 'rush' && this.rushSecondsLeft > 1) {
        this.rushAutoNextId = window.setTimeout(() => {
          if (this.gameActive && this.gameMode === 'rush' && !this.rushFinished) {
            this.startNextGameRound();
          }
        }, 1050);
      }
    } else {
      round.wrongOptionIds.add(optionId);
      if (isKidTurn) {
        this.gameStreak = 0;
        this.progressStore.recordMistake(round.targetItem.id);
      }
      if (isPk) {
        // 亲子 PK 采用公平单次作答制：答错即揭晓谜底并进入下一位选手回合
        round.failed = true;
        this.progressStore.markExplored(round.targetItem.id);
        this.setActiveSilhouette(false);
        this.runtime?.setAutoSpin(true, 1.25);
        const roundId = round.roundId;
        window.setTimeout(() => {
          if (this.gameActive && !this.pkFinished && this.currentRound?.roundId === roundId) {
            this.speakItemWord();
          }
        }, 220);
      }
      this.renderProgressBadges();
      this.audio.playTap(0.72);
    }

    this.renderGameRound();
    if (round.solved || round.failed) {
      this.gameFeedbackCardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  private renderGameRound(): void {
    const round = this.currentRound;
    if (!round) return;

    const roundOver = round.solved || round.failed;
    const isPk = this.gameMode === 'pk';
    const isKidTurn = !isPk || this.getCurrentPkPlayer() === 'kid';
    const playerLabel = isKidTurn ? '👦 宝宝队' : '👨‍👩‍👧 家长队';

    const missedCount = this.progressStore.getSnapshot().missedCount;
    this.gameReviewBannerEl.hidden = !this.reviewMistakesOnly;
    if (this.reviewMistakesOnly) {
      this.gameReviewTextEl.textContent =
        missedCount > 0
          ? `🎯 错词巩固模式：还剩 ${missedCount} 个待掌握宝贝`
          : `🎉 全部错词都攻克啦！下一题自动回到 ${ALL_DAILY_ITEMS.length} 种全图鉴`;
    }

    const meta = GAME_MODES.find((m) => m.id === round.mode) ?? GAME_MODES[0];
    this.gameStagePillEl.textContent = roundOver
      ? `🎉 揭晓谜底：${round.targetItem.name}`
      : isPk
        ? `⚔️ ${playerLabel} · ${meta.icon} ${meta.shortLabel}`
        : round.useSilhouette
          ? `${meta.icon} ${meta.label} · 360° 拖动观察轮廓`
          : `${meta.icon} ${meta.label} · 拖动旋转看清楚`;

    this.gamePromptTitleEl.textContent = isPk ? `${playerLabel}：${round.promptTitle}` : round.promptTitle;
    this.gamePromptSubEl.textContent = round.promptSubtitle;

    // 听音认词 / 生活分类随时可重听读音；影子猜猜乐仅在揭晓后开放重听，绝不剧透
    this.gameReplayBtnEl.hidden = !round.autoSpeakWord && !roundOver;
    this.gameHintBtnEl.hidden = roundOver;
    this.gameHintBoxEl.hidden = !round.hintUsed || roundOver;
    if (round.hintUsed) {
      this.gameHintBoxEl.textContent = round.hintText;
    }

    this.gameOptionsEl.innerHTML = '';
    for (const opt of round.options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'game-opt-card';
      btn.dataset.optId = opt.id;
      btn.dataset.correct = String(opt.isCorrect);

      const primary = document.createElement('span');
      primary.className = 'game-opt-primary';
      primary.textContent = opt.primaryLabel;

      const secondary = document.createElement('span');
      secondary.className = 'game-opt-secondary';
      secondary.textContent =
        roundOver && opt.isCorrect && opt.revealLabel ? opt.revealLabel : opt.secondaryLabel;

      btn.append(primary, secondary);

      if (roundOver) {
        btn.disabled = true;
        if (opt.isCorrect) btn.classList.add('is-correct');
        else if (round.wrongOptionIds.has(opt.id)) btn.classList.add('is-wrong');
        else btn.classList.add('is-dimmed');
      } else if (round.wrongOptionIds.has(opt.id)) {
        btn.classList.add('is-wrong');
      }

      btn.addEventListener('click', () => this.handleGameAnswer(opt.id));
      this.gameOptionsEl.appendChild(btn);
    }

    if (isPk) {
      if (this.pkTurnIndex + 1 >= PK_TOTAL_ROUNDS) {
        this.gameNextBtnEl.textContent = '🏆 查看 PK 颁奖结果';
      } else {
        this.gameNextBtnEl.textContent = isKidTurn ? '下一轮：家长接招 →' : '下一轮：宝宝出招 →';
      }
    } else {
      this.gameNextBtnEl.textContent = '下一题 →';
    }

    if (round.solved) {
      this.gameFeedbackCardEl.hidden = false;
      this.gameFeedbackCardEl.className = 'game-feedback-card is-success';
      this.gameFeedbackTextEl.textContent = isPk
        ? `🎉 ${playerLabel} +1 分！${round.successNote}`
        : this.gameMode === 'rush'
          ? `⚡ +1 分！${round.successNote}（自动跳下一题…）`
          : `⭐ +1 星星！${round.successNote}`;
      this.gameNextActionsEl.hidden = false;
    } else if (round.failed) {
      this.gameFeedbackCardEl.hidden = false;
      this.gameFeedbackCardEl.className = 'game-feedback-card is-retry';
      this.gameFeedbackTextEl.textContent = `💡 本轮未得分！正确答案是「${round.targetItem.name}」，已经记住啦，快交给下一位出招吧！`;
      this.gameNextActionsEl.hidden = false;
    } else if (round.wrongOptionIds.size > 0) {
      this.gameFeedbackCardEl.hidden = false;
      this.gameFeedbackCardEl.className = 'game-feedback-card is-retry';
      this.gameFeedbackTextEl.textContent = round.useSilhouette
        ? '差一点点哦！已记入错词本，拖动旋转 3D 影子仔细看看或点「💡 小提示」再试一次！'
        : '差一点点哦！已记入错词本，再听一遍读音、看看 3D 实物特点再试一次吧！';
      this.gameNextActionsEl.hidden = true;
    } else {
      this.gameFeedbackCardEl.hidden = true;
      this.gameNextActionsEl.hidden = true;
    }
  }

  private openAlbumModal(): void {
    // 若正在 60 秒闯关中打开图鉴，先暂停终止计时防止后台倒计时流失
    if (this.gameActive && this.gameMode === 'rush' && !this.rushFinished) {
      this.stopRushTimers();
    }
    this.albumModalEl.hidden = false;
    this.renderAlbumModal();
  }

  private closeAlbumModal(): void {
    this.albumModalEl.hidden = true;
  }

  private renderAlbumModal(): void {
    const snap = this.progressStore.getSnapshot();
    const pct = Math.round((snap.exploredCount / Math.max(1, snap.totalCount)) * 100);

    this.albumStatStarsEl.textContent = String(snap.stars);
    this.albumStatExploredEl.textContent = `${snap.exploredCount}/${snap.totalCount}`;
    this.albumStatRushEl.textContent = `${snap.bestRushScore} 题`;
    this.albumStatMissedEl.textContent = `${snap.missedCount} 个`;
    this.albumOverallFillEl.style.width = `${pct}%`;
    this.startReviewGameBtnEl.hidden = snap.missedCount === 0;

    // 7 大分类进度条
    this.albumCatBarsEl.innerHTML = '';
    const realCats = ITEM_CATEGORIES.filter((c): c is { id: RealCategoryId; label: string } => c.id !== 'all');
    for (const cat of realCats) {
      const items = ALL_DAILY_ITEMS.filter((it) => it.categoryId === cat.id);
      const done = items.filter((it) => this.progressStore.isExplored(it.id)).length;
      const catPct = Math.round((done / Math.max(1, items.length)) * 100);
      const row = document.createElement('div');
      row.className = 'album-cat-row';
      row.innerHTML = `
        <div class="album-cat-row-head">
          <span>${CATEGORY_META[cat.id].icon} ${cat.label}</span>
          <span>${done}/${items.length}</span>
        </div>
        <div class="album-cat-track"><div class="album-cat-fill" style="width:${catPct}%"></div></div>
      `;
      this.albumCatBarsEl.appendChild(row);
    }

    // 同步筛选按钮文案与激活态
    const counts = {
      all: ALL_DAILY_ITEMS.length,
      unexplored: ALL_DAILY_ITEMS.length - snap.exploredCount,
      explored: snap.exploredCount,
      missed: snap.missedCount,
    };
    const labels: Record<typeof this.albumFilter, string> = {
      all: `全部 (${counts.all})`,
      unexplored: `待发现 (${counts.unexplored})`,
      explored: `已点亮 (${counts.explored})`,
      missed: `错词复习 (${counts.missed})`,
    };
    document.querySelectorAll<HTMLButtonElement>('[data-album-filter]').forEach((btn) => {
      const f = btn.dataset.albumFilter as typeof this.albumFilter;
      btn.textContent = labels[f];
      btn.classList.toggle('is-active', f === this.albumFilter);
    });

    // 渲染全部物品点亮贴纸网格
    const filtered = ALL_DAILY_ITEMS.filter((it) => {
      if (this.albumFilter === 'explored') return this.progressStore.isExplored(it.id);
      if (this.albumFilter === 'unexplored') return !this.progressStore.isExplored(it.id);
      if (this.albumFilter === 'missed') return this.progressStore.isMissed(it.id);
      return true;
    });

    this.albumGridEl.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-copy';
      empty.style.gridColumn = '1 / -1';
      empty.textContent =
        this.albumFilter === 'missed'
          ? '太棒了！目前没有待复习错词，去玩一局 60 秒大闯关或亲子 PK 吧！'
          : `全部 ${ALL_DAILY_ITEMS.length} 种日常万物都已经点亮探索完成啦，你是超级观察家！`;
      this.albumGridEl.appendChild(empty);
      return;
    }

    for (const it of filtered) {
      const explored = this.progressStore.isExplored(it.id);
      const missed = this.progressStore.isMissed(it.id);
      const zh = ZH_ITEM_INTROS[it.id];
      const icon = CATEGORY_META[it.categoryId].icon;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `album-sticker ${missed ? 'is-missed' : explored ? 'is-explored' : 'is-unexplored'}`;
      card.dataset.albumItemId = it.id;

      const badgeHtml = missed
        ? '<span class="album-sticker-badge is-review">待复习</span>'
        : explored
          ? '<span class="album-sticker-badge is-done">已点亮 ✓</span>'
          : '<span class="album-sticker-badge is-new">待发现</span>';

      card.innerHTML = `
        <div class="album-sticker-top">
          <span>${icon}</span>
          ${badgeHtml}
        </div>
        <span class="album-sticker-name">${it.name}</span>
        <span class="album-sticker-pinyin">${zh.phonetic}</span>
      `;
      card.addEventListener('click', () => {
        this.audio.playSelect();
        this.closeAlbumModal();
        if (this.gameActive) {
          this.exitGameMode(it.id);
        } else {
          this.selectItem(it.id, true);
        }
      });
      this.albumGridEl.appendChild(card);
    }
  }

  private burstConfetti(): void {
    const colors = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#f97316'];
    this.confettiLayerEl.innerHTML = '';
    for (let i = 0; i < 28; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.25;
      const dist = 90 + Math.random() * 190;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
      piece.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist - 35)}px`);
      piece.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 540)}deg`);
      piece.style.animationDelay = `${Math.round(Math.random() * 120)}ms`;
      this.confettiLayerEl.appendChild(piece);
    }
    window.setTimeout(() => {
      this.confettiLayerEl.innerHTML = '';
    }, 1550);
  }
}

new EarlyEduApp();
