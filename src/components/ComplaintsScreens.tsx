import React, { useEffect, useRef, useState } from 'react';
import { pncApi } from '../services/api';
import { Complaint } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface VoiceNote {
  name: string;
  duration: string;
  dataUrl: string;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Lecture audio impossible.'));
    };
    reader.onerror = () => reject(new Error('Lecture audio impossible.'));
    reader.readAsDataURL(blob);
  });
}

function parseComplaintAttachments(raw: string[]): {
  vocals: { duration: string; dataUrl?: string }[];
  files: string[];
} {
  const vocals: { duration: string; dataUrl?: string }[] = [];
  const files: string[] = [];
  for (const item of raw) {
    if (item.startsWith('vocal::')) {
      const rest = item.slice('vocal::'.length);
      const sepIdx = rest.indexOf('::');
      if (sepIdx >= 0) {
        vocals.push({
          duration: rest.slice(0, sepIdx) || 'Vocal',
          dataUrl: rest.slice(sepIdx + 2) || undefined,
        });
      } else {
        vocals.push({ duration: rest || 'Vocal' });
      }
    } else {
      files.push(item);
    }
  }
  return { vocals, files };
}

interface FileComplaintScreenProps {
  onBack: () => void;
  onSubmitComplaint: (
    complaint: Omit<Complaint, 'id' | 'reference' | 'date' | 'status' | 'assignedStation'>
  ) => void;
}

export const FileComplaintScreen: React.FC<FileComplaintScreenProps> = ({
  onBack,
  onSubmitComplaint,
}) => {
  const [type, setType] = useState('');
  const [location, setLocation] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState('');

  const [description, setDescription] = useState('');
  const [voiceNote, setVoiceNote] = useState<VoiceNote | null>(null);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioError, setAudioError] = useState('');

  const [attachments, setAttachments] = useState<string[]>([]);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    if (!recordingAudio) return;
    const timer = window.setInterval(() => {
      setRecordSeconds(Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(timer);
  }, [recordingAudio]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleLocate = () => {
    if (!('geolocation' in navigator)) {
      setGeoNotice('Position impossible sur cet appareil. Écrivez le lieu à la main.');
      return;
    }
    setGeoNotice('');
    setError('');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ latitude, longitude });
        try {
          const geo = await pncApi.geocode(latitude, longitude);
          setLocation(geo.address);
        } catch {
          setLocation(`Position GPS (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setGeoNotice('Impossible de trouver votre position. Écrivez le lieu à la main.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const toggleVoiceRecord = async () => {
    setAudioError('');
    setError('');
    if (recordingAudio && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingAudio(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioError('Votre appareil ne permet pas l’enregistrement ici. Vous pouvez importer un audio ou écrire.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recordStartRef.current = Date.now();
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          setVoiceNote({
            name: 'Message vocal',
            duration: formatDuration(durationSec),
            dataUrl,
          });
        } catch {
          setAudioError("Impossible d'enregistrer le message vocal.");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
    } catch {
      setAudioError("Micro non autorisé. Vérifiez l'accès au micro ou écrivez votre plainte.");
    }
  };

  const handleImportAudioFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (file.size > 1_000_000) {
      setAudioError('Fichier audio trop lourd (maximum 1 Mo).');
      return;
    }
    try {
      const dataUrl = await readBlobAsDataUrl(file);
      setAudioError('');
      setError('');
      setVoiceNote({
        name: file.name,
        duration: 'Audio joint',
        dataUrl,
      });
    } catch {
      setAudioError('Impossible de lire ce fichier audio.');
    }
  };

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const names = Array.from(files).map((f) => f.name);
    setAttachments((prev) => [...prev, ...names]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedLocation =
      location.trim() ||
      (coords ? `Position GPS (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})` : '');

    if (!type) {
      setError('Veuillez choisir le type de plainte.');
      return;
    }
    if (!resolvedLocation) {
      setError("Veuillez écrire où l'incident s'est passé ou prendre votre position.");
      return;
    }
    if (!description.trim() && !voiceNote) {
      setError('Veuillez écrire ce qui s’est passé ou enregistrer un message vocal.');
      return;
    }
    if (recordingAudio) {
      setError("Arrêtez d'abord l'enregistrement vocal avant d'envoyer.");
      return;
    }

    setError('');
    const finalAttachments = [...attachments];
    if (voiceNote) {
      finalAttachments.unshift(`vocal::${voiceNote.duration}::${voiceNote.dataUrl}`);
    }

    onSubmitComplaint({
      type,
      location: resolvedLocation,
      description: description.trim() || 'Message vocal enregistré par le citoyen',
      attachments: finalAttachments,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col flex-1 justify-between min-h-screen lg:min-h-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-low lg:rounded-xl lg:border lg:border-light-outline-variant dark:lg:border-dark-outline-variant lg:my-6 lg:mx-6 px-4 lg:px-8 py-5"
    >
      <div className="flex flex-col gap-5">
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Retour"
            onClick={onBack}
            className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
          </button>
          <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Déposer plainte en ligne
          </h1>
        </header>

        <main className="flex flex-col gap-4">
          {error && (
            <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-xs font-medium flex items-center gap-2">
              <MaterialIcon name="error" className="text-[18px] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Type de plainte
            </span>
            <select
              value={type}
              onChange={(e) => {
                setError('');
                setType(e.target.value);
              }}
              className="w-full min-h-12 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
            >
              <option value="">Sélectionnez le type de plainte</option>
              <option value="Vol de téléphone">Vol de téléphone / biens</option>
              <option value="Escroquerie">Escroquerie</option>
              <option value="Perte de document">Perte de document</option>
              <option value="Violence">Violence / Agression</option>
            </select>
          </label>

          {/* Lieu : écrire ou prendre la position GPS */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Où l&apos;incident s&apos;est-il passé ?
              </span>
              {coords && (
                <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[10px] font-semibold">
                  Position prise
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={location}
                onChange={(e) => {
                  setError('');
                  setLocation(e.target.value);
                }}
                placeholder="Écrire l'adresse, avenue ou commune"
                className="flex-1 min-h-12 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="button"
                onClick={handleLocate}
                disabled={locating}
                className="min-h-12 px-3.5 rounded-md border border-light-primary/40 bg-light-secondary-container/60 text-light-primary dark:text-dark-primary font-label text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 shrink-0 disabled:opacity-60"
              >
                <MaterialIcon name="my_location" className="text-[18px]" />
                <span>{locating ? 'Recherche...' : 'Ma position'}</span>
              </button>
            </div>
            <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Écrivez le lieu ou appuyez sur « Ma position » pour le remplir automatiquement.
            </p>
            {geoNotice && <p className="text-xs text-warning font-medium">{geoNotice}</p>}
          </div>

          {/* Boîte pour écrire ET/OU envoyer un vocal */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Expliquez ce qui s&apos;est passé (écrit ou vocal)
              </span>
              {voiceNote && (
                <span className="px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-[10px] font-semibold">
                  Vocal prêt
                </span>
              )}
            </div>

            <textarea
              rows={4}
              value={description}
              onChange={(e) => {
                setError('');
                setDescription(e.target.value);
              }}
              placeholder="Écrivez les détails ici (ou envoyez un message vocal ci-dessous)..."
              className="w-full p-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary resize-none"
            />

            <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <MaterialIcon
                    name="mic"
                    className={`text-[20px] ${
                      recordingAudio ? 'text-sos-red animate-pulse' : 'text-light-primary'
                    }`}
                  />
                  <div>
                    <p className="font-headline text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                      Envoyer un message vocal
                    </p>
                    <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {recordingAudio
                        ? `Enregistrement en cours · ${formatDuration(recordSeconds)}`
                        : 'Parlez au lieu d’écrire ou pour compléter votre plainte'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void toggleVoiceRecord();
                    }}
                    className={`min-h-10 px-3.5 py-2 rounded-md font-label text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      recordingAudio
                        ? 'bg-sos-red text-white'
                        : 'bg-light-primary-container text-light-on-primary-container hover:bg-light-primary'
                    }`}
                  >
                    <MaterialIcon name={recordingAudio ? 'stop' : 'mic'} className="text-[18px]" />
                    <span>{recordingAudio ? 'Arrêter' : voiceNote ? 'Réenregistrer' : 'Enregistrer'}</span>
                  </button>

                  {!recordingAudio && (
                    <>
                      <input
                        ref={audioFileInputRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleImportAudioFile(e.target.files);
                        }}
                      />
                      <button
                        type="button"
                        aria-label="Choisir un fichier audio"
                        onClick={() => audioFileInputRef.current?.click()}
                        className="min-h-10 px-2.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1"
                      >
                        <MaterialIcon name="audio_file" className="text-[16px]" />
                        <span className="hidden sm:inline">Importer</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {audioError && <p className="text-xs font-medium text-sos-red">{audioError}</p>}

              {voiceNote && !recordingAudio && (
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MaterialIcon name="graphic_eq" className="text-[18px] text-light-primary shrink-0" />
                      <span className="text-xs font-semibold truncate">{voiceNote.name}</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant tabular-nums shrink-0">
                        {voiceNote.duration}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Supprimer le message vocal"
                      onClick={() => setVoiceNote(null)}
                      className="text-xs font-semibold text-sos-red hover:underline shrink-0"
                    >
                      Supprimer
                    </button>
                  </div>
                  <audio controls src={voiceNote.dataUrl} className="w-full h-9" />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Pièces jointes (facultatif)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[76px] px-4 py-3.5 rounded-md border border-dashed border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container transition-colors flex flex-col items-center justify-center gap-1.5 text-center"
            >
              <MaterialIcon name="upload_file" className="text-[24px] text-light-primary-container dark:text-dark-primary" />
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ajoutez des documents ou photos
              </span>
            </button>

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {attachments.map((file, idx) => (
                  <span
                    key={`${file}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-light-surface-container text-xs font-medium"
                  >
                    <MaterialIcon name="description" className="text-[14px] text-light-primary" />
                    <span className="truncate max-w-[160px]">{file}</span>
                    <button
                      type="button"
                      aria-label={`Retirer ${file}`}
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-light-on-surface-variant hover:text-sos-red"
                    >
                      <MaterialIcon name="close" className="text-[14px]" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      <footer className="pt-6 pb-2">
        <button
          type="submit"
          className="w-full lg:max-w-xs min-h-[48px] px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-[15px] hover:bg-light-primary transition-colors flex items-center justify-center"
        >
          Soumettre la plainte
        </button>
      </footer>
    </form>
  );
};

interface ComplaintsHistoryScreenProps {
  complaints: Complaint[];
  onBack: () => void;
  onNewComplaint: () => void;
}

export const ComplaintsHistoryScreen: React.FC<ComplaintsHistoryScreenProps> = ({
  complaints,
  onBack,
  onNewComplaint,
}) => {
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  const getBadgeStyle = (status: Complaint['status']) => {
    if (status === 'Reçue' || status === 'Clôturée') {
      return 'bg-success-container text-on-success-container';
    }
    return 'bg-info-container text-on-info-container';
  };

  const selectedParsed = selectedComplaint
    ? parseComplaintAttachments(selectedComplaint.attachments || [])
    : null;

  return (
    <div className="flex flex-col flex-1">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Retour"
            onClick={onBack}
            className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
          </button>
          <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Mes plaintes
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewComplaint}
          className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-xs font-semibold hover:bg-light-primary transition-colors flex items-center gap-1.5"
        >
          <MaterialIcon name="add" className="text-[16px]" />
          <span>Déposer</span>
        </button>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-3">
        {complaints.length === 0 ? (
          <div className="p-8 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-2">
            <MaterialIcon name="folder_open" className="text-[32px] text-light-on-surface-variant" />
            <p className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
              Aucune plainte déposée pour le moment
            </p>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Utilisez le bouton « Déposer » pour enregistrer une plainte officielle.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {complaints.map((c) => {
              const parsed = parseComplaintAttachments(c.attachments || []);
              return (
                <article
                  key={c.id}
                  onClick={() => setSelectedComplaint(c)}
                  className="cursor-pointer bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex flex-col gap-2 hover:border-light-primary transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {c.reference}
                      </h2>
                      {parsed.vocals.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container text-light-primary text-[10px] font-semibold">
                          <MaterialIcon name="mic" className="text-[12px]" />
                          <span>Vocal</span>
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 ${getBadgeStyle(
                        c.status
                      )}`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {c.type}
                    </span>
                    <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {c.date}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {selectedComplaint && selectedParsed && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedComplaint(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 shadow-xl max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-light-primary-container dark:text-dark-primary tabular-nums">
                  {selectedComplaint.reference}
                </p>
                <h2 className="font-headline text-lg font-bold mt-0.5">{selectedComplaint.type}</h2>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setSelectedComplaint(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <MaterialIcon name="close" />
              </button>
            </div>

            <div className="text-sm text-light-on-surface dark:text-dark-on-surface leading-relaxed">
              {selectedComplaint.description}
            </div>

            {selectedParsed.vocals.length > 0 && (
              <div className="flex flex-col gap-2">
                {selectedParsed.vocals.map((v, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="flex items-center gap-1.5">
                        <MaterialIcon name="graphic_eq" className="text-[16px] text-light-primary" />
                        Message vocal
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant">
                        {v.duration}
                      </span>
                    </div>
                    {v.dataUrl && <audio controls src={v.dataUrl} className="w-full h-9" />}
                  </div>
                ))}
              </div>
            )}

            {selectedParsed.files.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedParsed.files.map((f, idx) => (
                  <span
                    key={`${f}-${idx}`}
                    className="px-2.5 py-1 rounded-md bg-light-surface-container text-xs"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}

            <div className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-1.5 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>Lieu : {selectedComplaint.location}</span>
              <span>Unité assignée : {selectedComplaint.assignedStation}</span>
              <span>Date de dépôt : {selectedComplaint.date}</span>
              <span>Statut : {selectedComplaint.status}</span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedComplaint(null)}
              className="w-full min-h-[44px] rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-sm"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
