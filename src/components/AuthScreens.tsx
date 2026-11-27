import React, { useState } from 'react';
import { ASSETS } from '../data/mockData';
import { getSupabaseClientSync } from '../lib/supabase';
import { pncApi } from '../services/api';
import { UserProfile } from '../types';
import { MaterialIcon } from './MaterialIcon';

function PinDigitDots({ length }: { length: number }) {
  return (
    <div className="flex items-center gap-1.5 mt-1" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <span
          key={idx}
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            idx < length
              ? 'bg-light-primary-container dark:bg-dark-primary'
              : 'bg-light-outline-variant/60 dark:bg-dark-outline-variant/60'
          }`}
        />
      ))}
    </div>
  );
}

interface LoginScreenProps {
  supabaseEnabled?: boolean;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onGoToRegister: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  supabaseEnabled = false,
  onAuthenticated,
  onGoToRegister,
}) => {
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawId = authMethod === 'email' ? email.trim() : phone.trim();
    if (!rawId || !/^\d{6}$/.test(password)) {
      setError(
        authMethod === 'email'
          ? 'Veuillez saisir votre adresse e-mail et votre mot de passe à 6 chiffres.'
          : 'Veuillez saisir votre numéro de téléphone et votre mot de passe à 6 chiffres.'
      );
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (supabaseEnabled && authMethod === 'email') {
        const sb = getSupabaseClientSync();
        if (sb) {
          const { data } = await sb.auth.signInWithPassword({
            email: rawId,
            password,
          });
          if (data.session) {
            const me = await pncApi.citizenMe(data.session.access_token);
            onAuthenticated(data.session.access_token, me.user);
            return;
          }
        }
      }

      const res = await pncApi.loginCitizen(
        authMethod === 'email'
          ? { email: rawId, password }
          : { phone: rawId, password }
      );
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-surface dark:bg-dark-background flex items-center justify-center lg:p-8">
      <div className="min-h-screen lg:min-h-[620px] w-full max-w-[430px] lg:max-w-4xl mx-auto bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest lg:rounded-2xl lg:border lg:border-light-outline-variant dark:lg:border-dark-outline-variant overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Desktop Civic Brand Panel */}
        <aside className="hidden lg:flex flex-col justify-between bg-brand-navy text-on-brand-navy p-10">
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.pncCrest}
              alt="Emblème PNC"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain shrink-0"
            />
            <div>
              <p className="font-headline text-lg font-bold">PNC Alerte</p>
              <p className="text-xs text-light-inverse-primary">Police Nationale Congolaise</p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-2xl font-bold text-balance">
              Votre sécurité, notre priorité
            </h2>
            <p className="text-sm text-light-inverse-primary leading-relaxed">
              Entrez votre numéro ou votre e-mail et votre code à 6 chiffres pour entrer dans l&apos;application.
            </p>
          </div>
          <div className="pt-4 border-t border-white/15 flex items-center justify-between text-xs text-light-inverse-primary">
            <span>Urgence : 112</span>
            <span>Police Nationale Congolaise</span>
          </div>
        </aside>

        {/* Login Form Column */}
        <div className="flex flex-col justify-between px-4 sm:px-8 py-10">
          <main className="flex flex-col gap-5 pt-2">
            <header className="flex flex-col items-center text-center gap-1.5">
              <div className="lg:hidden w-16 h-16 rounded-full bg-brand-navy p-2 flex items-center justify-center mb-1">
                <img
                  src={ASSETS.pncCrest}
                  alt="Emblème PNC"
                  className="w-full h-full object-contain"
                />
              </div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface dark:text-dark-on-surface">
                Connexion
              </h1>
              <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Entrez votre numéro ou e-mail et votre code à 6 chiffres
              </p>
            </header>

            {/* Phone / Email Switcher */}
            <div
              role="tablist"
              aria-label="Mode de connexion"
              className="grid grid-cols-2 gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'phone'}
                onClick={() => {
                  setAuthMethod('phone');
                  setError('');
                }}
                className={`min-h-10 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'phone'
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <MaterialIcon name="call" className="text-[16px]" />
                <span>Numéro</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'email'}
                onClick={() => {
                  setAuthMethod('email');
                  setError('');
                }}
                className={`min-h-10 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'email'
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <MaterialIcon name="mail" className="text-[16px]" />
                <span>E-mail</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {error && (
                <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-xs font-medium flex items-center gap-2">
                  <MaterialIcon name="error" className="text-[18px] shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {authMethod === 'phone' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Numéro de téléphone
                  </span>
                  <div className="flex items-center rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary focus-within:ring-1 focus-within:ring-light-primary overflow-hidden">
                    <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-3 py-3 border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container tabular-nums">
                      +243
                    </span>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="81 000 0000"
                      className="w-full min-h-12 px-3 py-2.5 border-0 bg-transparent text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:ring-0"
                    />
                  </div>
                </label>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Adresse e-mail
                  </span>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.cd"
                    className="w-full min-h-12 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Mot de passe à 6 chiffres
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {password.length}/6
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full min-h-12 px-3.5 pr-11 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono tracking-[0.35em] text-base text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Masquer le code' : 'Afficher le code'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 w-9 h-9 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface rounded-full"
                    >
                      <MaterialIcon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                    </button>
                  </div>
                  <PinDigitDots length={password.length} />
                </label>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotModalOpen(true)}
                    className="font-label text-xs font-semibold text-light-primary-container dark:text-dark-primary hover:underline py-1"
                  >
                    Code oublié ?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] px-6 py-3 mt-1 rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-[15px] hover:bg-light-primary transition-colors flex items-center justify-center disabled:opacity-60"
              >
                {busy ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          </main>

          <footer className="text-center pt-6">
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Nouveau sur PNC Alerte ?{' '}
              <button
                type="button"
                onClick={onGoToRegister}
                className="font-semibold text-light-primary-container dark:text-dark-primary hover:underline"
              >
                Créer un compte
              </button>
            </p>
          </footer>
        </div>
      </div>

      {forgotModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                Assistance code à 6 chiffres
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setForgotModalOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
              >
                <MaterialIcon name="close" />
              </button>
            </div>
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Pour réinitialiser votre code à 6 chiffres, veuillez contacter le commissariat PNC de votre commune avec votre numéro ou adresse e-mail enregistrée, ou appeler le{' '}
              <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">112</span>.
            </p>
            <button
              type="button"
              onClick={() => setForgotModalOpen(false)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-sm hover:bg-light-primary transition-colors"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface RegisterScreenProps {
  supabaseEnabled?: boolean;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onGoToLogin: () => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onAuthenticated,
  onGoToLogin,
}) => {
  const [fullName, setFullName] = useState('');
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanDigits = phone.replace(/\D/g, '');
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setError('Veuillez saisir votre nom et prénom.');
      return;
    }
    if (authMethod === 'phone' && cleanDigits.length < 8) {
      setError('Veuillez saisir un numéro de téléphone valide (8 chiffres minimum).');
      return;
    }
    if (authMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (!/^\d{6}$/.test(password)) {
      setError('Votre mot de passe doit contenir exactement 6 chiffres.');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const res = await pncApi.registerCitizen({
        fullName: cleanName,
        phone: authMethod === 'phone' ? phone.trim() : undefined,
        email: authMethod === 'email' ? cleanEmail : undefined,
        password,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'inscription.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-surface dark:bg-dark-background flex items-center justify-center lg:p-8">
      <div className="min-h-screen lg:min-h-[600px] w-full max-w-[430px] lg:max-w-4xl mx-auto bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest lg:rounded-2xl lg:border lg:border-light-outline-variant dark:lg:border-dark-outline-variant overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        <aside className="hidden lg:flex flex-col justify-between bg-brand-navy text-on-brand-navy p-10">
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.pncCrest}
              alt="Emblème PNC"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain shrink-0"
            />
            <div>
              <p className="font-headline text-lg font-bold">PNC Alerte</p>
              <p className="text-xs text-light-inverse-primary">Nouveau compte</p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-2xl font-bold text-balance">
              Créez votre compte facilement
            </h2>
            <p className="text-sm text-light-inverse-primary leading-relaxed">
              Entrez votre nom et prénom, votre numéro ou votre e-mail et un code à 6 chiffres pour entrer tout de suite dans l&apos;application.
            </p>
          </div>
          <p className="text-xs text-light-inverse-primary/80">
            Police Nationale Congolaise · Urgence 112
          </p>
        </aside>

        <div className="flex flex-col justify-between px-4 sm:px-8 py-8">
          <main className="flex flex-col gap-5">
            <header className="flex items-center gap-3 pt-2">
              <button
                type="button"
                aria-label="Retour"
                onClick={onGoToLogin}
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
              >
                <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
              </button>
              <div>
                <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                  Créer un compte
                </h1>
                <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nom et prénom, numéro ou e-mail et code à 6 chiffres
                </p>
              </div>
            </header>

            {/* Phone OR Email selector */}
            <div
              role="tablist"
              aria-label="Choisir le moyen d'inscription"
              className="grid grid-cols-2 gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'phone'}
                onClick={() => {
                  setAuthMethod('phone');
                  setError('');
                }}
                className={`min-h-10 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'phone'
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <MaterialIcon name="call" className="text-[16px]" />
                <span>Par numéro</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'email'}
                onClick={() => {
                  setAuthMethod('email');
                  setError('');
                }}
                className={`min-h-10 rounded-sm font-label text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'email'
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <MaterialIcon name="mail" className="text-[16px]" />
                <span>Par e-mail</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {error && (
                <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-xs font-medium flex items-center gap-2">
                  <MaterialIcon name="error" className="text-[18px] shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Nom et prénom
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Jean-Paul Kabila"
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              {authMethod === 'phone' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Numéro de téléphone
                  </span>
                  <div className="flex items-center rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary focus-within:ring-1 focus-within:ring-light-primary overflow-hidden">
                    <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant px-3 py-3 border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container tabular-nums">
                      +243
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="81 000 0000"
                      className="w-full min-h-12 px-3 py-2.5 border-0 bg-transparent text-sm text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:ring-0"
                    />
                  </div>
                </label>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Adresse e-mail
                  </span>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.cd"
                    className="w-full min-h-12 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Mot de passe à 6 chiffres
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {password.length}/6 chiffres
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Ex. 123456"
                    className="w-full min-h-12 px-3.5 pr-11 py-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono tracking-[0.35em] text-base text-light-on-surface dark:text-dark-on-surface placeholder:tracking-normal placeholder:font-body placeholder:text-sm focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Masquer le code' : 'Afficher le code'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 w-9 h-9 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface rounded-full"
                  >
                    <MaterialIcon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                  </button>
                </div>
                <PinDigitDots length={password.length} />
              </label>

              <div className="rounded-md bg-light-secondary-container/50 dark:bg-dark-secondary-container/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-light-on-secondary-container dark:text-dark-on-secondary-container">
                <MaterialIcon name="info" className="text-[18px] shrink-0 text-light-primary dark:text-dark-primary" />
                <span>
                  Vous pourrez remplir vos autres informations plus tard dans Mon Compte.
                </span>
              </div>

              <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center px-2">
                En continuant, vous acceptez nos{' '}
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="text-light-primary-container dark:text-dark-primary font-medium hover:underline"
                >
                  Conditions d&apos;utilisation
                </button>{' '}
                et{' '}
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="text-light-primary-container dark:text-dark-primary font-medium hover:underline"
                >
                  Politique de confidentialité
                </button>
                .
              </p>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-[15px] hover:bg-light-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{busy ? 'Création en cours...' : "S'inscrire et continuer"}</span>
                {!busy && <MaterialIcon name="arrow_forward" className="text-[18px]" />}
              </button>
            </form>
          </main>

          <footer className="text-center pt-5 pb-2">
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Déjà un compte ?{' '}
              <button
                type="button"
                onClick={onGoToLogin}
                className="font-semibold text-light-primary-container dark:text-dark-primary hover:underline"
              >
                Se connecter
              </button>
            </p>
          </footer>
        </div>
      </div>

      {termsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-bold">Confidentialité &amp; Conditions</h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setTermsOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <MaterialIcon name="close" />
              </button>
            </div>
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Les informations transmises via PNC Alerte sont exclusivement traitées par les services habilités de la Police Nationale Congolaise afin d’assurer votre sécurité et le traitement de vos signalements ou plaintes. Vous pouvez à tout moment activer l’envoi anonyme.
            </p>
            <button
              type="button"
              onClick={() => setTermsOpen(false)}
              className="w-full min-h-[44px] rounded-md bg-light-primary-container text-light-on-primary-container font-headline font-semibold text-sm"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
