import { ReportStatus, UserProfile } from '../types';

export const ASSETS = {
  pncCrest: '/assets/aistudio/Emblem_of_the_Congolese_National_Police__DR_Congo_.svg_e16f7249.png',
  onboardingPolice: '/src/assets/images/onboarding_police_1795689256912.jpg',
  onboardingAlert: '/src/assets/images/onboarding_alert_1795689257631.jpg',
  onboardingCommunity: '/src/assets/images/onboarding_community_1795689257681.jpg',
} as const;

export const REPORT_STATUS_ORDER: ReportStatus[] = [
  'Nouvelle',
  'En vérification',
  'Confirmée',
  'Affectée à une équipe',
  'Intervention en cours',
  'Résolue',
  'Clôturée',
];

export const KINSHASA_COMMUNES = [
  'Bandalungwa, Kinshasa',
  'Barumbu, Kinshasa',
  'Bumbu, Kinshasa',
  'Gombe, Kinshasa',
  'Kalamu, Kinshasa',
  'Kasa-Vubu, Kinshasa',
  'Kimbanseke, Kinshasa',
  'Kinshasa, Kinshasa',
  'Kintambo, Kinshasa',
  'Kisenso, Kinshasa',
  'Lemba, Kinshasa',
  'Limete, Kinshasa',
  'Lingwala, Kinshasa',
  'Makala, Kinshasa',
  'Maluku, Kinshasa',
  'Masina, Kinshasa',
  'Matete, Kinshasa',
  'Mont-Ngafula, Kinshasa',
  'Ndjili, Kinshasa',
  'Ngaba, Kinshasa',
  'Ngaliema, Kinshasa',
  'Ngiri-Ngiri, Kinshasa',
  'Nsele, Kinshasa',
  'Selembao, Kinshasa',
];

export const EMPTY_USER: UserProfile = {
  fullName: '',
  phone: '',
  email: '',
  commune: 'Kinshasa',
  defaultAnonymous: false,
  profileCompleted: false,
  citizenCardId: '',
  dateOfBirth: '',
  placeOfBirth: 'Kinshasa',
  docType: "Carte d'électeur",
  docNumber: '',
  nationality: 'Congolaise (RDC)',
  profession: '',
  address: '',
  city: 'Kinshasa',
  emergencyContact: '',
  photoDataUrl: '',
  biometricEnabled: true,
  language: 'Français',
};

export interface AppGuideStep {
  step: number;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  tone: 'navy' | 'sos' | 'primary' | 'success' | 'warning';
}

export const APP_USAGE_STEPS: AppGuideStep[] = [
  {
    step: 1,
    title: 'Votre compte simple',
    subtitle: 'Numéro ou e-mail + code à 6 chiffres',
    description:
      'Entrez dans l’application avec votre nom, votre numéro ou e-mail. Vous pourrez compléter votre profil plus tard dans Mon Compte.',
    icon: 'badge',
    tone: 'navy',
  },
  {
    step: 2,
    title: 'Bouton SOS urgence',
    subtitle: 'Un appui depuis l’accueil',
    description:
      'En cas de danger, appuyez sur le bouton rouge SOS pour prévenir tout de suite la police avec votre position.',
    icon: 'emergency_share',
    tone: 'sos',
  },
  {
    step: 3,
    title: 'Signaler avec preuve',
    subtitle: 'Photo, vidéo ou message vocal',
    description:
      'Choisissez ce qui s’est passé, ajoutez une photo, une vidéo ou un audio, et décidez si vous voulez rester anonyme.',
    icon: 'report',
    tone: 'primary',
  },
  {
    step: 4,
    title: 'Suivi et messages',
    subtitle: 'Réponse directe de la police',
    description:
      'Regardez l’avancement de vos alertes dans Mes alertes et discutez directement avec un agent de la police.',
    icon: 'local_police',
    tone: 'success',
  },
  {
    step: 5,
    title: 'Conseils et numéros 112',
    subtitle: 'Aide et appels rapides',
    description:
      'Posez vos questions à l’assistant sécurité dans Conseils, consultez les alertes officielles et appelez le 112, 118 ou 116.',
    icon: 'shield',
    tone: 'warning',
  },
];

export const PREVENTION_GUIDES = [
  {
    id: 'prev-1',
    category: 'Sécurité dans la rue',
    title: 'Comment éviter les agressions (Kuluna)',
    summary: 'Les bons réflexes le soir et dans les zones peu éclairées.',
    tips: [
      'Passez par les grandes avenues éclairées et prévenez un proche de votre trajet.',
      'En cas d’agression, protégez votre vie avant vos affaires.',
      'Appuyez sur le bouton rouge SOS depuis l’accueil pour envoyer votre position à la police.',
    ],
    icon: 'shield',
  },
  {
    id: 'prev-2',
    category: 'Sur la route',
    title: 'En cas d’accident ou de contrôle',
    summary: 'Ce qu’il faut faire sur les routes de Kinshasa.',
    tips: [
      'Allumez vos feux de détresse avant de sortir de la voiture.',
      'Prenez des photos des véhicules et des plaques pour votre signalement.',
      'Si quelqu’un s’enfuit après un accident, notez le numéro de plaque et prévenez la police.',
    ],
    icon: 'directions_car',
  },
  {
    id: 'prev-3',
    category: 'Téléphone et argent',
    title: 'Éviter les arnaques Mobile Money',
    summary: 'Protégez votre argent contre les faux appels et messages.',
    tips: [
      'Ne donnez jamais votre code secret ni les chiffres reçus par SMS à personne.',
      'Vérifiez toujours un document officiel dans l’application avant d’y croire.',
      'Gardez les captures d’écran et le numéro de l’arnaqueur pour porter plainte.',
    ],
    icon: 'lock',
  },
  {
    id: 'prev-4',
    category: 'Famille et enfants',
    title: 'Si un proche ou un enfant disparaît',
    summary: 'N’attendez pas : agissez tout de suite.',
    tips: [
      'Vous n’avez pas besoin d’attendre 24 heures pour signaler une disparition.',
      'Préparez une photo récente et notez les vêtements portés par la personne.',
      'Appelez tout de suite le 112 ou allez au poste de police le plus proche.',
    ],
    icon: 'family_restroom',
  },
];

export const EMERGENCY_NUMBERS = [
  {
    id: 'em-1',
    name: 'Police Nationale (Urgence)',
    number: '112',
    description: 'Appel gratuit jour et nuit pour toute urgence',
    icon: 'local_police',
    tone: 'primary' as const,
  },
  {
    id: 'em-2',
    name: 'Pompiers / Incendie',
    number: '118',
    description: 'Feu, secours et accidents graves',
    icon: 'local_fire_department',
    tone: 'sos' as const,
  },
  {
    id: 'em-3',
    name: 'Protection de l’Enfant',
    number: '116',
    description: 'Aide gratuite si un enfant est en danger ou disparu',
    icon: 'child_care',
    tone: 'warning' as const,
  },
];
