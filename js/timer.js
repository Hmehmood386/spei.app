export function formatClock(totalSeconds) {
  const clamped = Math.max(0, Math.ceil(Number(totalSeconds) || 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio context blocks in restricted environments
  }
}

export function playMilestoneFanfare() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + (idx === notes.length - 1 ? 0.62 : 0.36));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + (idx === notes.length - 1 ? 0.65 : 0.38));
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // Ignore audio context blocks in restricted environments
  }
}

export class CountdownTimer {
  constructor({ onTick, onComplete }) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.totalSeconds = 900;
    this.remainingMs = 900000;
    this.targetEndMs = null;
    this.running = false;
    this.intervalId = null;
  }

  setDuration(seconds) {
    this.clearIntervalOnly();
    const safeSeconds = Math.max(1, Math.round(Number(seconds) || 60));
    this.totalSeconds = safeSeconds;
    this.remainingMs = safeSeconds * 1000;
    this.targetEndMs = null;
    this.running = false;
    this.emitTick();
  }

  start() {
    if (this.running) return;
    if (this.remainingMs <= 0) {
      this.remainingMs = this.totalSeconds * 1000;
    }
    this.running = true;
    this.targetEndMs = Date.now() + this.remainingMs;
    this.clearIntervalOnly();
    this.intervalId = setInterval(() => this.tick(), 200);
    this.tick();
  }

  pause() {
    if (!this.running) return;
    this.remainingMs = Math.max(0, (this.targetEndMs || Date.now()) - Date.now());
    this.targetEndMs = null;
    this.running = false;
    this.clearIntervalOnly();
    this.emitTick();
  }

  reset(seconds = this.totalSeconds) {
    this.setDuration(seconds);
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const totalSeconds = Math.max(1, Math.round(Number(snapshot.totalSeconds) || 900));
    this.totalSeconds = totalSeconds;

    if (snapshot.running && snapshot.targetEndMs) {
      const remaining = Math.max(0, Number(snapshot.targetEndMs) - Date.now());
      if (remaining === 0) {
        this.remainingMs = 0;
        this.running = false;
        this.targetEndMs = null;
        this.emitTick();
        if (this.onComplete) this.onComplete(this.getSnapshot());
        return true;
      }
      this.remainingMs = remaining;
      this.targetEndMs = Number(snapshot.targetEndMs);
      this.running = true;
      this.clearIntervalOnly();
      this.intervalId = setInterval(() => this.tick(), 200);
      this.emitTick();
      return true;
    }

    this.remainingMs = Math.max(0, Number(snapshot.remainingMs) || totalSeconds * 1000);
    this.targetEndMs = null;
    this.running = false;
    this.emitTick();
    return true;
  }

  tick() {
    if (!this.running || !this.targetEndMs) return;
    const remaining = Math.max(0, this.targetEndMs - Date.now());
    this.remainingMs = remaining;
    this.emitTick();

    if (remaining <= 0) {
      this.running = false;
      this.targetEndMs = null;
      this.clearIntervalOnly();
      if (this.onComplete) {
        this.onComplete(this.getSnapshot());
      }
    }
  }

  emitTick() {
    if (this.onTick) {
      this.onTick(this.getSnapshot());
    }
  }

  getSnapshot() {
    const remainingSeconds = Math.max(0, Math.ceil(this.remainingMs / 1000));
    const progress =
      this.totalSeconds > 0
        ? Math.min(1, Math.max(0, 1 - this.remainingMs / (this.totalSeconds * 1000)))
        : 0;
    return {
      totalSeconds: this.totalSeconds,
      remainingMs: this.remainingMs,
      remainingSeconds,
      formatted: formatClock(remainingSeconds),
      progress,
      running: this.running,
      targetEndMs: this.targetEndMs
    };
  }

  clearIntervalOnly() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
