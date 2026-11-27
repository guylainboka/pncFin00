import React, { useEffect, useRef, useState } from 'react';
import { pncApi } from '../services/api';
import { IncidentReport, MediaAttachment, UserProfile } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface SilentAlertScreenProps {
  user: UserProfile;
  reports: IncidentReport[];
  onRefreshStatus: () => void;
  onCancel: () => void;
  onTriggerSilentAlert: (payload: {
    latitude?: number;
    longitude?: number;
    address?: string;
    attachments: MediaAttachment[];
    notifyContacts: string[];
  }) => Promise<IncidentReport>;
}

function readBlobAsDataUrl(blob: Blob): Promise<string | undefined> {
  if (blob.size > 900_000) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

export const SilentAlertScreen: React.FC<SilentAlertScreenProps> = ({
  user,
  reports,
  onRefreshStatus,
  onCancel,
  onTriggerSilentAlert,
}) => {
  const [sending, setSending] = useState(true);
  const [sentReport, setSentReport] = useState<IncidentReport | null>(null);
  const [error, setError] = useState('');

  const [gpsStatus, setGpsStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number;
    longitude: number;
    address?: string;
  } | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recordStartRef = useRef<number>(0);
  const gpsRef = useRef(gpsCoords);
  const sentStartedRef = useRef(false);

  gpsRef.current = gpsCoords;

  const stopHardware = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // Ignore stop errors
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
    setMicActive(false);
  };

  const captureSnapshotFromVideo = (): MediaAttachment | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }
    try {
      const canvas = document.createElement('canvas');
      const maxW = 640;
      const scale = Math.min(1, maxW / video.videoWidth);
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      return {
        id: `att-cam-${Date.now()}`,
        type: 'photo',
        name: `Photo caméra (${new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        })})`,
        sizeOrDuration: `${Math.max(12, Math.round((dataUrl.length * 0.75) / 1024))} Ko`,
        dataUrl,
      };
    } catch {
      return null;
    }
  };

  const finalizeAudioSnippet = (): Promise<MediaAttachment | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const started = recordStartRef.current;
      recorder.onstop = async () => {
        const durationSec = Math.max(1, Math.round((Date.now() - started) / 1000));
        const mins = Math.floor(durationSec / 60);
        const secs = String(durationSec % 60).padStart(2, '0');
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) {
          resolve(null);
          return;
        }
        const dataUrl = await readBlobAsDataUrl(blob);
        resolve({
          id: `att-mic-${Date.now()}`,
          type: 'audio',
          name: `Audio micro (${new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          })})`,
          sizeOrDuration: `${mins}:${secs}`,
          dataUrl,
        });
      };
      try {
        recorder.stop();
      } catch {
        resolve(null);
      }
    });
  };

  useEffect(() => {
    let mounted = true;

    // 1. Open GPS immediately
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (!mounted) return;
          const { latitude, longitude } = pos.coords;
          try {
            const geo = await pncApi.geocode(latitude, longitude);
            if (!mounted) return;
            setGpsCoords({ latitude, longitude, address: geo.address });
          } catch {
            if (!mounted) return;
            setGpsCoords({ latitude, longitude });
          }
          setGpsStatus('ready');
        },
        () => {
          if (!mounted) return;
          setGpsStatus('unavailable');
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setGpsStatus('unavailable');
    }

    // 2. Open Camera & Microphone immediately
    const openCameraAndMic = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: true,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'environment' },
            });
          } catch {
            stream = null;
          }
        }
      }

      if (!mounted) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      if (!stream) return;

      streamRef.current = stream;
      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;
      setCamActive(hasVideo);
      setMicActive(hasAudio);

      if (hasVideo && videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {
          // Silent autoplay fallback
        });
      }

      if (hasAudio && typeof MediaRecorder !== 'undefined') {
        try {
          const audioStream = new MediaStream(stream.getAudioTracks());
          const recorder = new MediaRecorder(audioStream);
          audioChunksRef.current = [];
          recordStartRef.current = Date.now();
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunksRef.current.push(e.data);
          };
          recorder.start(300);
          recorderRef.current = recorder;
        } catch {
          // Ignore recorder error
        }
      }
    };

    void openCameraAndMic();

    // 3. Send silent SOS immediately after brief 1.4s capture window (zero sound)
    const sendTimer = window.setTimeout(async () => {
      if (!mounted || sentStartedRef.current) return;
      sentStartedRef.current = true;
      setSending(true);
      setError('');

      try {
        const attachments: MediaAttachment[] = [];
        const photo = captureSnapshotFromVideo();
        if (photo) attachments.push(photo);

        const audio = await finalizeAudioSnippet();
        if (audio) attachments.push(audio);

        const currentGps = gpsRef.current;
        const notifyContacts = user.emergencyContact?.trim() ? [user.emergencyContact.trim()] : [];

        const created = await onTriggerSilentAlert({
          latitude: currentGps?.latitude,
          longitude: currentGps?.longitude,
          address: currentGps?.address || user.commune || 'Position GPS',
          attachments,
          notifyContacts,
        });
        if (!mounted) return;
        setSentReport(created);
      } catch (err) {
        if (!mounted) return;
        setError(
          err instanceof Error ? err.message : "Impossible d'envoyer le SOS silencieux."
        );
      } finally {
        if (mounted) setSending(false);
      }
    }, 1400);

    return () => {
      mounted = false;
      window.clearTimeout(sendTimer);
      stopHardware();
    };
  }, []);

  // Poll PNC confirmation while waiting for receipt
  const liveReport =
    (sentReport && reports.find((r) => r.id === sentReport.id)) || sentReport;
  const isReceivedByPnc = Boolean(liveReport && liveReport.status !== 'Nouvelle');

  useEffect(() => {
    if (!sentReport || isReceivedByPnc) return;
    const interval = window.setInterval(() => {
      onRefreshStatus();
    }, 4000);
    return () => window.clearInterval(interval);
  }, [sentReport, isReceivedByPnc, onRefreshStatus]);

  const handleClose = () => {
    stopHardware();
    onCancel();
  };

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface flex flex-col">
      {/* Header matching PNC Alerte design */}
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Retour"
            onClick={handleClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
          </button>
          <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Alerte silencieuse
          </h1>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-sos-container text-on-sos-container font-label text-[11px] font-semibold flex items-center gap-1">
          <MaterialIcon name="volume_off" className="text-[14px]" />
          <span>Silencieux</span>
        </span>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 py-6 flex flex-col justify-between gap-5">
        <div className="flex flex-col gap-4">
          {/* SOS Status Card */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col items-center text-center gap-3 shadow-xs">
            {sending ? (
              <>
                <div className="w-14 h-14 rounded-full bg-sos-container text-sos-red flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-sos-red border-t-transparent animate-spin" />
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-lg font-bold">Envoi du SOS silencieux...</h2>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Envoi discret vers la PNC et vos proches.
                  </p>
                </div>
              </>
            ) : error ? (
              <>
                <span className="w-14 h-14 rounded-full bg-sos-container text-sos-red flex items-center justify-center">
                  <MaterialIcon name="error" filled className="text-[30px]" />
                </span>
                <p className="font-headline text-base font-bold text-sos-red">{error}</p>
              </>
            ) : (
              <>
                <span
                  className={`w-14 h-14 rounded-full flex items-center justify-center ${
                    isReceivedByPnc
                      ? 'bg-success-container text-success'
                      : 'bg-light-secondary-container text-light-primary'
                  }`}
                >
                  <MaterialIcon
                    name={isReceivedByPnc ? 'verified' : 'check_circle'}
                    filled
                    className="text-[30px]"
                  />
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-lg font-bold">
                    SOS d&apos;urgence silencieux envoyé
                  </h2>
                  {liveReport && (
                    <p className="font-mono text-xs font-semibold text-light-primary-container dark:text-dark-primary tabular-nums">
                      {liveReport.reference}
                    </p>
                  )}
                </div>

                {/* Live PNC Reception Status */}
                <div
                  className={`w-full rounded-lg p-3.5 text-xs font-semibold flex items-center justify-center gap-2 ${
                    isReceivedByPnc
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  <MaterialIcon
                    name={isReceivedByPnc ? 'local_police' : 'schedule'}
                    filled
                    className="text-[18px] shrink-0"
                  />
                  <span>
                    {isReceivedByPnc
                      ? `Reçu par la PNC · ${liveReport?.status}`
                      : 'En attente de confirmation de la PNC...'}
                  </span>
                </div>

                {liveReport?.patrolUnit && (
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Équipe en route : {liveReport.patrolUnit}
                    {liveReport.etaMinutes ? ` (${liveReport.etaMinutes} min)` : ''}
                  </p>
                )}
              </>
            )}
          </section>

          {/* Direct Camera + Microphone + GPS Preview */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden shadow-xs">
            <div className="relative w-full h-44 bg-brand-navy flex items-center justify-center overflow-hidden">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${camActive ? 'opacity-100' : 'opacity-0'}`}
              />
              {!camActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-light-inverse-primary px-4 text-center">
                  <MaterialIcon name="videocam" className="text-[28px]" />
                  <span className="text-xs font-medium">Caméra ouverte</span>
                </div>
              )}
            </div>

            <div className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-medium">
                <MaterialIcon
                  name="videocam"
                  className={`text-[16px] ${camActive ? 'text-success' : 'text-light-on-surface-variant'}`}
                />
                <span>{camActive ? 'Caméra active' : 'Caméra prête'}</span>
              </div>

              <div className="flex items-center gap-1.5 font-medium">
                <MaterialIcon
                  name="mic"
                  className={`text-[16px] ${micActive ? 'text-success' : 'text-light-on-surface-variant'}`}
                />
                <span>{micActive ? 'Micro actif' : 'Micro prêt'}</span>
              </div>

              <div className="flex items-center gap-1.5 font-medium truncate max-w-full">
                <MaterialIcon
                  name="my_location"
                  className={`text-[16px] ${
                    gpsStatus === 'ready' ? 'text-success' : 'text-light-primary'
                  }`}
                />
                <span className="truncate">
                  {gpsCoords?.address || user.commune || 'Position GPS'}
                </span>
              </div>
            </div>
          </section>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="w-full min-h-12 px-6 py-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-headline text-sm font-semibold hover:bg-light-surface-container transition-colors"
        >
          Fermer
        </button>
      </main>
    </div>
  );
};
