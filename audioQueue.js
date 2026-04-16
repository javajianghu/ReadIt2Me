// audioQueue.js

class AudioQueue {
  constructor() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    this.currentAudio = null;
    this.onProgress = null;
    this.onComplete = null;
    this.onError = null;
  }

  enqueue(audioUrl) {
    this.queue.push(audioUrl);
  }

  clear() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
  }

  play() {
    if (this.queue.length === 0) return;

    this.isPaused = false;
    this.playCurrent();
  }

  pause() {
    this.isPaused = true;
    if (this.currentAudio) {
      this.currentAudio.pause();
    }
  }

  resume() {
    this.isPaused = false;
    if (this.currentAudio) {
      this.currentAudio.play();
    }
  }

  stop() {
    this.clear();
    this.notifyProgress();
  }

  get length() {
    return this.queue.length;
  }

  get current() {
    return this.currentIndex;
  }

  playCurrent() {
    if (this.currentIndex >= this.queue.length) {
      this.onComplete?.();
      return;
    }

    const url = this.queue[this.currentIndex];
    this.currentAudio = new Audio(url);

    this.currentAudio.addEventListener('ended', () => {
      if (!this.isPaused) {
        this.currentIndex++;
        this.notifyProgress();
        this.playCurrent();
      }
    });

    this.currentAudio.addEventListener('error', (e) => {
      this.onError?.(e.message || 'Playback error');
    });

    this.currentAudio.play();
  }

  notifyProgress() {
    this.onProgress?.(this.currentIndex, this.queue.length);
  }
}
