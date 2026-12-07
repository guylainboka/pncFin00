import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, KINSHASA_COMMUNES } from '../data/mockData';
import { AppLanguage, ScreenId, UserProfile } from '../types';
import { MaterialIcon } from './MaterialIcon';

function getInitials(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'CI';
  return (
    clean
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CI'
  );
}

async function compressImageToDataUrl(file: File, maxDim = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire la photo.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/* -------------------------------------------------------------------------- */
/* Compléter ou modifier le profil                                            */
/* -------------------------------------------------------------------------- */
interface CompleteProfileScreenProps {
  user: UserProfile;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onDone: () => void;
  onSkipToDashboard: () => void;
}

const DOC_SAMPLES: Record<
  string,
  {
    docNumber: string;
    dateOfBirth: string;
    placeOfBirth: string;
    nationality: string;
    address: string;
    commune: string;
  }
> = {
  "Carte d'électeur": {
    docNumber: 'CE-2023-491028',
    dateOfBirth: '14/05/1994',
    placeOfBirth: 'Kinshasa',
    nationality: 'Congolaise (RDC)',
    address: 'Av. du Commerce 18',
    commune: 'Gombe',
  },
  Passeport: {
    docNumber: 'OP-0948271',
    dateOfBirth: '14/05/1994',
    placeOfBirth: 'Kinshasa',
    nationality: 'Congolaise (RDC)',
    address: 'Av. de la Libération 42',
    commune: 'Kintambo',
  },
};

export const CompleteProfileScreen: React.FC<CompleteProfileScreenProps> = ({
  user,
  onSaveProfile,
  onDone,
  onSkipToDashboard,
}) => {
  const [fillMode, setFillMode] = useState<'doc' | 'manual'>('doc');
  const [docType, setDocType] = useState(
    user.docType === 'Passeport' ? 'Passeport' : "Carte d'électeur"
  );
  const [docNumber, setDocNumber] = useState(user.docNumber || '');
  const [docFeedback, setDocFeedback] = useState('');
  const [docVerified, setDocVerified] = useState(Boolean(user.docNumber));

  const [photoDataUrl, setPhotoDataUrl] = useState(user.photoDataUrl || '');
  const [fullName, setFullName] = useState(
    user.fullName && user.fullName !== 'Citoyen PNC' ? user.fullName : ''
  );
  const [dateOfBirth, setDateOfBirth] = useState(user.dateOfBirth || '');
  const [placeOfBirth, setPlaceOfBirth] = useState(user.placeOfBirth || 'Kinshasa');
  const [nationality, setNationality] = useState(user.nationality || 'Congolaise (RDC)');
  const [profession, setProfession] = useState(user.profession || '');
  const [address, setAddress] = useState(user.address || '');
  const [city, setCity] = useState(user.city || 'Kinshasa');
  const [commune, setCommune] = useState(user.commune || KINSHASA_COMMUNES[8]);
  const [phone, setPhone] = useState(user.phone || '');
  const [emergencyContact, setEmergencyContact] = useState(user.emergencyContact || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user.photoDataUrl && !photoDataUrl) setPhotoDataUrl(user.photoDataUrl);
  }, [user.photoDataUrl, photoDataUrl]);

  const simulateDocRead = () => {
    const sample = DOC_SAMPLES[docType] || DOC_SAMPLES["Carte d'électeur"];
    setDocNumber((prev) => prev || sample.docNumber);
    setDateOfBirth((prev) => prev || sample.dateOfBirth);
    setPlaceOfBirth((prev) => prev || sample.placeOfBirth);
    setNationality((prev) => prev || sample.nationality);
    setAddress((prev) => prev || sample.address);
    if (!user.commune) {
      setCommune(sample.commune);
    }
    setDocVerified(true);
    setDocFeedback('Document lu : vos informations ont été remplies automatiquement.');
  };

  const handlePhotoChange = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    try {
      const dataUrl = await compressImageToDataUrl(files[0]);
      setPhotoDataUrl(dataUrl);
    } catch {
      setError('Impossible de charger la photo choisie.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError('Veuillez écrire votre nom et prénom.');
      return;
    }
    if (address.trim().length < 3) {
      setError('Veuillez écrire votre adresse.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSaveProfile({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim(),
        placeOfBirth: placeOfBirth.trim() || 'Kinshasa',
        docType: fillMode === 'doc' ? docType : user.docType || 'Déclaration manuelle',
        docNumber: fillMode === 'doc' ? docNumber.trim() : user.docNumber || '',
        nationality: nationality.trim() || 'Congolaise (RDC)',
        profession: profession.trim(),
        address: address.trim(),
        city: city.trim() || 'Kinshasa',
        commune: commune.trim() || 'Kinshasa',
        phone: phone.trim(),
        emergencyContact: emergencyContact.trim(),
        photoDataUrl,
        profileCompleted: true,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer votre profil.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 bg-light-surface-container-low dark:bg-dark-background">
      <header className="bg-brand-navy text-on-brand-navy px-4 lg:px-6 pt-6 pb-5 lg:rounded-t-xl flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-on-brand-navy font-label text-[11px] font-semibold">
            Profil
          </span>
          <button
            type="button"
            onClick={onSkipToDashboard}
            className="text-xs font-semibold text-light-inverse-primary hover:text-white underline-offset-2 hover:underline px-1 py-0.5"
          >
            Plus tard
          </button>
        </div>
        <h1 className="font-headline text-xl font-bold text-on-brand-navy">
          {user.profileCompleted ? 'Modifier mes informations' : 'Compléter mon profil'}
        </h1>
        <p className="font-body text-xs text-light-inverse-primary leading-relaxed">
          Ajoutez vos informations pour créer votre Carte Gold.
        </p>
      </header>

      <main className="flex-1 px-4 lg:px-6 py-4 flex flex-col gap-3.5 max-w-2xl w-full mx-auto">
        <div
          role="tablist"
          aria-label="Choix de remplissage"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-1 grid grid-cols-2 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={fillMode === 'doc'}
            onClick={() => setFillMode('doc')}
            className={`min-h-10 px-3 py-2 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              fillMode === 'doc'
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <MaterialIcon name="badge" className="text-[16px]" />
            <span>Avec ma carte / passeport</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={fillMode === 'manual'}
            onClick={() => setFillMode('manual')}
            className={`min-h-10 px-3 py-2 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              fillMode === 'manual'
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <MaterialIcon name="edit_note" className="text-[16px]" />
            <span>Remplir à la main</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {error && (
            <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-xs font-medium flex items-center gap-2">
              <MaterialIcon name="error" className="text-[18px] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {fillMode === 'doc' && (
            <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-headline text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    Remplissage automatique
                  </h2>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Choisissez votre Carte d&apos;électeur ou votre Passeport pour remplir plus vite.
                  </p>
                </div>
                {docVerified && (
                  <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold shrink-0">
                    Lu
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {["Carte d'électeur", 'Passeport'].map((choice) => {
                  const active = docType === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => setDocType(choice)}
                      className={`min-h-10 px-2 py-1.5 rounded-md border font-label text-xs font-semibold text-center transition-colors ${
                        active
                          ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  ref={docInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) simulateDocRead();
                  }}
                />
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="min-h-11 px-3 py-2 rounded-md border border-dashed border-light-primary bg-light-surface-container-low dark:bg-dark-surface-container text-light-primary dark:text-dark-primary font-label text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MaterialIcon name="upload_file" className="text-[18px]" />
                  <span>Choisir un fichier</span>
                </button>
                <button
                  type="button"
                  onClick={() => simulateDocRead()}
                  className="min-h-11 px-3 py-2 rounded-md bg-light-secondary-container text-light-on-secondary-container font-label text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MaterialIcon name="photo_camera" className="text-[18px]" />
                  <span>Prendre une photo</span>
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Numéro de la pièce (facultatif)
                </span>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Ex. CE-2023-491028"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums"
                />
              </label>

              {docFeedback && (
                <p className="font-body text-xs text-success font-medium">{docFeedback}</p>
              )}
            </section>
          )}

          {/* Photo */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 flex items-center gap-3.5">
            <div className="relative shrink-0">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="Votre photo"
                  className="w-14 h-14 rounded-full object-cover border-2 border-light-primary-container"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-light-primary-container text-white font-headline text-lg font-bold flex items-center justify-center border-2 border-light-secondary-container">
                  {getInitials(fullName)}
                </div>
              )}
              <button
                type="button"
                aria-label="Changer la photo"
                onClick={() => photoInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center shadow-xs"
              >
                <MaterialIcon name="photo_camera" className="text-[14px]" />
              </button>
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                Photo de profil
              </span>
              <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Visible sur votre Carte Gold.
              </p>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoChange(e.target.files);
                }}
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="mt-0.5 inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-primary dark:text-dark-primary w-fit hover:underline"
              >
                <MaterialIcon name="upload" className="text-[16px]" />
                <span>{photoDataUrl ? 'Changer la photo' : 'Ajouter une photo'}</span>
              </button>
            </div>
          </section>

          {/* Informations */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h2 className="font-headline text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
              Vos informations
            </h2>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Nom et prénom *
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex. Jean Kabila"
                className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Date de naissance
                </span>
                <input
                  type="text"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  placeholder="JJ/MM/AAAA"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Lieu de naissance
                </span>
                <input
                  type="text"
                  value={placeOfBirth}
                  onChange={(e) => setPlaceOfBirth(e.target.value)}
                  placeholder="Kinshasa"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Nationalité
                </span>
                <input
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Profession
                </span>
                <input
                  type="text"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="Ex. Commerçant"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Adresse *
              </span>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ex. Av. de la Libération 42, Kintambo"
                className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Commune
                </span>
                <select
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  {!KINSHASA_COMMUNES.includes(commune) && commune && (
                    <option value={commune}>{commune}</option>
                  )}
                  {KINSHASA_COMMUNES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Ville
                </span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Téléphone
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+243 81 234 5678"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Personne à prévenir en urgence
                </span>
                <input
                  type="tel"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="+243 89 555 0144"
                  className="w-full min-h-11 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums"
                />
              </label>
            </div>
          </section>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-12 px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-[15px] font-semibold hover:bg-light-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <MaterialIcon name="workspace_premium" className="text-[20px]" />
            <span>
              {saving
                ? 'Enregistrement...'
                : user.profileCompleted
                ? 'Enregistrer'
                : 'Valider et créer ma carte Gold'}
            </span>
          </button>
        </form>
      </main>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Carte Gold & Code QR                                                       */
/* -------------------------------------------------------------------------- */
interface CitizenCardGoldScreenProps {
  user: UserProfile;
  onEditProfile: () => void;
  onGoToAccount: () => void;
  onGoToDashboard: () => void;
  onBack: () => void;
}

export const CitizenCardGoldScreen: React.FC<CitizenCardGoldScreenProps> = ({
  user,
  onEditProfile,
  onGoToAccount,
  onGoToDashboard,
  onBack,
}) => {
  const cardId = user.citizenCardId || 'PNC-CIT-2026-8841';
  const displayName = user.fullName || 'Citoyen';
  const displayPhone = user.phone
    ? user.phone.startsWith('+')
      ? user.phone
      : `+243 ${user.phone}`
    : user.email || 'Numéro non renseigné';
  const displayAddress = [user.address || user.commune, user.city].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col flex-1 bg-light-surface-container-low dark:bg-dark-background">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-4 lg:px-6 py-4 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Retour"
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
          >
            <MaterialIcon name="arrow_back" className="text-[20px]" />
          </button>
          <div>
            <h1 className="font-headline text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
              Ma Carte Gold
            </h1>
            <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Votre carte citoyenne
            </span>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold">
          Active
        </span>
      </header>

      <main className="flex-1 px-4 lg:px-6 py-5 flex flex-col justify-between gap-5 max-w-lg w-full mx-auto">
        <div className="flex flex-col gap-4">
          <article
            className="rounded-xl p-4 shadow-md flex flex-col gap-3 border border-warning"
            style={{
              background: 'linear-gradient(135deg, #FBF2C4 0%, #E6C15A 48%, #C59B27 100%)',
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-brand-navy/15 pb-2">
              <div className="flex items-center gap-2">
                <img
                  src={ASSETS.pncCrest}
                  alt="Emblème PNC"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div>
                  <span className="font-label text-[10px] font-bold tracking-wide text-brand-navy block leading-tight">
                    RÉPUBLIQUE DÉMOCRATIQUE DU CONGO
                  </span>
                  <span className="font-label text-[11px] font-bold text-light-on-surface block leading-tight">
                    PNC ALERTE · CARTE GOLD
                  </span>
                </div>
              </div>
              <MaterialIcon name="verified" filled className="text-[22px] text-brand-navy shrink-0" />
            </div>

            <div className="flex items-center gap-3 bg-white/85 rounded-lg p-2.5">
              {user.photoDataUrl ? (
                <img
                  src={user.photoDataUrl}
                  alt={displayName}
                  className="w-14 h-16 rounded-sm object-cover border border-brand-navy shrink-0"
                />
              ) : (
                <div className="w-14 h-16 rounded-sm bg-brand-navy text-white font-headline text-base font-bold flex items-center justify-center border border-brand-navy shrink-0">
                  {getInitials(displayName)}
                </div>
              )}
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <h2 className="font-headline text-sm font-bold text-brand-navy leading-tight truncate">
                  {displayName}
                </h2>
                <span className="font-mono text-xs font-semibold text-light-primary tabular-nums leading-tight">
                  {cardId}
                </span>
                <p className="font-body text-xs text-light-on-surface tabular-nums leading-tight truncate">
                  {displayPhone}
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant leading-tight truncate">
                  {displayAddress || 'Kinshasa, RDC'}
                </p>
              </div>
              <div className="shrink-0 bg-white p-1 rounded-sm border border-brand-navy/20">
                <svg
                  width="60"
                  height="60"
                  viewBox="0 0 38 38"
                  className="block"
                  aria-label={`Code QR ${cardId}`}
                >
                  <rect width="38" height="38" fill="#FFFFFF" />
                  <path d="M2,2 h10 v10 h-10 z M4,4 v6 h6 v-6 z M6,6 h2 v2 h-2 z" fill="#0A1A44" />
                  <path d="M26,2 h10 v10 h-10 z M28,4 v6 h6 v-6 z M30,6 h2 v2 h-2 z" fill="#0A1A44" />
                  <path d="M2,26 h10 v10 h-10 z M4,28 v6 h6 v-6 z M6,30 h2 v2 h-2 z" fill="#0A1A44" />
                  <path
                    d="M15,3 h3 v3 h-3 z M20,3 h3 v2 h-3 z M15,8 h2 v4 h-2 z M19,7 h4 v3 h-4 z M14,14 h4 v4 h-4 z M20,14 h3 v2 h-3 z M26,14 h4 v3 h-4 z M32,14 h4 v4 h-4 z M3,15 h4 v3 h-4 z M9,16 h3 v4 h-3 z M4,21 h5 v3 h-5 z M12,20 h4 v3 h-4 z M18,19 h5 v4 h-5 z M25,20 h3 v4 h-3 z M30,21 h5 v2 h-5 z M15,26 h3 v4 h-3 z M20,25 h4 v3 h-4 z M26,26 h4 v4 h-4 z M32,26 h4 v3 h-4 z M15,32 h4 v4 h-4 z M22,31 h3 v5 h-3 z M28,32 h3 v4 h-3 z M33,32 h3 v4 h-3 z"
                    fill="#0A1A44"
                  />
                </svg>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-brand-navy text-[11px] font-semibold">
              <span className="truncate">
                {user.docNumber
                  ? `${user.docType || 'Pièce'} : ${user.docNumber}`
                  : 'Profil citoyen enregistré'}
              </span>
              <span className="tabular-nums shrink-0">
                Urgence : {user.emergencyContact || '112'}
              </span>
            </div>
          </article>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 flex items-start gap-2.5">
            <MaterialIcon name="qr_code_2" className="text-[20px] text-light-primary dark:text-dark-primary shrink-0" />
            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Présentez ce code QR aux policiers lors d&apos;un contrôle sur la route ou en cas de besoin urgent.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onGoToAccount}
            className="w-full min-h-12 px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-[15px] font-semibold hover:bg-light-primary transition-colors flex items-center justify-center gap-2"
          >
            <span>Retour à mon compte</span>
            <MaterialIcon name="arrow_forward" className="text-[20px]" />
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onEditProfile}
              className="min-h-11 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-headline text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <MaterialIcon name="edit" className="text-[18px]" />
              <span>Modifier</span>
            </button>
            <button
              type="button"
              onClick={onGoToDashboard}
              className="min-h-11 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-headline text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <MaterialIcon name="home" className="text-[18px]" />
              <span>Accueil</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Mon Compte (profil vide ou rempli, sans paramètres encombrants)            */
/* -------------------------------------------------------------------------- */
interface AccountSettingsScreenProps {
  user: UserProfile;
  onNavigate: (screen: ScreenId) => void;
  onLogout: () => void;
  onBack: () => void;
}

export const AccountSettingsScreen: React.FC<AccountSettingsScreenProps> = ({
  user,
  onNavigate,
  onLogout,
  onBack,
}) => {
  const displayName = user.fullName || 'Mon compte';
  const contactLine = user.phone
    ? user.phone.startsWith('+')
      ? user.phone
      : `+243 ${user.phone}`
    : user.email || '';

  return (
    <div className="flex flex-col flex-1">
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
          <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Mon Compte
          </h1>
        </div>
        <button
          type="button"
          aria-label="Ouvrir les paramètres"
          onClick={() => onNavigate('settings')}
          className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
        >
          <MaterialIcon name="settings" className="text-[22px]" />
        </button>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-4 max-w-2xl w-full mx-auto">
        {!user.profileCompleted ? (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-light-primary-container text-white font-headline text-base font-bold flex items-center justify-center shrink-0">
                {getInitials(displayName)}
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                  {displayName}
                </h2>
                {contactLine && (
                  <p className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {contactLine}
                  </p>
                )}
              </div>
            </div>
            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Votre profil est encore vide. Vous pouvez ajouter vos informations à tout moment pour créer votre Carte Gold.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('complete-profile')}
              className="min-h-11 px-4 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-sm font-semibold hover:bg-light-primary transition-colors self-start flex items-center gap-2"
            >
              <MaterialIcon name="person_add" className="text-[18px]" />
              <span>Compléter mon profil</span>
            </button>
          </section>
        ) : (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoDataUrl ? (
                  <img
                    src={user.photoDataUrl}
                    alt={displayName}
                    className="w-12 h-12 rounded-full object-cover shrink-0 border border-light-primary-container"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-light-primary-container text-white font-headline text-base font-bold flex items-center justify-center shrink-0">
                    {getInitials(displayName)}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                    {displayName}
                  </h2>
                  {user.citizenCardId && (
                    <p className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {user.citizenCardId}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('complete-profile')}
                className="px-3 py-1.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low shrink-0"
              >
                Modifier
              </button>
            </div>

            <div className="pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {contactLine && <span>Contact : {contactLine}</span>}
              {user.commune && <span>Commune : {user.commune}</span>}
              {user.address && <span className="sm:col-span-2">Adresse : {user.address}</span>}
              {user.dateOfBirth && <span>Né(e) le : {user.dateOfBirth}</span>}
              {user.emergencyContact && <span>Urgence : {user.emergencyContact}</span>}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
            MON ESPACE
          </span>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {user.profileCompleted && (
              <button
                type="button"
                onClick={() => onNavigate('citizen-card')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
              >
                <div className="flex items-center gap-3">
                  <MaterialIcon name="workspace_premium" className="text-[20px] text-warning" />
                  <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                    Ma Carte Gold
                  </span>
                </div>
                <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('digital-vault')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="folder_shared" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Mes documents
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('emergency-directory')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="call" className="text-[20px] text-sos-red" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Numéros d&apos;urgence
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dispatch-chat')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="support_agent" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Écrire à la police
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="settings" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                  Paramètres
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>
          </div>
        </section>

        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-12 px-6 py-3 rounded-md bg-sos-container text-on-sos-container font-headline text-[15px] font-semibold hover:bg-sos-red hover:text-on-sos-red transition-colors flex items-center justify-center gap-2"
        >
          <MaterialIcon name="logout" className="text-[18px]" />
          <span>Se déconnecter</span>
        </button>
      </main>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Paramètres dédiés                                                          */
/* -------------------------------------------------------------------------- */
interface SettingsScreenProps {
  user: UserProfile;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
  onOpenQuickGuide: () => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  user,
  darkMode,
  onToggleDarkMode,
  onSaveProfile,
  onNavigate,
  onOpenQuickGuide,
  onBack,
}) => {
  const [rateOpen, setRateOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSent, setRatingSent] = useState(false);

  return (
    <div className="flex flex-col flex-1">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3 sticky top-0 z-20">
        <button
          type="button"
          aria-label="Retour"
          onClick={onBack}
          className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
        >
          <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
        </button>
        <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
          Paramètres
        </h1>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-4 max-w-2xl w-full mx-auto">
        <section className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
            PRÉFÉRENCES ET SÉCURITÉ
          </span>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <MaterialIcon name="lock" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Verrouiller l&apos;application
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={user.biometricEnabled !== false}
                onClick={() => {
                  void onSaveProfile({ biometricEnabled: user.biometricEnabled === false });
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                  user.biometricEnabled !== false ? 'bg-light-primary-container' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    user.biometricEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <MaterialIcon name="dark_mode" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Mode sombre
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                onClick={onToggleDarkMode}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                  darkMode ? 'bg-light-primary-container' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    darkMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <MaterialIcon name="visibility_off" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Rester anonyme par défaut
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={user.defaultAnonymous}
                onClick={() => {
                  void onSaveProfile({ defaultAnonymous: !user.defaultAnonymous });
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                  user.defaultAnonymous ? 'bg-light-primary-container' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    user.defaultAnonymous ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('notification-settings')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="notifications_active" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <div>
                  <span className="font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface block">
                    Notifications et sons (SOS &amp; Push)
                  </span>
                  <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                    Télécharger, mettre à jour et choisir vos sons
                  </span>
                </div>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="notifications" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Mes notifications reçues
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('offline-mode')}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="cloud_off" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Accès sans internet
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
            AIDE ET LANGUE
          </span>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <MaterialIcon name="language" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Langue
                </span>
              </div>
              <select
                aria-label="Langue"
                value={user.language || 'Français'}
                onChange={(e) => {
                  void onSaveProfile({ language: e.target.value as AppLanguage });
                }}
                className="border-0 bg-transparent text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant py-0 pr-6 focus:ring-0"
              >
                <option value="Français">Français</option>
                <option value="Lingala">Lingala</option>
                <option value="Swahili">Swahili</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenQuickGuide}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="help" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Comment utiliser l&apos;application (5 étapes)
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => {
                setRatingSent(false);
                setRateOpen(true);
              }}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="star" className="text-[20px] text-light-primary-container dark:text-dark-primary" />
                <span className="font-body text-sm text-light-on-surface dark:text-dark-on-surface">
                  Donner mon avis
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-[20px] text-light-on-surface-variant" />
            </button>
          </div>
        </section>
      </main>

      {rateOpen && (
        <div
          onClick={() => setRateOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-bold">Votre avis sur PNC Alerte</h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setRateOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <MaterialIcon name="close" />
              </button>
            </div>
            {ratingSent ? (
              <div className="py-4 text-center flex flex-col items-center gap-2">
                <MaterialIcon name="check_circle" filled className="text-[40px] text-success" />
                <p className="font-headline text-sm font-bold">Merci pour votre avis !</p>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Votre message nous aide à améliorer ce service.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                      onClick={() => setRating(star)}
                      className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
                    >
                      <MaterialIcon
                        name="star"
                        filled={star <= rating}
                        className={`text-[28px] ${
                          star <= rating ? 'text-warning' : 'text-light-outline-variant'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="Écrivez un petit mot (facultatif)..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm"
                />
                <button
                  type="button"
                  onClick={() => setRatingSent(true)}
                  className="w-full min-h-11 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-sm font-semibold hover:bg-light-primary"
                >
                  Envoyer
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Mes documents                                                              */
/* -------------------------------------------------------------------------- */
export const DigitalVaultScreen: React.FC<{
  user: UserProfile;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}> = ({ user, onNavigate, onBack }) => {
  return (
    <div className="flex flex-col flex-1">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3 sticky top-0 z-20">
        <button
          type="button"
          aria-label="Retour"
          onClick={onBack}
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
        >
          <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
        </button>
        <h1 className="font-headline text-xl font-bold">Mes documents</h1>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-3 max-w-2xl w-full mx-auto">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-md bg-warning-container text-warning flex items-center justify-center">
              <MaterialIcon name="workspace_premium" className="text-[20px]" />
            </span>
            <div>
              <p className="font-headline text-sm font-bold">Carte Gold</p>
              <p className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {user.profileCompleted && user.citizenCardId
                  ? user.citizenCardId
                  : 'Pas encore créée'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigate(user.profileCompleted ? 'citizen-card' : 'complete-profile')
            }
            className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-xs font-semibold"
          >
            {user.profileCompleted ? 'Ouvrir' : 'Créer'}
          </button>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center">
              <MaterialIcon name="badge" className="text-[20px]" />
            </span>
            <div>
              <p className="font-headline text-sm font-bold">
                {user.docType || "Carte d'électeur"}
              </p>
              <p className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {user.docNumber || 'Aucun numéro enregistré'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('complete-profile')}
            className="px-3 py-1.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs font-semibold"
          >
            Modifier
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('doc-verification')}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex items-center justify-between gap-3 text-left hover:border-light-primary"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-md bg-info-container text-info flex items-center justify-center">
              <MaterialIcon name="qr_code_scanner" className="text-[20px]" />
            </span>
            <div>
              <p className="font-headline text-sm font-bold">Vérifier un document</p>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Contrôler un document officiel de la police avec son numéro
              </p>
            </div>
          </div>
          <MaterialIcon name="chevron_right" className="text-light-on-surface-variant" />
        </button>
      </main>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Accès sans internet                                                        */
/* -------------------------------------------------------------------------- */
export const OfflineModeScreen: React.FC<{
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}> = ({ onNavigate, onBack }) => {
  const [offlineSaved, setOfflineSaved] = useState(true);
  const [savedNotice, setSavedNotice] = useState('');

  return (
    <div className="flex flex-col flex-1">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3 sticky top-0 z-20">
        <button
          type="button"
          aria-label="Retour"
          onClick={onBack}
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
        >
          <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
        </button>
        <h1 className="font-headline text-xl font-bold">Accès sans internet</h1>
      </header>

      <main className="px-4 lg:px-6 py-4 flex flex-col gap-3 max-w-2xl w-full mx-auto">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex items-center justify-between gap-3">
          <div>
            <p className="font-headline text-sm font-bold">Enregistrer sur le téléphone</p>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Gardez votre Carte Gold, les conseils et les numéros d&apos;urgence disponibles sans réseau.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={offlineSaved}
            onClick={() => setOfflineSaved((v) => !v)}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              offlineSaved ? 'bg-light-primary-container' : 'bg-light-outline-variant'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                offlineSaved ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('emergency-directory')}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3">
            <MaterialIcon name="call" className="text-[20px] text-sos-red" />
            <div>
              <p className="font-headline text-sm font-bold">Appels d&apos;urgence 112 / 118 / 116</p>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Fonctionnent même sans connexion internet
              </p>
            </div>
          </div>
          <MaterialIcon name="chevron_right" className="text-light-on-surface-variant" />
        </button>

        <button
          type="button"
          onClick={() => {
            setSavedNotice('Informations mises à jour sur ce téléphone.');
            window.setTimeout(() => setSavedNotice(''), 2500);
          }}
          className="min-h-11 px-4 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-headline text-xs font-semibold self-start"
        >
          Mettre à jour maintenant
        </button>
        {savedNotice && <p className="text-xs text-success font-semibold">{savedNotice}</p>}
      </main>
    </div>
  );
};
