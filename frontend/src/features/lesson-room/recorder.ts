import { resources } from '@/api/resources';
/** Captures the teacher's microphone and received audio, never camera/screen video.
 * Each interval gets a fresh MediaRecorder, so every uploaded file is independently decodable. */
export class LessonRecorder {
  private context: AudioContext;
  private destination: MediaStreamAudioDestinationNode;
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private oscillator: OscillatorNode;
  private recorder: MediaRecorder | null = null;
  private rotateTimer: ReturnType<typeof setTimeout> | undefined;
  private monitor: ReturnType<typeof setInterval> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private queue: Promise<void> = Promise.resolve();
  private stopped = false;
  private index = 0;
  private origin = performance.now();
  private stopPromise: Promise<void> | undefined;
  private incomplete = false;
  private sessionId = '';
  private mime: string;

  constructor(
    private lessonId: number,
    private streams: () => MediaStream[],
    private failure: () => void,
    private done: () => void
  ) {
    if (typeof AudioContext === 'undefined' || typeof MediaRecorder === 'undefined')
      throw Error('Recording unsupported');

    this.mime =
      ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((type) =>
        MediaRecorder.isTypeSupported(type)
      ) || '';

    if (!this.mime) throw Error('Recording unsupported');

    this.context = new AudioContext();
    this.destination = this.context.createMediaStreamDestination();
    // Keep the output clock running even when everyone mutes their microphone.
    this.oscillator = this.context.createOscillator();

    const gain = this.context.createGain();

    gain.gain.value = 0;
    this.oscillator.connect(gain).connect(this.destination);
    this.oscillator.start();
  }

  async prepare() {
    await this.context.resume();
  }

  markIncomplete() {
    this.incomplete = true;
  }

  start(sessionId: string) {
    if (this.stopped) throw Error('Recorder disposed');

    this.sessionId = sessionId;
    this.origin = performance.now();
    this.mix();
    this.segment();
    this.monitor = setInterval(() => this.mix(), 500);
    this.heartbeat = setInterval(() => {
      void resources.recordingHeartbeat(this.lessonId, sessionId).catch(() => {
        this.incomplete = true;
        this.failure();
        void this.stop(true);
      });
    }, 30000);
  }

  private mix() {
    const tracks = new Map(
      this.streams()
        .flatMap((stream) => stream.getAudioTracks())
        .filter((track) => track.readyState === 'live')
        .map((track) => [track.id, track])
    );

    for (const [id, node] of this.sources)
      if (!tracks.has(id)) {
        node.disconnect();
        this.sources.delete(id);
      }

    for (const [id, track] of tracks)
      if (!this.sources.has(id)) {
        const node = this.context.createMediaStreamSource(new MediaStream([track]));

        node.connect(this.destination);
        this.sources.set(id, node);
      }
  }

  private segment() {
    if (this.stopped) return;

    if (this.index >= 320 || performance.now() - this.origin >= 14400000) {
      void this.stop();

      return;
    }

    const recorder = (this.recorder = new MediaRecorder(this.destination.stream, {
      mimeType: this.mime,
      audioBitsPerSecond: 64000,
    }));
    const index = this.index++;
    const offset = (performance.now() - this.origin) / 1000;
    const blobs: Blob[] = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size) blobs.push(event.data);
    };
    recorder.onerror = () => {
      this.incomplete = true;
      this.failure();
      void this.stop(true);
    };
    recorder.onstop = () => {
      const duration = (performance.now() - this.origin) / 1000 - offset;
      const audio = new Blob(blobs, { type: this.mime });

      this.queue = this.queue.then(async () => {
        if (!audio.size || duration > 120 || audio.size > 2 * 1024 * 1024) {
          this.incomplete = true;

          return;
        }

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await resources.recordingChunk(
              this.lessonId,
              this.sessionId,
              index,
              audio,
              offset,
              duration
            );

            return;
          } catch {
            if (attempt === 2) {
              this.incomplete = true;
              this.failure();
              void this.stop(true);

              return;
            }

            await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
          }
        }
      });

      if (!this.stopped) this.segment();
    };
    recorder.start();
    this.rotateTimer = setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, 45000);
  }

  stop(incomplete = false): Promise<void> {
    this.incomplete ||= incomplete;

    if (this.stopPromise) return this.stopPromise;

    this.stopped = true;
    clearTimeout(this.rotateTimer);
    clearInterval(this.monitor);
    clearInterval(this.heartbeat);
    this.stopPromise = (async () => {
      const recorder = this.recorder;

      if (recorder && recorder.state !== 'inactive')
        await new Promise<void>((resolve) => {
          recorder.addEventListener('stop', () => resolve(), { once: true });
          recorder.stop();
        });

      try {
        await this.queue;

        if (this.sessionId)
          await resources.finishRecording(
            this.lessonId,
            this.sessionId,
            this.index,
            this.incomplete
          );
      } catch {
        this.failure();
      } finally {
        this.release();
        this.done();
      }
    })();

    return this.stopPromise;
  }

  private release() {
    for (const source of this.sources.values()) source.disconnect();

    this.sources.clear();
    this.oscillator.stop();

    for (const track of this.destination.stream.getTracks()) track.stop();

    void this.context.close();
  }

  dispose() {
    void this.stop(true);
  }
}
