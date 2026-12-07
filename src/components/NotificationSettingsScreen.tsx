import React, { useEffect, useRef, useState } from 'react';
import {
  LATEST_SOUND_PACK_VERSION,
  NotificationSoundPrefs,
  SOUND_PRESETS,
  SoundPreset,
  dispatchPersonalizedPushNotification,
  getNotificationSoundPrefs,
  playPresetSound,
  playSosSound,
  requestBrowserPushPermission,
  saveNotificationSoundPrefs,
  subscribeNotificationPrefs,
  triggerPresetWavDownload,
  unlockAudio,
} from '../services/notificationAudio';
import { MaterialIcon } from './MaterialIcon';

interface NotificationSettingsScreenProps {
  onBack: () => void;
}

const MAX_AUDIO_FILE_BYTES = 1_500_000;

function readAudioFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire ce fichier audio.'));
      }
    };
    reader.onerror = () => reject(new Error('Impossible de lire ce fichier audio.'));
    reader.readAsDataURL(file);
  });
}

export const NotificationSettingsScreen: React.FC<NotificationSettingsScreenProps> = ({
  onBack,
}) => {
  const [prefs, setPrefs] = useState<NotificationSoundPrefs>(() => getNotificationSoundPrefs());
  const [updatingSounds, setUpdatingSounds] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const customNotifInputRef = useRef<HTMLInputElement>(null);
  const customSosInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeNotificationPrefs((next) => setPrefs(next));
  }, []);

  const showNotice = (msg: string) => {
    setErrorMsg('');
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? '' : curr));
    }, 3200);
  };

  const handleTogglePush = async () => {
    unlockAudio();
    const nextEnabled = !prefs.pushEnabled;
    if (nextEnabled) {
      const perm = await requestBrowserPushPermission();
      setPushPerm(perm);
      saveNotificationSoundPrefs({ pushEnabled: true });
      if (perm === 'granted') {
        dispatchPersonalizedPushNotification({
          title: 'Alertes activées',
          body: 'Vous recevrez vos alertes avec votre son choisi.',
        });
      } else if (perm === 'denied') {
        showNotice(
          'Les alertes dans l’application sont actives. Autorisez aussi les notifications dans votre navigateur.'
        );
      } else {
        showNotice('Notifications activées avec votre son choisi.');
      }
    } else {
      saveNotificationSoundPrefs({ pushEnabled: false });
      showNotice('Notifications sur l’appareil mises en pause.');
    }
  };

  const handleUpdateAllSounds = () => {
    unlockAudio();
    setUpdatingSounds(true);
    setErrorMsg('');
    window.setTimeout(() => {
      const allIds = SOUND_PRESETS.map((p) => p.id);
      saveNotificationSoundPrefs({
        downloadedIds: allIds,
        soundPackVersion: LATEST_SOUND_PACK_VERSION,
        lastUpdatedAt: new Date().toLocaleDateString('fr-FR'),
      });
      setUpdatingSounds(false);
      playPresetSound(prefs.notifSoundId || 'notif-classic');
      showNotice('Tous les nouveaux sons ont été téléchargés et mis à jour.');
    }, 550);
  };

  const handleSelectPreset = (preset: SoundPreset) => {
    unlockAudio();
    const nextDownloaded = prefs.downloadedIds.includes(preset.id)
      ? prefs.downloadedIds
      : [...prefs.downloadedIds, preset.id];

    if (preset.category === 'sos') {
      saveNotificationSoundPrefs({
        sosSoundEnabled: true,
        sosSoundId: preset.id,
        downloadedIds: nextDownloaded,
      });
    } else {
      saveNotificationSoundPrefs({
        notifSoundEnabled: true,
        notifSoundId: preset.id,
        downloadedIds: nextDownloaded,
      });
    }
    playPresetSound(preset.id);
    showNotice(`Son « ${preset.name} » activé.`);
  };

  const handleDownloadPreset = (preset: SoundPreset) => {
    unlockAudio();
    triggerPresetWavDownload(preset);
    playPresetSound(preset.id);
    showNotice(`Son « ${preset.name} » téléchargé.`);
  };

  const handleUploadCustomSound = async (
    kind: 'notification' | 'sos',
    files: FileList | null
  ) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (file.size > MAX_AUDIO_FILE_BYTES) {
      setErrorMsg('Choisissez un fichier audio plus court (moins de 1,5 Mo).');
      return;
    }
    try {
      const dataUrl = await readAudioFileAsDataUrl(file);
      if (kind === 'sos') {
        saveNotificationSoundPrefs({
          sosSoundEnabled: true,
          sosSoundId: 'custom-sos',
          customSosAudioDataUrl: dataUrl,
          customSosFileName: file.name,
        });
        playSosSound(true);
        showNotice(`Son SOS personnalisé enregistré : ${file.name}`);
      } else {
        saveNotificationSoundPrefs({
          notifSoundEnabled: true,
          notifSoundId: 'custom-notif',
          customNotifAudioDataUrl: dataUrl,
          customNotifFileName: file.name,
        });
        playPresetSound('custom-notif');
        showNotice(`Son de notification enregistré : ${file.name}`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible d’utiliser ce fichier audio.'
      );
    }
  };

  const handleTestPush = async () => {
    unlockAudio();
    const perm = await requestBrowserPushPermission();
    setPushPerm(perm);
    dispatchPersonalizedPushNotification({
      title: 'Test de notification PNC Alerte',
      body: 'Voici le son choisi pour vos alertes et messages.',
      playSound: true,
    });
    showNotice('Notification de test envoyée avec votre son.');
  };

  const handleTestSosSound = () => {
    unlockAudio();
    playSosSound(true);
    showNotice('Écoute du son utilisé quand vous lancez un SOS.');
  };

  const notifPresets = SOUND_PRESETS.filter((p) => p.category === 'notification');
  const sosPresets = SOUND_PRESETS.filter((p) => p.category === 'sos');
  const isPackUpdated = prefs.soundPackVersion === LATEST_SOUND_PACK_VERSION;

  return (
    <div className="flex flex-col flex-1 bg-light-surface-container-low dark:bg-dark-background">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Retour"
            onClick={onBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
          </button>
          <div>
            <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              Sons et notifications
            </h1>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sons personnalisés pour vos alertes et votre SOS
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full font-label text-[11px] font-semibold shrink-0 ${
            isPackUpdated
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-warning'
          }`}
        >
          {isPackUpdated ? 'À jour' : 'Mise à jour dispo'}
        </span>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-4 max-w-2xl w-full mx-auto pb-8">
        {errorMsg && (
          <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-xs font-semibold flex items-center gap-2">
            <MaterialIcon name="error" className="text-[18px] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {feedback && (
          <div className="p-3 rounded-md bg-success-container text-on-success-container text-xs font-semibold flex items-center gap-2">
            <MaterialIcon name="check_circle" className="text-[18px] shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Téléchargement & Mise à jour des sons */}
        <section className="bg-brand-navy text-on-brand-navy rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <MaterialIcon name="music_note" className="text-[20px]" />
              </span>
              <div>
                <h2 className="font-headline text-sm font-bold">
                  Télécharger et mettre à jour les sons
                </h2>
                <p className="text-xs text-light-inverse-primary leading-relaxed mt-0.5">
                  Téléchargez les nouveaux sons d&apos;alerte et mettez à jour vos sonneries de notification et SOS.
                </p>
                {prefs.lastUpdatedAt && (
                  <p className="text-[11px] text-light-inverse-primary mt-1">
                    Dernière mise à jour : {prefs.lastUpdatedAt}
                  </p>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleUpdateAllSounds}
            disabled={updatingSounds}
            className="min-h-11 px-4 py-2.5 rounded-md bg-white text-brand-navy font-headline text-xs font-bold hover:bg-light-surface-container-low transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
          >
            <MaterialIcon
              name={updatingSounds ? 'sync' : 'download'}
              className={`text-[18px] ${updatingSounds ? 'animate-spin' : ''}`}
            />
            <span>
              {updatingSounds
                ? 'Téléchargement et mise à jour...'
                : isPackUpdated
                ? 'Retélécharger et vérifier les sons'
                : 'Télécharger et mettre à jour les sons'}
            </span>
          </button>
        </section>

        {/* Notifications Push */}
        <section className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
            ALERTES SUR VOTRE TÉLÉPHONE
          </span>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MaterialIcon
                  name="notifications_active"
                  className="text-[20px] text-light-primary-container dark:text-dark-primary shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                    Notifications sur l&apos;écran (Push)
                  </p>
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {pushPerm === 'granted'
                      ? 'Autorisées sur cet appareil'
                      : pushPerm === 'denied'
                      ? 'Alertes visibles dans l’application'
                      : 'Afficher les alertes même quand vous naviguez'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.pushEnabled}
                onClick={() => {
                  void handleTogglePush();
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.pushEnabled ? 'bg-light-primary-container' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    prefs.pushEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MaterialIcon
                  name="volume_up"
                  className="text-[20px] text-light-primary-container dark:text-dark-primary shrink-0"
                />
                <span className="font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                  Jouer un son pour chaque notification
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.notifSoundEnabled}
                onClick={() => {
                  unlockAudio();
                  saveNotificationSoundPrefs({ notifSoundEnabled: !prefs.notifSoundEnabled });
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.notifSoundEnabled ? 'bg-light-primary-container' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    prefs.notifSoundEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Vérifier que votre sonnerie et les alertes fonctionnent
              </span>
              <button
                type="button"
                onClick={() => {
                  void handleTestPush();
                }}
                className="min-h-9 px-3 py-1.5 rounded-md bg-light-secondary-container text-light-on-secondary-container font-label text-xs font-semibold flex items-center gap-1.5 shrink-0 hover:opacity-90"
              >
                <MaterialIcon name="play_arrow" className="text-[16px]" />
                <span>Tester</span>
              </button>
            </div>
          </div>
        </section>

        {/* Son des notifications & alertes Push */}
        <section className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
            SON DES NOTIFICATIONS ET ALERTES
          </span>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {notifPresets.map((preset) => {
              const selected = prefs.notifSoundId === preset.id;
              const isDownloaded = prefs.downloadedIds.includes(preset.id);
              return (
                <div
                  key={preset.id}
                  className={`px-4 py-3 flex items-center justify-between gap-2.5 ${
                    selected ? 'bg-light-secondary-container/30 dark:bg-dark-secondary-container/25' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <MaterialIcon
                      name={selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                      className={`text-[20px] shrink-0 ${
                        selected ? 'text-light-primary' : 'text-light-on-surface-variant'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {preset.name}
                        </p>
                        {isDownloaded && (
                          <span className="px-1.5 py-0.5 rounded bg-success-container text-on-success-container font-label text-[10px] font-semibold shrink-0">
                            Téléchargé
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {preset.description} · {preset.durationLabel}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Écouter ${preset.name}`}
                      onClick={() => {
                        unlockAudio();
                        playPresetSound(preset.id);
                      }}
                      className="w-9 h-9 rounded-full hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center justify-center text-light-primary"
                    >
                      <MaterialIcon name="play_circle" className="text-[22px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Télécharger ${preset.name}`}
                      onClick={() => handleDownloadPreset(preset)}
                      className="w-9 h-9 rounded-full hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant hover:text-light-primary"
                    >
                      <MaterialIcon name="download" className="text-[20px]" />
                    </button>
                  </div>
                </div>
              );
            })}

            {prefs.customNotifAudioDataUrl && (
              <div
                className={`px-4 py-3 flex items-center justify-between gap-2.5 ${
                  prefs.notifSoundId === 'custom-notif'
                    ? 'bg-light-secondary-container/30 dark:bg-dark-secondary-container/25'
                    : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    saveNotificationSoundPrefs({
                      notifSoundEnabled: true,
                      notifSoundId: 'custom-notif',
                    });
                    playPresetSound('custom-notif');
                  }}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <MaterialIcon
                    name={
                      prefs.notifSoundId === 'custom-notif'
                        ? 'radio_button_checked'
                        : 'radio_button_unchecked'
                    }
                    className={`text-[20px] shrink-0 ${
                      prefs.notifSoundId === 'custom-notif'
                        ? 'text-light-primary'
                        : 'text-light-on-surface-variant'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-headline text-sm font-semibold truncate">
                      Mon son personnalisé
                    </p>
                    <p className="text-xs text-light-on-surface-variant truncate">
                      {prefs.customNotifFileName || 'Audio choisi sur le téléphone'}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Écouter mon son personnalisé"
                  onClick={() => {
                    unlockAudio();
                    playPresetSound('custom-notif');
                  }}
                  className="w-9 h-9 rounded-full hover:bg-light-surface-container-low flex items-center justify-center text-light-primary shrink-0"
                >
                  <MaterialIcon name="play_circle" className="text-[22px]" />
                </button>
              </div>
            )}

            <div className="p-3.5">
              <input
                ref={customNotifInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleUploadCustomSound('notification', e.target.files);
                }}
              />
              <button
                type="button"
                onClick={() => customNotifInputRef.current?.click()}
                className="w-full min-h-10 px-3 py-2 rounded-md border border-dashed border-light-primary bg-light-surface-container-low dark:bg-dark-surface-container text-light-primary dark:text-dark-primary font-label text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
              >
                <MaterialIcon name="audio_file" className="text-[18px]" />
                <span>Choisir un son personnalisé sur mon téléphone</span>
              </button>
            </div>
          </div>
        </section>

        {/* Son quand on lance un SOS */}
        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              SON QUAND VOUS LANCEZ UN SOS
            </span>
            <button
              type="button"
              onClick={handleTestSosSound}
              className="text-xs font-semibold text-sos-red hover:underline"
            >
              Écouter le son SOS
            </button>
          </div>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MaterialIcon name="campaign" className="text-[20px] text-sos-red shrink-0" />
                <div className="min-w-0">
                  <p className="font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                    Jouer un son au lancement du SOS
                  </p>
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Signale immédiatement l&apos;envoi de votre urgence
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.sosSoundEnabled}
                onClick={() => {
                  unlockAudio();
                  saveNotificationSoundPrefs({ sosSoundEnabled: !prefs.sosSoundEnabled });
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.sosSoundEnabled ? 'bg-sos-red' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    prefs.sosSoundEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {sosPresets.map((preset) => {
              const selected = prefs.sosSoundId === preset.id;
              const isDownloaded = prefs.downloadedIds.includes(preset.id);
              return (
                <div
                  key={preset.id}
                  className={`px-4 py-3 flex items-center justify-between gap-2.5 ${
                    selected ? 'bg-sos-container/25' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <MaterialIcon
                      name={selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                      className={`text-[20px] shrink-0 ${
                        selected ? 'text-sos-red' : 'text-light-on-surface-variant'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {preset.name}
                        </p>
                        {isDownloaded && (
                          <span className="px-1.5 py-0.5 rounded bg-success-container text-on-success-container font-label text-[10px] font-semibold shrink-0">
                            Téléchargé
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {preset.description} · {preset.durationLabel}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Écouter ${preset.name}`}
                      onClick={() => {
                        unlockAudio();
                        playPresetSound(preset.id);
                      }}
                      className="w-9 h-9 rounded-full hover:bg-light-surface-container-low flex items-center justify-center text-sos-red"
                    >
                      <MaterialIcon name="play_circle" className="text-[22px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Télécharger ${preset.name}`}
                      onClick={() => handleDownloadPreset(preset)}
                      className="w-9 h-9 rounded-full hover:bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant hover:text-sos-red"
                    >
                      <MaterialIcon name="download" className="text-[20px]" />
                    </button>
                  </div>
                </div>
              );
            })}

            {prefs.customSosAudioDataUrl && (
              <div
                className={`px-4 py-3 flex items-center justify-between gap-2.5 ${
                  prefs.sosSoundId === 'custom-sos' ? 'bg-sos-container/25' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    saveNotificationSoundPrefs({
                      sosSoundEnabled: true,
                      sosSoundId: 'custom-sos',
                    });
                    playSosSound(true);
                  }}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <MaterialIcon
                    name={
                      prefs.sosSoundId === 'custom-sos'
                        ? 'radio_button_checked'
                        : 'radio_button_unchecked'
                    }
                    className={`text-[20px] shrink-0 ${
                      prefs.sosSoundId === 'custom-sos'
                        ? 'text-sos-red'
                        : 'text-light-on-surface-variant'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-headline text-sm font-semibold truncate">
                      Mon son SOS personnalisé
                    </p>
                    <p className="text-xs text-light-on-surface-variant truncate">
                      {prefs.customSosFileName || 'Audio choisi sur le téléphone'}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Écouter mon son SOS"
                  onClick={() => {
                    unlockAudio();
                    playSosSound(true);
                  }}
                  className="w-9 h-9 rounded-full hover:bg-light-surface-container-low flex items-center justify-center text-sos-red shrink-0"
                >
                  <MaterialIcon name="play_circle" className="text-[22px]" />
                </button>
              </div>
            )}

            <div className="p-3.5">
              <input
                ref={customSosInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleUploadCustomSound('sos', e.target.files);
                }}
              />
              <button
                type="button"
                onClick={() => customSosInputRef.current?.click()}
                className="w-full min-h-10 px-3 py-2 rounded-md border border-dashed border-sos-red/60 bg-sos-container/20 text-sos-red font-label text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
              >
                <MaterialIcon name="audio_file" className="text-[18px]" />
                <span>Choisir un son SOS sur mon téléphone</span>
              </button>
            </div>
          </div>
        </section>

        <aside className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 flex items-start gap-2.5">
          <MaterialIcon name="volume_off" className="text-[18px] text-light-on-surface-variant shrink-0 mt-0.5" />
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            L&apos;alerte silencieuse (« Je suis en danger ») reste toujours sans aucun son pour votre sécurité.
          </p>
        </aside>
      </main>
    </div>
  );
};
