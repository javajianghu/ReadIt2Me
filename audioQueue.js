// audioQueue.js

class AudioQueue {
  constructor() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    this.isPlaying = false; // Track if currently playing
    this.currentAudio = null;
    this.onProgress = null;
    this.onComplete = null;
    this.onError = null;
    this.singlePlayMode = false; // When true, don't auto-advance to next
  }

  enqueue(audioUrl) {
    this.queue.push(audioUrl);
  }

  clear() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    this.isPlaying = false;
    this.singlePlayMode = false;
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
    this.isPlaying = false;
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
      this.isPlaying = false;
      this.onComplete?.();
      return;
    }

    const url = this.queue[this.currentIndex];
    this.currentAudio = new Audio(url);

    this.currentAudio.addEventListener('ended', () => {
      if (!this.isPaused && !this.singlePlayMode) {
        this.currentIndex++;
        this.notifyProgress();
        this.playCurrent();
      } else if (!this.isPaused && this.singlePlayMode) {
        this.isPlaying = false;
        this.onComplete?.();
      }
    });

    this.currentAudio.addEventListener('error', (e) => {
      this.isPlaying = false;
      this.onError?.(e.message || 'Playback error');
    });

    this.currentAudio.play();
    this.isPlaying = true;
    this.notifyProgress();
  }

  notifyProgress() {
    this.onProgress?.(this.currentIndex, this.queue.length);
  }
}
