import type { MediaState, RoomPeer } from '@/api/types';

export interface Signal {
  lessonId: number;
  from: string;
  userId: number;
  type: 'offer' | 'answer' | 'ice-candidate';
  data: RTCSessionDescriptionInit & RTCIceCandidateInit;
}

export interface PeerSnapshot extends RoomPeer {
  stream: MediaStream;
  connection: RTCPeerConnectionState;
}
/** One mesh edge. Deterministic polite/impolite roles resolve simultaneous offers. */
export class MediaPeer {
  readonly pc: RTCPeerConnection;
  readonly stream = new MediaStream();
  private makingOffer = false;
  private ignoreOffer = false;
  private settingAnswer = false;
  private closed = false;
  private candidates: RTCIceCandidateInit[] = [];
  private queue = Promise.resolve();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private restarts = 0;
  private audio: RTCRtpSender;
  private video: RTCRtpSender;

  constructor(
    readonly info: RoomPeer,
    localId: string,
    configuration: RTCConfiguration,
    local: MediaStream,
    private send: (
      type: Signal['type'],
      data: RTCSessionDescriptionInit | RTCIceCandidateInit
    ) => Promise<void>,
    private changed: () => void,
    private error: () => void
  ) {
    const pc = (this.pc = new RTCPeerConnection(configuration));

    this.polite = localId > info.peerId;
    this.audio = pc.addTransceiver(local.getAudioTracks()[0] || 'audio', {
      direction: 'sendrecv',
      streams: [local],
    }).sender;
    this.video = pc.addTransceiver(local.getVideoTracks()[0] || 'video', {
      direction: 'sendrecv',
      streams: [local],
    }).sender;
    pc.ontrack = (event) => {
      if (!this.stream.getTracks().includes(event.track)) this.stream.addTrack(event.track);

      event.track.onended = () => {
        this.stream.removeTrack(event.track);
        this.changed();
      };
      this.changed();
    };
    pc.onicecandidate = (event) => {
      if (event.candidate)
        void this.send('ice-candidate', event.candidate.toJSON()).catch(() => {
          if (!this.closed) this.error();
        });
    };
    pc.onnegotiationneeded = async () => {
      // Only one side initiates the first offer; perfect negotiation still handles later collisions.
      if (this.polite && !pc.remoteDescription) return;

      try {
        this.makingOffer = true;
        await pc.setLocalDescription();

        if (!this.closed && pc.localDescription)
          await this.send(pc.localDescription.type as 'offer' | 'answer', {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          });
      } catch {
        if (!this.closed) this.error();
      } finally {
        this.makingOffer = false;
      }
    };
    pc.onconnectionstatechange = () => {
      this.changed();
      clearTimeout(this.retryTimer);

      if (pc.connectionState === 'connected') this.restarts = 0;

      if (pc.connectionState === 'failed') this.restart();

      if (pc.connectionState === 'disconnected')
        this.retryTimer = setTimeout(() => this.restart(), 4000);
    };
  }

  private polite: boolean;

  snapshot(): PeerSnapshot {
    return {
      ...this.info,
      stream: this.stream,
      connection: this.pc.connectionState,
    };
  }

  media(state: MediaState) {
    this.info.media = state;
    this.changed();
  }

  private restart() {
    if (this.closed) return;

    if (this.restarts++ < 2) this.pc.restartIce();
    else this.error();
  }

  receive(signal: Signal) {
    this.queue = this.queue.then(async () => {
      if (this.closed) return;

      try {
        if (signal.type === 'ice-candidate') {
          if (this.ignoreOffer) return;

          if (!this.pc.remoteDescription) {
            this.candidates.push(signal.data);

            return;
          }

          await this.pc.addIceCandidate(signal.data);

          return;
        }

        const ready =
          !this.makingOffer && (this.pc.signalingState === 'stable' || this.settingAnswer);

        this.ignoreOffer = signal.type === 'offer' && !ready && !this.polite;

        if (this.ignoreOffer) {
          this.candidates = [];

          return;
        }

        this.settingAnswer = signal.type === 'answer';

        try {
          await this.pc.setRemoteDescription({
            type: signal.type,
            sdp: signal.data.sdp,
          });
        } finally {
          this.settingAnswer = false;
        }

        for (const candidate of this.candidates.splice(0)) await this.pc.addIceCandidate(candidate);

        if (signal.type === 'offer') {
          await this.pc.setLocalDescription();

          if (this.pc.localDescription)
            await this.send('answer', {
              type: 'answer',
              sdp: this.pc.localDescription.sdp,
            });
        }
      } catch {
        if (!this.closed && !this.ignoreOffer) this.error();
      }
    });

    return this.queue;
  }

  async replace(kind: 'audio' | 'video', track: MediaStreamTrack | null) {
    if (!this.closed) await (kind === 'audio' ? this.audio : this.video).replaceTrack(track);
  }

  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.pc.onnegotiationneeded = null;
    this.pc.onicecandidate = null;
    this.pc.onconnectionstatechange = null;
    this.pc.ontrack = null;
    this.pc.close();

    for (const track of this.stream.getTracks()) track.stop();
  }
}
