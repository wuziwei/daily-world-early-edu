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
