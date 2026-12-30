import { AGE_PROFILES, AgeGroup } from '../data/eggKnowledge';
import { resolveAssetUrl } from '../utils/assetUrl';

/**
 * 纯 Web Audio API 物理拟真音效与 Web Speech API 分龄语音引擎
 * 零外部音频文件依赖，支持离线与跨浏览器低延迟触发
 */
export class SoundAndSpeechEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private voiceEnabled = true;
  private noiseBuffer: AudioBuffer | null = null;
  private voicePlayer: HTMLAudioElement | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private voiceBufferCache = new Map<string, AudioBuffer>();
  private voiceToken = 0;
  private recordedChunks: BlobPart[] = [];

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 0.4;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.stopSpeech();
    }
  }

  /** 清脆敲蛋壳声 */
  public playTap(intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // 壳体空腔清脆共振
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
    oscGain.gain.setValueAtTime(0.22 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);

    // 钙质脆裂瞬态噪声
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.Q.setValueAtTime(2.6, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.04);
  }

  /** 蛋壳裂开“咔嚓”声 */
  public playCrack(): void {
    this.playTap(1.25);
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    [0.015, 0.045, 0.078].forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2400 + idx * 650, now + offset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24 - idx * 0.05, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.032);
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(now + offset);
      noise.stop(now + offset + 0.04);
    });
  }

  /** 剥下一片蛋壳的清脆解压音效，随剥离进度音高微扬 */
  public playPeel(progressRatio: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // 剥离脆响
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600 + progressRatio * 1800, now);
    filter.Q.setValueAtTime(3.2, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.055);

    // 轻快木琴微反馈，增强儿童正向反馈
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 520 + progressRatio * 340;
    osc.frequency.setValueAtTime(baseFreq, now + 0.012);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + 0.09);
    oGain.gain.setValueAtTime(0.11, now + 0.012);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(oGain).connect(ctx.destination);
    osc.start(now + 0.012);
    osc.stop(now + 0.12);
  }

  /** 撕开半透明蛋壳膜的轻柔沙沙声 */
  public playMembrane(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(4200, now + 0.24);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  /** 掰开熟蛋白时的柔和 Q 弹波音 */
  public playSplit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** 点击部位或控件的柔和木琴音 */
  public playSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(784, now + 0.06);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** 抵达蛋黄或答对小问答的温暖和弦 */
  public playCelebrate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  /** 亲子 PK 切换回合时的交替提示音（宝宝队明快高音，家长队沉稳中音） */
  public playPkTurn(isKid: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = isKid ? [659.25, 880] : [440, 587.33];
    freqs.forEach((freq, i) => {
      const start = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  /** 亲子 PK 颁奖仪式的凯旋和弦号角 */
  public playPkVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { freq: 523.25, t: 0, dur: 0.16 },
      { freq: 659.25, t: 0.11, dur: 0.16 },
      { freq: 783.99, t: 0.22, dur: 0.18 },
      { freq: 1046.5, t: 0.34, dur: 0.55 },
      { freq: 783.99, t: 0.34, dur: 0.55 },
      { freq: 659.25, t: 0.34, dur: 0.55 },
    ];
    melody.forEach(({ freq, t, dur }) => {
      const start = now + t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * 物品专属 Web Audio 拟真物理微音效（零外部音频体量，轻点/互动时立刻触发）
   * 返回 true 表示已触发专属音效，返回 false 则由调用方回退至通用敲击音
   */
  public playItemEffect(itemId: string): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const now = ctx.currentTime;

    switch (itemId) {
      case 'rubber_duck': {
        // 经典橡胶小黄鸭「啾-啾！」双滑音
        [0, 0.13].forEach((offset) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(620, now + offset);
          osc.frequency.exponentialRampToValueAtTime(1280, now + offset + 0.055);
          osc.frequency.exponentialRampToValueAtTime(840, now + offset + 0.105);
          gain.gain.setValueAtTime(0.18, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.115);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.12);
        });
        return true;
      }

      case 'ukulele': {
        // 尤克里里清亮 C 大调四弦快速扫弦（G4 - C4 - E4 - A4）
        [392, 261.63, 329.63, 440].forEach((freq, idx) => {
          const start = now + idx * 0.042;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.14, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.44);
        });
        return true;
      }

      case 'cash_register': {
        // 收银机清脆「叮当！」双金属铃声
        [1760, 2637, 3520].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + 0.03);
          gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.08, now + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + 0.03);
          osc.stop(now + 0.54);
        });
        return true;
      }

      case 'alarm_clock': {
        // 双铃闹钟欢快「叮铃铃铃」快振
        for (let i = 0; i < 6; i++) {
          const start = now + i * 0.045;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(i % 2 === 0 ? 2280 : 2640, start);
          gain.gain.setValueAtTime(0.12, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.042);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.046);
        }
        return true;
      }

      case 'pocket_watch': {
        // 机械怀表清脆「滴-答」双拍
        [
          { offset: 0, freq: 1850 },
          { offset: 0.14, freq: 1420 },
        ].forEach(({ offset, freq }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + offset);
          gain.gain.setValueAtTime(0.15, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.032);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.036);
        });
        return true;
      }

      case 'digital_watch': {
        // 复古电子手表经典「嘀嘀！」双短正点提示音
        [0, 0.1].forEach((offset) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(2048, now + offset);
          gain.gain.setValueAtTime(0.065, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.062);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.066);
        });
        return true;
      }

      case 'tire_pump':
      case 'ceiling_fan': {
        // 打气筒压缩气流 / 吊扇轻柔切风呼啸声
        if (!this.noiseBuffer) return false;
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(itemId === 'tire_pump' ? 1200 : 480, now);
        filter.frequency.exponentialRampToValueAtTime(itemId === 'tire_pump' ? 3400 : 960, now + 0.24);
        filter.Q.setValueAtTime(itemId === 'tire_pump' ? 2.1 : 1.1, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        noise.connect(filter).connect(gain).connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.3);
        return true;
      }

      case 'wooden_hammer':
      case 'cutting_board':
      case 'chess': {
        // 温润硬木「笃-笃」敲击 / 国际象棋落子声
        const hits = itemId === 'chess' ? [0] : [0, 0.13];
        hits.forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const base = itemId === 'chess' ? 680 : idx === 0 ? 340 : 390;
          osc.frequency.setValueAtTime(base, now + offset);
          osc.frequency.exponentialRampToValueAtTime(base * 0.45, now + offset + 0.07);
          gain.gain.setValueAtTime(0.22, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.09);
        });
        return true;
      }

      case 'frying_pan':
      case 'cooking_pot':
      case 'kettle': {
        // 轻敲金属平底锅 / 珐琅炖锅 / 烧水壶的清越共鸣音
        const base = itemId === 'frying_pan' ? 420 : itemId === 'kettle' ? 580 : 510;
        [base, base * 1.62, base * 2.38].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.38);
        });
        return true;
      }

      case 'ceramic_vase':
      case 'tea_set': {
        // 陶瓷花瓶 / 中式茶具温润清脆的「叮~」轻敲声
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1480, now);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
        return true;
      }

      case 'metal_detector': {
        // 金属探测器发现宝藏的三连渐高声呐「嘀-嘀-嘀！」
        [880, 1046.5, 1318.5].forEach((freq, idx) => {
          const start = now + idx * 0.085;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.13, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.072);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.078);
        });
        return true;
      }

      case 'boombox': {
        // 双卡录音机轻快复古合成器 3 音节小旋律
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const start = now + idx * 0.09;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1800, start);
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.085, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
          osc.connect(filter).connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.18);
        });
        return true;
      }

      case 'megaphone': {
        // 大喇叭趣味号角「嘟-嘟！」
        [440, 554.37].forEach((freq, idx) => {
          const start = now + idx * 0.11;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1100, start);
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.11, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
          osc.connect(filter).connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.13);
        });
        return true;
      }

      case 'camera':
      case 'film_projector':
      case 'stapler': {
        // 机械快门「咔嚓」/ 订书机清脆「咔哒」声
        if (!this.noiseBuffer) return false;
        [0, 0.055].forEach((offset, idx) => {
          const noise = ctx.createBufferSource();
          noise.buffer = this.noiseBuffer!;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(idx === 0 ? 3400 : 2200, now + offset);
          filter.Q.setValueAtTime(3.2, now + offset);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.24, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.032);
          noise.connect(filter).connect(gain).connect(ctx.destination);
          noise.start(now + offset);
          noise.stop(now + offset + 0.038);
        });
        return true;
      }

      case 'hand_drill': {
        // 手摇钻齿轮快速旋转「吱-吱-吱」三连微响
        for (let i = 0; i < 4; i++) {
          const start = now + i * 0.045;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(320 + i * 65, start);
          osc.frequency.exponentialRampToValueAtTime(520 + i * 80, start + 0.035);
          gain.gain.setValueAtTime(0.11, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.04);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.042);
        }
        return true;
      }

      case 'football':
      case 'baseball':
      case 'rugby_ball': {
        // 充气球体「砰-嘭」弹性拍球双响
        [0, 0.16].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 175 : 195, now + offset);
          osc.frequency.exponentialRampToValueAtTime(68, now + offset + 0.11);
          gain.gain.setValueAtTime(idx === 0 ? 0.24 : 0.15, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.14);
        });
        return true;
      }

      case 'broccoli':
      case 'corn':
      case 'garlic':
      case 'waffle':
      case 'grape':
      case 'bok_choy':
      case 'chocolate':
      case 'naan': {
        // 鲜蔬/烘焙/巧克力清脆爽口「咔嚓」质感微音效
        if (!this.noiseBuffer) return false;
        [0, 0.065].forEach((offset, idx) => {
          const noise = ctx.createBufferSource();
          noise.buffer = this.noiseBuffer!;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(idx === 0 ? 2900 : 3800, now + offset);
          filter.Q.setValueAtTime(2.0, now + offset);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(idx === 0 ? 0.2 : 0.14, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.048);
          noise.connect(filter).connect(gain).connect(ctx.destination);
          noise.start(now + offset);
          noise.stop(now + offset + 0.055);
        });
        return true;
      }

      case 'milk':
      case 'yogurt':
      case 'jam':
      case 'salmon': {
        // 鲜奶/酸奶/果酱/三文鱼柔润气泡水滴「咕嘟-啵」微音效
        [
          { f0: 360, f1: 720, t: 0, dur: 0.09 },
          { f0: 480, f1: 920, t: 0.1, dur: 0.08 },
        ].forEach(({ f0, f1, t, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f0, now + t);
          osc.frequency.exponentialRampToValueAtTime(f1, now + t + dur);
          gain.gain.setValueAtTime(0.14, now + t);
          gain.gain.exponentialRampToValueAtTime(0.001, now + t + dur + 0.01);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + dur + 0.02);
        });
        return true;
      }

      default:
        return false;
    }
  }

  /** 优先通过已解锁的 Web Audio API 播放高清卡通神经网络 MP3（或家长录制的本地潮汕方言原声），失败时优雅降级 */
  public speak(text: string, ageGroup: AgeGroup, clipKey?: string, langCode = 'zh-CN'): void {
    if (this.muted || !this.voiceEnabled) return;
    if (typeof window === 'undefined') return;

    this.stopSpeech();
    const token = ++this.voiceToken;

    if (clipKey) {
      const customDataUrl = this.getCustomRecording(clipKey);
      if (customDataUrl) {
        void this.playAudioUrl(customDataUrl, `custom:${clipKey}`, token, text, ageGroup, langCode);
        return;
      }
      void this.playAudioUrl(resolveAssetUrl(`/audio/${clipKey}.mp3`), clipKey, token, text, ageGroup, langCode);
      return;
    }

    this.speakFallbackTTS(text, ageGroup, langCode);
  }

  public hasCustomRecording(clipKey: string): boolean {
    try {
      return Boolean(localStorage.getItem(`dialect_rec_${clipKey}`));
    } catch {
      return false;
    }
  }

  public getCustomRecording(clipKey: string): string | null {
    try {
      return localStorage.getItem(`dialect_rec_${clipKey}`);
    } catch {
      return null;
    }
  }

  public clearCustomRecording(clipKey: string): void {
    try {
      localStorage.removeItem(`dialect_rec_${clipKey}`);
      this.voiceBufferCache.delete(`custom:${clipKey}`);
    } catch {
      // 忽略存储异常
    }
  }

  /** 启动家庭方言（如潮汕话）麦克风录制，返回停止回调并自动持久化保存 */
  public async startDialectRecording(clipKey: string): Promise<() => Promise<boolean>> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('当前浏览器不支持麦克风录音（局域网 iPad 需 HTTPS 或在 Mac 本机录制）。');
    }
    this.stopSpeech();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.recordedChunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    recorder.start();

    return () =>
      new Promise<boolean>((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            try {
              if (typeof reader.result === 'string') {
                localStorage.setItem(`dialect_rec_${clipKey}`, reader.result);
                this.voiceBufferCache.delete(`custom:${clipKey}`);
                resolve(true);
                return;
              }
            } catch {
              // 忽略超额存储错误
            }
            resolve(false);
          };
          reader.readAsDataURL(blob);
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          resolve(false);
        }
      });
  }

  private async playAudioUrl(
    url: string,
    cacheKey: string,
    token: number,
    fallbackText: string,
    ageGroup: AgeGroup,
    langCode: string
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx) {
      try {
        let buffer = this.voiceBufferCache.get(cacheKey);
        if (!buffer) {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const arrayBuf = await resp.arrayBuffer();
          buffer = await ctx.decodeAudioData(arrayBuf.slice(0));
          this.voiceBufferCache.set(cacheKey, buffer);
        }
        if (token !== this.voiceToken || this.muted || !this.voiceEnabled) return;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(1.05, ctx.currentTime);
        source.connect(gain).connect(ctx.destination);
        this.activeVoiceSource = source;
        source.onended = () => {
          if (this.activeVoiceSource === source) {
            this.activeVoiceSource = null;
          }
        };
        source.start(0);
        return;
      } catch {
        // 回退至 HTMLAudioElement
      }
    }

    if (token !== this.voiceToken || this.muted || !this.voiceEnabled) return;
    try {
      if (!this.voicePlayer) {
        this.voicePlayer = new Audio();
        this.voicePlayer.preload = 'auto';
      }
      this.voicePlayer.src = url;
      this.voicePlayer.currentTime = 0;
      await this.voicePlayer.play();
    } catch {
      if (token === this.voiceToken) {
        this.speakFallbackTTS(fallbackText, ageGroup, langCode);
      }
    }
  }

  private speakFallbackTTS(text: string, ageGroup: AgeGroup, langCode = 'zh-CN'): void {
    if (this.muted || !this.voiceEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const profile = AGE_PROFILES[ageGroup];
      utterance.lang = langCode;
      utterance.rate = profile.speechRate;
      utterance.pitch = profile.speechPitch;

      const voices = window.speechSynthesis.getVoices();
      const prefix = langCode.toLowerCase().slice(0, 2);
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // 忽略浏览器语音策略拦截
    }
  }

  public stopSpeech(): void {
    this.voiceToken += 1;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // 忽略已停止节点异常
      }
      this.activeVoiceSource = null;
    }
    if (this.voicePlayer) {
      try {
        this.voicePlayer.pause();
        this.voicePlayer.currentTime = 0;
      } catch {
        // 忽略异常
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 忽略异常
      }
    }
  }
}
