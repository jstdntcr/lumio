import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  ScreenShareOff,
  PhoneOff,
  Users,
  Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar } from '@/components/ui/avatar';
import type { LessonRoomClient, RoomState } from './client';
import type { MediaState } from '@/api/types';

function VideoTile({
  stream,
  name,
  local = false,
  media,
  connection,
}: {
  stream: MediaStream | null;
  name: string;
  local?: boolean;
  media: MediaState;
  connection?: RTCPeerConnectionState;
}) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const node = video.current;

    if (!node) return;

    let current = true;

    node.srcObject = stream;
    setBlocked(false);

    if (stream)
      void node.play().catch((error) => {
        if (
          current &&
          node.paused &&
          stream.getTracks().length &&
          (error as DOMException).name !== 'AbortError'
        )
          setBlocked(true);
      });

    return () => {
      current = false;
      node.srcObject = null;
    };
  }, [stream]);

  const visible = media.sharing || media.camera;

  return (
    <div
      className={`video-tile ${media.sharing ? 'video-tile-screen' : ''}`}
      data-peer-connection={connection || 'local'}
    >
      <video
        ref={video}
        autoPlay
        playsInline
        muted={local}
        aria-label={name}
        onPlaying={() => setBlocked(false)}
        onLoadedMetadata={(event) => {
          const node = event.currentTarget;

          void node.play().catch(() => {
            if (node.paused && !local) setBlocked(true);
          });
        }}
        className={`h-full w-full ${media.sharing ? 'object-contain' : 'object-cover'} ${local && !media.sharing ? 'video-mirrored' : ''} ${visible ? '' : 'opacity-0'}`}
      />
      {!visible && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Avatar name={name} className="size-20 text-2xl" />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-black/65 px-3 py-2 text-sm text-white">
        <span className="min-w-0 break-words">
          {name}
          {local && ` · ${t('room.you')}`}
          {media.sharing && ` · ${t('room.sharing')}`}
        </span>
        <span className="inline-flex items-center gap-2">
          {!media.microphone && <MicOff aria-label={t('room.micOff')} className="size-4" />}
          {connection && connection !== 'connected' && (
            <span>{t(connection === 'failed' ? 'room.failed' : 'room.connecting')}</span>
          )}
        </span>
      </div>
      {blocked && !local && (
        <Button
          className="absolute top-3 left-3"
          size="sm"
          onClick={() => {
            void video.current
              ?.play()
              .then(() => setBlocked(false))
              .catch(() => {});
          }}
        >
          <Volume2 />
          {t('room.playMedia')}
        </Button>
      )}
    </div>
  );
}

export function VideoPanel({
  client,
  state,
  role,
  name,
  planned,
}: {
  client: LessonRoomClient | null;
  state: RoomState;
  role: string;
  name: string;
  planned: boolean;
}) {
  const { t } = useTranslation();
  const [microphone, setMicrophone] = useState(true);
  const [camera, setCamera] = useState(true);
  const participant = role === 'student' || role === 'tutor';

  return (
    <section aria-label={t('room.video')} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t('room.video')}</h2>
        <p role="status" className="text-sm text-muted-foreground">
          {t(
            state.connection === 'connected'
              ? 'На связи'
              : state.connection === 'connecting'
                ? 'room.connecting'
                : 'room.reconnecting'
          )}
        </p>
      </div>
      {state.active ? (
        <>
          <div className="video-grid">
            <VideoTile stream={state.local} name={name} local media={state.media} />
            {state.peers.map((peer) => (
              <VideoTile
                key={peer.peerId}
                stream={peer.stream}
                name={peer.name}
                media={
                  peer.media || {
                    microphone: true,
                    camera: true,
                    sharing: false,
                  }
                }
                connection={peer.connection}
              />
            ))}
          </div>
          {!state.peers.length && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="size-4" />
              {t('room.waiting')}
            </p>
          )}
          <div className="flex flex-wrap gap-2" aria-label={t('room.callControls')}>
            <Button
              variant={state.media.microphone ? 'secondary' : 'default'}
              disabled={state.requesting}
              aria-label={t(state.media.microphone ? 'room.muteMic' : 'room.unmuteMic')}
              aria-pressed={state.media.microphone}
              onClick={() => void client?.toggle('audio')}
            >
              {state.media.microphone ? <Mic /> : <MicOff />}
              {t('room.microphone')}
            </Button>
            <Button
              variant={state.media.camera ? 'secondary' : 'default'}
              disabled={state.requesting}
              aria-label={t(state.media.camera ? 'room.stopCamera' : 'room.startCamera')}
              aria-pressed={state.media.camera}
              onClick={() => void client?.toggle('video')}
            >
              {state.media.camera ? <Video /> : <VideoOff />}
              {t('room.camera')}
            </Button>
            <Button
              variant="secondary"
              disabled={state.requesting}
              aria-pressed={state.media.sharing}
              onClick={() => {
                if (state.media.sharing) void client?.stopSharing();
                else void client?.share();
              }}
            >
              {state.media.sharing ? <ScreenShareOff /> : <ScreenShare />}
              {t(state.media.sharing ? 'room.stopSharing' : 'room.shareScreen')}
            </Button>
            <Button variant="destructive" onClick={() => void client?.leave()}>
              <PhoneOff />
              {t('room.leaveCall')}
            </Button>
          </div>
        </>
      ) : (
        <Card className="space-y-4 border border-border">
          <h3 className="font-sans text-lg font-semibold">
            {t(!participant ? 'room.observer' : !planned ? 'room.lessonClosed' : 'room.ready')}
          </h3>
          <p className="max-w-xl text-sm text-muted-foreground">
            {t(
              !participant
                ? 'room.observerHint'
                : !planned
                  ? 'room.lessonClosedHint'
                  : 'room.joinHint'
            )}
          </p>
          {participant && planned && (
            <>
              <div className="flex flex-wrap gap-5">
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <Checkbox
                    checked={microphone}
                    onChange={(event) => setMicrophone(event.target.checked)}
                    disabled={state.requesting}
                  />
                  {t('room.microphone')}
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <Checkbox
                    checked={camera}
                    onChange={(event) => setCamera(event.target.checked)}
                    disabled={state.requesting}
                  />
                  {t('room.camera')}
                </label>
              </div>
              <Button
                disabled={
                  !client ||
                  !state.canPublish ||
                  state.connection !== 'connected' ||
                  state.requesting
                }
                onClick={() => void client?.enter(microphone, camera)}
              >
                {t(state.requesting ? 'room.requesting' : 'room.joinCall')}
              </Button>
              {state.requesting && (
                <Button variant="secondary" onClick={() => void client?.leave()}>
                  {t('room.cancelJoining')}
                </Button>
              )}
            </>
          )}
        </Card>
      )}
      {state.error && (
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/40 bg-card p-4">
          <p className="text-sm">{t(state.error)}</p>
          {state.active && (
            <Button
              variant="secondary"
              disabled={state.requesting}
              onClick={() => void client?.retry()}
            >
              {t('room.retryCall')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
