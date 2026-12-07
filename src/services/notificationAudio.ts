import { ASSETS } from '../data/mockData';

export interface SoundPreset {
  id: string;
  name: string;
  description: string;
  category: 'sos' | 'notification';
  fileName: string;
  durationLabel: string;
  version: string;
}

export interface NotificationSoundPrefs {
  pushEnabled: boolean;
  notifSoundEnabled: boolean;
  sosSoundEnabled: boolean;
  notifSoundId: string;
  sosSoundId: string;
  customNotifAudioDataUrl?: string;
  customNotifFileName?: string;
  customSosAudioDataUrl?: string;
  customSosFileName?: string;
  downloadedIds: string[];
  soundPackVersion: string;
  lastUpdatedAt?: string;
}

export interface InAppPushToast {
  id: string;
  title: string;
  body: string;
  targetScreen?: string;
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: 'notif-classic',
    name: 'Alerte PNC Classique',
    description: 'Double bip clair pour les nouvelles alertes',
    category: 'notification',
    fileName: 'pnc-alerte-classique.wav',
    durationLabel: '0,7 s',
    version: '2.0',
  },
  {
    id: 'notif-chime',
    name: 'Carillon Doux',
    description: 'Son apaisant pour les messages et suivis',
    category: 'notification',
    fileName: 'pnc-carillon-doux.wav',
    durationLabel: '0,9 s',
    version: '2.0',
  },
  {
    id: 'notif-urgent',
    name: 'Signal Prioritaire',
    description: 'Trois notes rapides pour attirer l’attention',
    category: 'notification',
    fileName: 'pnc-signal-prioritaire.wav',
    durationLabel: '1,0 s',
    version: '2.0',
  },
  {
    id: 'notif-radar',
    name: 'Écho Commandement',
    description: 'Impulsion nette pour les alertes officielles',
    category: 'notification',
    fileName: 'pnc-echo-commandement.wav',
    durationLabel: '0,8 s',
    version: '2.0',
  },
  {
    id: 'sos-siren',
    name: 'Sirène PNC Urgence',
    description: 'Sirène d’urgence forte quand vous lancez un SOS',
    category: 'sos',
    fileName: 'pnc-sos-sirene.wav',
    durationLabel: '1,6 s',
    version: '2.0',
  },
  {
    id: 'sos-horn',
    name: 'Alarme Continue',
    description: 'Double alarme puissante haute visibilité',
    category: 'sos',
    fileName: 'pnc-sos-alarme.wav',
    durationLabel: '1,8 s',
    version: '2.0',
  },
  {
    id: 'sos-pulse',
    name: 'Alerte Rapide SOS',
    description: 'Pulsations rapides d’appel à l’aide',
    category: 'sos',
    fileName: 'pnc-sos-rapide.wav',
    durationLabel: '1,4 s',
    version: '2.0',
  },
];

export const LATEST_SOUND_PACK_VERSION = '2.0';

const STORAGE_KEY = 'pnc_notification_sound_prefs_v1';

const DEFAULT_PREFS: NotificationSoundPrefs = {
  pushEnabled: true,
  notifSoundEnabled: true,
  sosSoundEnabled: true,
  notifSoundId: 'notif-classic',
  sosSoundId: 'sos-siren',
  downloadedIds: ['notif-classic', 'sos-siren'],
  soundPackVersion: '1.0',
};

let sharedAudioCtx: AudioContext | null = null;
const toastListeners = new Set<(toast: InAppPushToast) => void>();
const prefsListeners = new Set<(prefs: NotificationSoundPrefs) => void>();

export function subscribeInAppPushToasts(cb: (toast: InAppPushToast) => void): () => void {
  toastListeners.add(cb);
  return () => {
    toastListeners.delete(cb);
  };
}

export function subscribeNotificationPrefs(
  cb: (prefs: NotificationSoundPrefs) => void
): () => void {
  prefsListeners.add(cb);
  return () => {
    prefsListeners.delete(cb);
  };
}

export function getNotificationSoundPrefs(): NotificationSoundPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationSoundPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      downloadedIds: Array.isArray(parsed.downloadedIds)
        ? parsed.downloadedIds
        : DEFAULT_PREFS.downloadedIds,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationSoundPrefs(
  patch: Partial<NotificationSoundPrefs>
): NotificationSoundPrefs {
  const next: NotificationSoundPrefs = {
    ...getNotificationSoundPrefs(),
    ...patch,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  prefsListeners.forEach((cb) => cb(next));
  return next;
}

export function unlockAudio(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

interface ToneSegment {
  startSec: number;
  durationSec: number;
  freqStart: number;
  freqEnd?: number;
  wave?: 'sine' | 'triangle' | 'square';
  gain?: number;
}

function getSegmentsForPreset(presetId: string): { totalSec: number; segments: ToneSegment[] } {
  switch (presetId) {
    case 'notif-chime':
      return {
        totalSec: 0.9,
        segments: [
          { startSec: 0.02, durationSec: 0.35, freqStart: 587.33, wave: 'sine', gain: 0.35 },
          { startSec: 0.28, durationSec: 0.55, freqStart: 880, wave: 'sine', gain: 0.35 },
        ],
      };
    case 'notif-urgent':
      return {
        totalSec: 1.0,
        segments: [
          { startSec: 0.02, durationSec: 0.2, freqStart: 920, wave: 'triangle', gain: 0.42 },
          { startSec: 0.28, durationSec: 0.2, freqStart: 1080, wave: 'triangle', gain: 0.42 },
          { startSec: 0.54, durationSec: 0.35, freqStart: 1240, wave: 'triangle', gain: 0.45 },
        ],
      };
    case 'notif-radar':
      return {
        totalSec: 0.85,
        segments: [
          { startSec: 0.02, durationSec: 0.25, freqStart: 740, freqEnd: 980, wave: 'sine', gain: 0.4 },
          { startSec: 0.36, durationSec: 0.38, freqStart: 980, freqEnd: 1180, wave: 'sine', gain: 0.38 },
        ],
      };
    case 'sos-horn':
      return {
        totalSec: 1.8,
        segments: [
          { startSec: 0.02, durationSec: 0.55, freqStart: 640, freqEnd: 920, wave: 'triangle', gain: 0.5 },
          { startSec: 0.65, durationSec: 0.45, freqStart: 920, freqEnd: 640, wave: 'triangle', gain: 0.5 },
          { startSec: 1.18, durationSec: 0.55, freqStart: 640, freqEnd: 980, wave: 'triangle', gain: 0.55 },
        ],
      };
    case 'sos-pulse':
      return {
        totalSec: 1.45,
        segments: [
          { startSec: 0.02, durationSec: 0.18, freqStart: 960, wave: 'square', gain: 0.28 },
          { startSec: 0.26, durationSec: 0.18, freqStart: 960, wave: 'square', gain: 0.28 },
          { startSec: 0.5, durationSec: 0.18, freqStart: 1140, wave: 'square', gain: 0.3 },
          { startSec: 0.76, durationSec: 0.18, freqStart: 960, wave: 'square', gain: 0.28 },
          { startSec: 1.0, durationSec: 0.35, freqStart: 1180, wave: 'square', gain: 0.32 },
        ],
      };
    case 'sos-siren':
      return {
        totalSec: 1.6,
        segments: [
          { startSec: 0.02, durationSec: 0.26, freqStart: 880, wave: 'triangle', gain: 0.48 },
          { startSec: 0.3, durationSec: 0.26, freqStart: 660, wave: 'triangle', gain: 0.46 },
          { startSec: 0.58, durationSec: 0.26, freqStart: 880, wave: 'triangle', gain: 0.48 },
          { startSec: 0.86, durationSec: 0.26, freqStart: 660, wave: 'triangle', gain: 0.46 },
          { startSec: 1.14, durationSec: 0.4, freqStart: 980, wave: 'triangle', gain: 0.52 },
        ],
      };
    case 'notif-classic':
    default:
      return {
        totalSec: 0.72,
        segments: [
          { startSec: 0.02, durationSec: 0.22, freqStart: 784, wave: 'sine', gain: 0.38 },
          { startSec: 0.28, durationSec: 0.36, freqStart: 1046.5, wave: 'sine', gain: 0.4 },
        ],
      };
  }
}

export function buildPresetWavBlob(presetId: string): Blob {
  const sampleRate = 22050;
  const { totalSec, segments } = getSegmentsForPreset(presetId);
  const numSamples = Math.max(1, Math.floor(sampleRate * totalSec));
  const pcm = new Int16Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    for (const seg of segments) {
      const end = seg.startSec + seg.durationSec;
      if (t >= seg.startSec && t <= end) {
        const localT = t - seg.startSec;
        const progress = localT / seg.durationSec;
        const freq =
          seg.freqEnd !== undefined
            ? seg.freqStart + (seg.freqEnd - seg.freqStart) * progress
            : seg.freqStart;
        const envAttack = Math.min(1, localT / 0.02);
        const envRelease = Math.min(1, (end - t) / 0.04);
        const env = envAttack * envRelease;
        const phase = 2 * Math.PI * freq * localT;
        let rawWave = Math.sin(phase);
        if (seg.wave === 'triangle') {
          rawWave = (2 / Math.PI) * Math.asin(Math.sin(phase));
        } else if (seg.wave === 'square') {
          rawWave = Math.sin(phase) >= 0 ? 0.85 : -0.85;
        }
        sample += rawWave * (seg.gain ?? 0.38) * env;
      }
    }

    const clamped = Math.max(-0.98, Math.min(0.98, sample));
    pcm[i] = Math.round(clamped * 32767);
  }

  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, pcm.length * 2, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(offset, pcm[i], true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function triggerPresetWavDownload(preset: SoundPreset): void {
  const blob = buildPresetWavBlob(preset.id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = preset.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);

  const prefs = getNotificationSoundPrefs();
  if (!prefs.downloadedIds.includes(preset.id)) {
    saveNotificationSoundPrefs({
      downloadedIds: [...prefs.downloadedIds, preset.id],
    });
  }
}

function playPresetViaAudioContext(presetId: string): void {
  const ctx = unlockAudio();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const { segments } = getSegmentsForPreset(presetId);
    segments.forEach((seg) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = seg.wave || 'sine';
      osc.frequency.setValueAtTime(seg.freqStart, now + seg.startSec);
      if (seg.freqEnd !== undefined) {
        osc.frequency.linearRampToValueAtTime(seg.freqEnd, now + seg.startSec + seg.durationSec);
      }

      const maxGain = seg.gain ?? 0.35;
      gain.gain.setValueAtTime(0.001, now + seg.startSec);
      gain.gain.exponentialRampToValueAtTime(maxGain, now + seg.startSec + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seg.startSec + seg.durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + seg.startSec);
      osc.stop(now + seg.startSec + seg.durationSec + 0.02);
    });
  } catch {
    // Ignore autoplay errors
  }
}

function playDataUrl(dataUrl: string, fallbackPresetId: string): void {
  try {
    const audio = new Audio(dataUrl);
    audio.volume = 1;
    void audio.play().catch(() => {
      playPresetViaAudioContext(fallbackPresetId);
    });
  } catch {
    playPresetViaAudioContext(fallbackPresetId);
  }
}

export function playPresetSound(presetId: string): void {
  const prefs = getNotificationSoundPrefs();
  if (presetId === 'custom-notif' && prefs.customNotifAudioDataUrl) {
    playDataUrl(prefs.customNotifAudioDataUrl, 'notif-classic');
    return;
  }
  if (presetId === 'custom-sos' && prefs.customSosAudioDataUrl) {
    playDataUrl(prefs.customSosAudioDataUrl, 'sos-siren');
    return;
  }

  try {
    const blob = buildPresetWavBlob(presetId);
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.volume = 1;
    audio.onended = () => URL.revokeObjectURL(url);
    audio.onerror = () => URL.revokeObjectURL(url);
    void audio.play().catch(() => {
      URL.revokeObjectURL(url);
      playPresetViaAudioContext(presetId);
    });
  } catch {
    playPresetViaAudioContext(presetId);
  }
}

export function playNotificationSound(): void {
  const prefs = getNotificationSoundPrefs();
  if (!prefs.notifSoundEnabled) return;
  playPresetSound(prefs.notifSoundId || 'notif-classic');
}

export function playSosSound(forcePlay = false): void {
  const prefs = getNotificationSoundPrefs();
  if (!forcePlay && !prefs.sosSoundEnabled) return;
  playPresetSound(prefs.sosSoundId || 'sos-siren');
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function dispatchPersonalizedPushNotification(params: {
  title: string;
  body: string;
  targetScreen?: string;
  playSound?: boolean;
  isSos?: boolean;
}): void {
  const prefs = getNotificationSoundPrefs();

  if (params.playSound !== false) {
    if (params.isSos) {
      playSosSound();
    } else {
      playNotificationSound();
    }
  }

  const toast: InAppPushToast = {
    id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.title,
    body: params.body,
    targetScreen: params.targetScreen,
  };
  toastListeners.forEach((cb) => cb(toast));

  if (
    prefs.pushEnabled &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(params.title, {
        body: params.body,
        icon: ASSETS.pncCrest,
      });
    } catch {
      // Ignore browser notification restrictions inside nested frames
    }
  }
}
