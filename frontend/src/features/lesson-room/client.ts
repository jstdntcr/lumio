import type { Socket } from 'socket.io-client';
import type { ChatMessage, MediaState, RoomPeer, RtcConfig, User } from '@/api/types';
import { resources } from '@/api/resources';
import { workspaceKey } from '@/api/lesson-workspace';
import { queryClient } from '@/lib/query-client';
import { MediaPeer, type PeerSnapshot, type Signal } from './peer';

interface Joined {
  lessonId: number;
  peers: RoomPeer[];
  canPublish: boolean;
  mediaJoined: boolean;
}

interface Ack<T> {
  ok: boolean;
  data: T;
  error?: { status: number; message: string };
}

export interface RoomState {
  connection: 'connecting' | 'connected' | 'offline' | 'forbidden';
  canPublish: boolean;
  active: boolean;
  requesting: boolean;
  local: MediaStream | null;
  media: MediaState;
  peers: PeerSnapshot[];
  messages: ChatMessage[];
  deleted: string[];
  error: string | null;
  turnConfigured: boolean;
  revision: number;
}

export class LessonRoomClient {
  private state: RoomState = {
    connection: 'connecting',
    canPublish: false,
    active: false,
    requesting: false,
    local: null,
    media: { microphone: false, camera: false, sharing: false },
    peers: [],
    messages: [],
    deleted: [],
    error: null,
    turnConfigured: false,
    revision: 0,
  };
  private listeners = new Set<() => void>();
  private socket: Socket | null = null;
  private detach: (() => void) | undefined;
  private peers = new Map<string, MediaPeer>();
  private peerMedia = new Map<string, MediaState>();
  private signals: Signal[] = [];
  private joining = false;
  private dead = false;
  private mediaVersion = 0;
  private joinVersion = 0;
  private camera: MediaStreamTrack | null = null;
  private microphone: MediaStreamTrack | null = null;
  private display: MediaStreamTrack | null = null;
  private config: RtcConfig | null = null;

  constructor(
    readonly lessonId: number,
    readonly user: User
  ) {}

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<RoomState>) {
    if (this.dead) return;

    this.state = { ...this.state, ...patch };

    for (const listener of this.listeners) listener();
  }

  private changed = () => {
    const peers = [...this.peers.values()].map((peer) => peer.snapshot());

    this.update({
      peers,
      ...(this.state.error === 'room.connectionFailed' &&
      peers.length &&
      peers.every((peer) => peer.connection === 'connected')
        ? { error: null }
        : {}),
    });
  };

  private resetPeers() {
    for (const peer of this.peers.values()) peer.close();

    this.peers.clear();
    this.peerMedia.clear();
    this.signals = [];
    this.changed();
  }

  private async emit<T>(type: string, payload: object): Promise<T> {
    const socket = this.socket;

    if (!socket?.connected) throw Object.assign(new Error('Offline'), { status: 503 });

    const result: Ack<T> = await socket
      .timeout(8000)
      .emitWithAck(type, { lessonId: this.lessonId, ...payload });

    if (!result.ok) {
      if (result.error?.status === 403 || result.error?.status === 404) this.revoked();

      throw Object.assign(new Error(result.error?.message || 'Realtime unavailable'), {
        status: result.error?.status,
      });
    }

    return result.data;
  }

  private ensure(info: RoomPeer) {
    if (
      !this.state.active ||
      !this.config ||
      !this.socket?.id ||
      !this.state.local ||
      info.peerId === this.socket.id
    )
      return;

    const media = this.peerMedia.get(info.peerId) || info.media;
    const existing = this.peers.get(info.peerId);

    if (existing) {
      if (media) existing.media(media);

      return;
    }

    info = { ...info, media };

    const peer = new MediaPeer(
      info,
      this.socket.id,
      { iceServers: this.config.iceServers },
      this.state.local,
      async (type, data) => {
        await this.emit('webrtc:signal', { to: info.peerId, type, data });
      },
      this.changed,
      () => {
        if (
          this.state.active &&
          this.socket?.connected &&
          [...this.peers.values()].some((peer) => peer.pc.connectionState !== 'connected')
        )
          this.update({ error: 'room.connectionFailed' });
      }
    );

    this.peers.set(info.peerId, peer);
    this.changed();
  }

  private async join() {
    const version = ++this.joinVersion;

    this.joining = true;

    try {
      if (this.state.active && this.config && this.config.expiresAt < Date.now() + 60000) {
        this.config = await resources.rtcConfig(this.lessonId);
      }

      const result = await this.emit<Joined>('lesson:join', {
        media: this.state.active,
      });

      if (this.dead || version !== this.joinVersion) return;

      if (this.state.active && !result.mediaJoined) this.stopMedia();

      this.update({
        connection: 'connected',
        canPublish: result.canPublish,
        revision: this.state.revision + 1,
      });

      for (const panel of ['homework', 'quizzes', 'board'] as const)
        void queryClient.invalidateQueries({ queryKey: workspaceKey(this.lessonId, panel) });

      for (const info of result.peers) this.ensure(info);

      this.joining = false;

      for (const signal of this.signals.splice(0))
        void this.peers.get(signal.from)?.receive(signal);

      if (this.state.active) void this.publishMedia();
    } catch (error) {
      if (!this.dead && version === this.joinVersion && this.state.connection !== 'forbidden')
        this.update({
          connection: 'offline',
          error: this.state.active ? 'room.connectionFailed' : null,
        });
    } finally {
      if (version === this.joinVersion) this.joining = false;
    }
  }

  attach(socket: Socket | null) {
    if (this.dead) return;

    this.detach?.();
    this.detach = undefined;
    this.socket = socket;
    this.joinVersion++;
    this.resetPeers();

    if (!socket) {
      this.update({ connection: 'offline' });

      return;
    }

    const connect = () => {
      this.resetPeers();
      this.update({ connection: 'connecting' });
      void this.join();
    };
    const disconnect = () => {
      this.joinVersion++;
      this.resetPeers();
      this.update({ connection: 'offline' });
    };
    const peerJoined = (data: RoomPeer & { lessonId: number }) => {
      if (data.lessonId === this.lessonId) this.ensure(data);
    };
    const peerLeft = (data: { lessonId: number; peerId: string }) => {
      if (data.lessonId !== this.lessonId) return;

      this.peers.get(data.peerId)?.close();
      this.peers.delete(data.peerId);
      this.peerMedia.delete(data.peerId);
      this.changed();
    };
    const signal = (data: Signal) => {
      if (data.lessonId !== this.lessonId || !this.state.active) return;

      if (this.joining) {
        if (this.signals.length < 200) this.signals.push(data);
      } else void this.peers.get(data.from)?.receive(data);
    };
    const message = (data: ChatMessage) => {
      if (data.lessonId === this.lessonId)
        this.update({
          messages: [...this.state.messages.filter((message) => message._id !== data._id), data],
        });
    };
    const read = (data: {
      lessonId: number;
      messageId: string;
      userId: number;
      readAt: string;
    }) => {
      if (data.lessonId !== this.lessonId) return;

      this.update({
        messages: this.state.messages.map((message) =>
          message._id === data.messageId
            ? {
                ...message,
                readBy: [
                  ...message.readBy.filter((item) => item.userId !== data.userId),
                  { userId: data.userId, readAt: data.readAt },
                ],
              }
            : message
        ),
      });
      void queryClient.invalidateQueries({
        queryKey: ['private', 'messages', this.lessonId],
      });
    };
    const deleted = (data: { lessonId: number; messageId: string }) => {
      if (data.lessonId === this.lessonId)
        this.update({
          deleted: [...this.state.deleted, data.messageId],
          messages: this.state.messages.filter((message) => message._id !== data.messageId),
        });
    };
    const media = (data: RoomPeer & { lessonId: number }) => {
      if (data.lessonId === this.lessonId && data.media) {
        this.peerMedia.set(data.peerId, data.media);
        this.peers.get(data.peerId)?.media(data.media);
      }
    };
    const revoked = (data: { lessonId: number }) => {
      if (data.lessonId === this.lessonId) this.revoked();
    };
    const updated = (data: { lessonId: number; status: string }) => {
      if (data.lessonId !== this.lessonId) return;

      if (data.status !== 'planned') {
        this.stopMedia();
        this.update({ canPublish: false });
      } else if (!this.state.canPublish && ['student', 'tutor'].includes(this.user.role))
        void this.join();

      void queryClient.invalidateQueries({
        queryKey: ['private', 'lesson', this.lessonId],
      });
    };
    const materials = (data: { lessonId: number }) => {
      if (data.lessonId === this.lessonId)
        void queryClient.invalidateQueries({
          queryKey: ['private', 'materials', 'lesson', this.lessonId],
        });
    };
    const workspace = (panel: 'homework' | 'quizzes' | 'board') => (data: { lessonId: number }) => {
      if (data.lessonId === this.lessonId)
        void queryClient.invalidateQueries({ queryKey: workspaceKey(this.lessonId, panel) });
    };
    const handlers: { [event: string]: (...args: any[]) => void } = {
      connect,
      disconnect,
      'webrtc:peer-joined': peerJoined,
      'webrtc:peer-left': peerLeft,
      'webrtc:signal': signal,
      'webrtc:media-state': media,
      'chat:message': message,
      'chat:updated': message,
      'chat:read': read,
      'chat:deleted': deleted,
      'lesson:access-revoked': revoked,
      'lesson:updated': updated,
      'lesson:materials-updated': materials,
      'lesson:homework-updated': workspace('homework'),
      'lesson:quizzes-updated': workspace('quizzes'),
      'lesson:board-updated': workspace('board'),
    };

    for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler);

    this.detach = () => {
      for (const [event, handler] of Object.entries(handlers)) socket.off(event, handler);

      if (socket.connected) socket.emit('lesson:leave', { lessonId: this.lessonId }, () => {});
    };

    if (socket.connected) connect();
    else this.update({ connection: 'connecting' });
  }

  private revoked() {
    this.joinVersion++;
    this.stopMedia();
    this.update({
      connection: 'forbidden',
      canPublish: false,
      messages: [],
      deleted: [],
    });
  }

  private async publishMedia() {
    try {
      await this.emit('webrtc:media-state', this.state.media);
    } catch {
      /* Disconnect/access handlers own the resulting state. */
    }
  }

  private stopMedia() {
    this.mediaVersion++;
    this.resetPeers();

    const tracks = new Set([
      this.camera,
      this.microphone,
      this.display,
      ...(this.state.local?.getTracks() || []),
    ]);

    for (const track of tracks)
      if (track) {
        track.onended = null;
        track.stop();
      }

    this.camera = null;
    this.microphone = null;
    this.display = null;
    this.update({
      active: false,
      requesting: false,
      local: null,
      media: { microphone: false, camera: false, sharing: false },
    });
  }

  async enter(microphone: boolean, camera: boolean) {
    if (
      this.state.requesting ||
      this.state.active ||
      !this.state.canPublish ||
      !this.socket?.connected
    )
      return;

    const version = ++this.mediaVersion;

    this.update({ requesting: true, error: null });

    let stream: MediaStream | undefined;

    try {
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof RTCPeerConnection === 'undefined'
      )
        throw Object.assign(new Error('Unavailable'), { name: 'Unsupported' });

      const configuration = resources.rtcConfig(this.lessonId);
      // Both-off is a valid receive-only participant, without requesting device access.
      const media =
        !microphone && !camera
          ? Promise.resolve(new MediaStream())
          : navigator.mediaDevices.getUserMedia({
              audio: microphone ? { echoCancellation: true, noiseSuppression: true } : false,
              video: camera
                ? {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    frameRate: { ideal: 24, max: 30 },
                  }
                : false,
            });
      const results = await Promise.allSettled([configuration, media]);

      if (results[1].status === 'fulfilled') stream = results[1].value;

      if (results[0].status === 'rejected') throw results[0].reason;

      if (results[1].status === 'rejected') throw results[1].reason;

      if (this.dead || version !== this.mediaVersion) {
        stream?.getTracks().forEach((track) => track.stop());

        return;
      }

      this.config = results[0].value;
      this.camera = stream!.getVideoTracks()[0] || null;
      this.microphone = stream!.getAudioTracks()[0] || null;
      this.watchTrack(this.camera, 'video');
      this.watchTrack(this.microphone, 'audio');
      this.update({
        active: true,
        local: stream!,
        turnConfigured: this.config.turnConfigured,
        media: {
          microphone: !!this.microphone,
          camera: !!this.camera,
          sharing: false,
        },
      });
      await this.join();
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());

      if (!this.dead && version === this.mediaVersion) {
        this.stopMedia();
        this.update({ error: this.mediaError(error) });
      }
    } finally {
      if (version === this.mediaVersion) this.update({ requesting: false });
    }
  }

  private watchTrack(track: MediaStreamTrack | null, kind: 'audio' | 'video') {
    if (!track) return;

    track.onended = () => {
      if (!this.state.active) return;

      this.update({
        media: {
          ...this.state.media,
          [kind === 'audio' ? 'microphone' : 'camera']: false,
        },
        error: 'room.deviceMissing',
      });
      void this.publishMedia();
    };
  }

  private mediaError(error: unknown) {
    const name = (error as { name?: string })?.name;

    return name === 'NotAllowedError' || name === 'SecurityError'
      ? 'room.permissionDenied'
      : name === 'NotFoundError' || name === 'OverconstrainedError'
        ? 'room.deviceMissing'
        : name === 'NotReadableError'
          ? 'room.deviceBusy'
          : name === 'Unsupported'
            ? 'room.unsupported'
            : 'room.mediaFailed';
  }

  async toggle(kind: 'audio' | 'video') {
    if (!this.state.active || this.state.requesting) return;

    const version = this.mediaVersion;
    const current = kind === 'audio' ? this.microphone : this.camera;
    const key = kind === 'audio' ? 'microphone' : 'camera';
    const enable = !this.state.media[key];

    this.update({ requesting: true, error: null });

    try {
      let track = current;

      if (enable && (!track || track.readyState === 'ended')) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: kind === 'audio',
          video: kind === 'video' ? { width: { ideal: 640 }, height: { ideal: 480 } } : false,
        });

        if (this.dead || version !== this.mediaVersion) {
          stream.getTracks().forEach((item) => item.stop());

          return;
        }

        track = stream.getTracks()[0];

        if (kind === 'audio') this.microphone = track;
        else this.camera = track;

        this.watchTrack(track, kind);

        if (kind === 'audio' || !this.display) {
          const old = this.state.local?.getTracks().find((item) => item.kind === kind);

          if (old) this.state.local?.removeTrack(old);

          this.state.local?.addTrack(track);
          await Promise.all([...this.peers.values()].map((peer) => peer.replace(kind, track)));
        }
      }

      if (this.dead || version !== this.mediaVersion) return;

      if (track) track.enabled = enable;

      this.update({
        local: this.state.local ? new MediaStream(this.state.local.getTracks()) : null,
        media: { ...this.state.media, [key]: enable },
      });
      await this.publishMedia();
    } catch (error) {
      if (version === this.mediaVersion) this.update({ error: this.mediaError(error) });
    } finally {
      if (version === this.mediaVersion) this.update({ requesting: false });
    }
  }

  async share() {
    if (!this.state.active || this.state.requesting || this.display) return;

    const version = this.mediaVersion;

    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.update({ error: 'room.screenUnsupported' });

      return;
    }
    // Invoke in the click handler, before any await: the browser requires transient activation.
    this.update({ requesting: true, error: null });

    let stream: MediaStream | undefined;

    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      if (this.dead || version !== this.mediaVersion) {
        stream.getTracks().forEach((track) => track.stop());

        return;
      }

      const track = stream.getVideoTracks()[0];

      if (!track) throw new Error('No display track');

      await Promise.all([...this.peers.values()].map((peer) => peer.replace('video', track)));

      if (this.dead || version !== this.mediaVersion) {
        track.stop();

        return;
      }

      this.display = track;
      track.onended = () => {
        void this.stopSharing();
      };

      const local = this.state.local!;

      for (const previous of local.getVideoTracks()) local.removeTrack(previous);

      local.addTrack(track);
      this.update({
        local: new MediaStream(local.getTracks()),
        media: { ...this.state.media, sharing: true },
      });
      await this.publishMedia();
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());

      if (version === this.mediaVersion) {
        await Promise.allSettled(
          [...this.peers.values()].map((peer) => peer.replace('video', this.camera))
        );

        if ((error as { name?: string }).name !== 'NotAllowedError')
          this.update({ error: 'room.screenFailed' });
      }
    } finally {
      if (version === this.mediaVersion) this.update({ requesting: false });
    }
  }

  async stopSharing() {
    const version = this.mediaVersion;
    const track = this.display;

    if (!track) return;

    this.display = null;
    track.onended = null;
    track.stop();

    try {
      await Promise.all(
        [...this.peers.values()].map((peer) =>
          peer.replace('video', this.camera?.readyState === 'live' ? this.camera : null)
        )
      );
    } catch {
      this.update({ error: 'room.screenFailed' });
    }

    if (!this.state.active || version !== this.mediaVersion) return;

    const local = this.state.local!;

    for (const item of local.getVideoTracks()) local.removeTrack(item);

    if (this.camera?.readyState === 'live') local.addTrack(this.camera);

    this.update({
      local: new MediaStream(local.getTracks()),
      media: { ...this.state.media, sharing: false },
    });
    await this.publishMedia();
  }

  async leave() {
    this.joinVersion++;
    this.stopMedia();
    this.update({ error: null });

    try {
      await this.emit('webrtc:leave', {});
    } catch {
      /* Local capture is stopped regardless of network availability. */
    }
  }

  async retry() {
    if (!this.state.active || this.state.requesting) return;

    this.update({ error: null, requesting: true });
    this.resetPeers();

    try {
      await this.emit('webrtc:leave', {});
      await this.join();
    } catch {
      this.update({ error: 'room.connectionFailed' });
    } finally {
      this.update({ requesting: false });
    }
  }

  dispose() {
    if (this.dead) return;

    this.detach?.();
    this.detach = undefined;
    this.stopMedia();
    this.dead = true;
    this.listeners.clear();
    this.socket = null;
  }
}
