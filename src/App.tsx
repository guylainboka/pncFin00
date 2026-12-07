import { useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LoginScreen, RegisterScreen } from './components/AuthScreens';
import { ComplaintsHistoryScreen, FileComplaintScreen } from './components/ComplaintsScreens';
import { DashboardScreen } from './components/DashboardScreen';
import { DocVerificationScreen } from './components/DocVerificationScreen';
import { IncidentMapScreen } from './components/IncidentMapScreen';
import { LiveTrackingScreen, MyAlertsScreen } from './components/MyAlertsAndTrackingScreens';
import { OfficialAlertsScreen } from './components/OfficialAlertsScreen';
import { PoliceStationsScreen } from './components/PoliceStationsScreen';
import {
  ReportStep1Screen,
  ReportStep2Screen,
  ReportStep3Screen,
} from './components/ReportFlowScreens';
import { OnboardingScreen, SplashScreen } from './components/SplashAndOnboarding';
import {
  AccountSettingsScreen,
  CitizenCardGoldScreen,
  CompleteProfileScreen,
  DigitalVaultScreen,
  OfflineModeScreen,
  SettingsScreen,
} from './components/ProfileAndCardScreens';
import { NotificationSettingsScreen } from './components/NotificationSettingsScreen';
import { QuickGuideModal } from './components/QuickGuideModal';
import {
  DispatchChatScreen,
  EmergencyDirectoryScreen,
  NotificationsScreen,
  PreventionCenterScreen,
  SosAlertScreen,
} from './components/UtilityScreens';
import { SilentAlertScreen } from './components/SilentAlertScreen';
import { EMPTY_USER } from './data/mockData';
import { getSupabaseClientSync, initSupabaseClient } from './lib/supabase';
import { pncApi } from './services/api';
import {
  InAppPushToast,
  dispatchPersonalizedPushNotification,
  subscribeInAppPushToasts,
} from './services/notificationAudio';
import {
  AppNotification,
  ChatMessage,
  Complaint,
  IncidentReport,
  MediaAttachment,
  OfficialAlert,
  PoliceStation,
  PublicMapIncident,
  ReportDraft,
  ScreenId,
  UserProfile,
} from './types';

const PROTECTED_SCREENS: ScreenId[] = [
  'dashboard',
  'my-alerts',
  'live-tracking',
  'file-complaint',
  'complaints-history',
  'dispatch-chat',
  'notifications',
  'notification-settings',
  'profile',
  'settings',
  'complete-profile',
  'citizen-card',
  'digital-vault',
  'offline-mode',
];

const QUICK_GUIDE_SEEN_KEY = 'pnc_quick_guide_seen';

function readExtendedProfile(userId?: string): Partial<UserProfile> {
  if (!userId) return {};
  try {
    const raw = window.localStorage.getItem(`pnc_citizen_ext_${userId}`);
    return raw ? (JSON.parse(raw) as Partial<UserProfile>) : {};
  } catch {
    return {};
  }
}

function saveExtendedProfile(userId: string | undefined, patch: Partial<UserProfile>): void {
  if (!userId) return;
  try {
    const current = readExtendedProfile(userId);
    window.localStorage.setItem(`pnc_citizen_ext_${userId}`, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Ignore storage quota errors
  }
}

function clearExtendedProfile(userId?: string): void {
  if (!userId) return;
  try {
    window.localStorage.removeItem(`pnc_citizen_ext_${userId}`);
  } catch {
    // Ignore storage errors
  }
}

function mergeUserProfile(base: UserProfile, extra?: Partial<UserProfile>): UserProfile {
  const storageKey = base.id || base.phone || base.email;
  const cached = readExtendedProfile(storageKey);
  const merged = { ...cached, ...base, ...extra };
  if (merged.profileCompleted && !merged.citizenCardId && storageKey) {
    const numericSuffix = (storageKey.replace(/\D/g, '') + '8841').slice(0, 4);
    merged.citizenCardId = `PNC-CIT-2026-${numericSuffix}`;
  }
  return merged;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('splash');
  const [user, setUser] = useState<UserProfile>(EMPTY_USER);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  const [officialAlerts, setOfficialAlerts] = useState<OfficialAlert[]>([]);
  const [stations, setStations] = useState<PoliceStation[]>([]);
  const [mapIncidents, setMapIncidents] = useState<PublicMapIncident[]>([]);

  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [mapFocusDistrict, setMapFocusDistrict] = useState<string | undefined>(undefined);

  const [reportDraft, setReportDraft] = useState<ReportDraft>({
    category: 'Braquage',
    description: '',
    location: '',
    attachments: [],
    anonymous: false,
    contactName: '',
    contactPhone: '',
  });

  const wsRef = useRef<WebSocket | null>(null);
  const authTokenRef = useRef<string | null>(authToken);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadedRef = useRef(false);

  const [supabaseReady, setSupabaseReady] = useState(false);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [pushToast, setPushToast] = useState<InAppPushToast | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const unsub = subscribeInAppPushToasts((toast) => {
      setPushToast(toast);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setPushToast((curr) => (curr?.id === toast.id ? null : curr));
      }, 4500);
    });
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
    };
  }, []);

  const openQuickGuide = () => setQuickGuideOpen(true);
  const closeQuickGuide = () => {
    setQuickGuideOpen(false);
    try {
      window.localStorage.setItem(QUICK_GUIDE_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (screen === 'dashboard' && authToken) {
      try {
        if (!window.localStorage.getItem(QUICK_GUIDE_SEEN_KEY)) {
          const timer = window.setTimeout(() => setQuickGuideOpen(true), 350);
          return () => window.clearTimeout(timer);
        }
      } catch {
        // Ignore storage errors
      }
    }
  }, [screen, authToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    authTokenRef.current = authToken;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify(authToken ? { type: 'auth', token: authToken } : { type: 'logout' })
      );
    }
  }, [authToken]);

  // Initialize Supabase Auth session listener & OAuth redirect handling
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void initSupabaseClient().then((sb) => {
      if (!active || !sb) return;
      setSupabaseReady(true);

      void sb.auth.getSession().then(({ data }) => {
        if (!active) return;
        const token = data.session?.access_token;
        if (token) {
          setAuthToken(token);
          setScreen((prev) =>
            prev === 'splash' || prev === 'onboarding' || prev === 'login' || prev === 'register'
              ? 'dashboard'
              : prev
          );
        }
      });

      const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        const token = session?.access_token || null;
        setAuthToken(token);
        if (token) {
          setScreen((prev) =>
            prev === 'splash' || prev === 'onboarding' || prev === 'login' || prev === 'register'
              ? 'dashboard'
              : prev
          );
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const refreshPublicFeed = (token: string | null) => {
    pncApi
      .publicFeed(token)
      .then((feed) => {
        setOfficialAlerts(feed.officialAlerts);
        setStations(feed.stations);
        setMapIncidents(feed.mapIncidents);
      })
      .catch(() => {
        // Keep current state on transient network errors
      });
  };

  const refreshCitizenMe = (token: string) => {
    pncApi
      .citizenMe(token)
      .then((me) => {
        const mergedUser = mergeUserProfile(me.user);
        setUser(mergedUser);
        setReports(me.reports);
        if (me.reports.length > 0) {
          setSelectedReportId((prev) =>
            me.reports.some((r) => r.id === prev) ? prev : me.reports[0].id
          );
        }
        setComplaints(me.complaints);
        setNotifications(me.notifications);
        if (!initialNotifLoadedRef.current) {
          knownNotifIdsRef.current = new Set(me.notifications.map((n) => n.id));
          initialNotifLoadedRef.current = true;
        } else {
          const freshUnread = me.notifications.find(
            (n) => !n.read && !knownNotifIdsRef.current.has(n.id)
          );
          me.notifications.forEach((n) => knownNotifIdsRef.current.add(n.id));
          if (freshUnread) {
            dispatchPersonalizedPushNotification({
              title: freshUnread.title,
              body: freshUnread.body,
              targetScreen: freshUnread.targetScreen,
            });
          }
        }
        setChatMessages(me.chatMessages);
        setReportDraft((prev) => ({
          ...prev,
          location: prev.location || mergedUser.commune,
          anonymous: mergedUser.defaultAnonymous,
          contactName: mergedUser.fullName,
          contactPhone: mergedUser.phone ? `+243 ${mergedUser.phone}` : '',
        }));
      })
      .catch(() => {
        setAuthToken(null);
        setUser(EMPTY_USER);
      });
  };

  // Public feed sync (official alerts, stations, public map incidents)
  useEffect(() => {
    refreshPublicFeed(authToken);
  }, [authToken]);

  // Supabase Realtime subscription across shared Command Center <-> Citizen tables
  useEffect(() => {
    if (!supabaseReady) return;
    const sb = getSupabaseClientSync();
    if (!sb) return;

    const channel = sb
      .channel('pnc-citizen-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_official_alerts' }, () => {
        refreshPublicFeed(authTokenRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_facilities' }, () => {
        refreshPublicFeed(authTokenRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_reports' }, () => {
        refreshPublicFeed(authTokenRef.current);
        if (authTokenRef.current) refreshCitizenMe(authTokenRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_complaints' }, () => {
        if (authTokenRef.current) refreshCitizenMe(authTokenRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_chat_messages' }, () => {
        if (authTokenRef.current) refreshCitizenMe(authTokenRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pnc_notifications' }, () => {
        if (authTokenRef.current) refreshCitizenMe(authTokenRef.current);
      })
      .subscribe();

    return () => {
      void sb.removeChannel(channel);
    };
  }, [supabaseReady]);

  // Authenticated citizen personal state sync
  useEffect(() => {
    if (!authToken) {
      setReports([]);
      setComplaints([]);
      setNotifications([]);
      setChatMessages([]);
      setSelectedReportId('');
      knownNotifIdsRef.current = new Set();
      initialNotifLoadedRef.current = false;
      return;
    }

    refreshCitizenMe(authToken);
  }, [authToken]);

  // Real-time WebSocket connection for Command Center -> Citizen updates
  useEffect(() => {
    let active = true;
    let reconnectTimer: number | undefined;

    const connectWs = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (authTokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: authTokenRef.current }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data as string) as { event: string; payload: unknown };
          if (parsed.event === 'report:created') {
            const incoming = parsed.payload as IncidentReport;
            setReports((prev) =>
              prev.some((r) => r.id === incoming.id) ? prev : [incoming, ...prev]
            );
          } else if (parsed.event === 'report:updated') {
            const updated = parsed.payload as IncidentReport;
            setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          } else if (parsed.event === 'complaint:created') {
            const c = parsed.payload as Complaint;
            setComplaints((prev) => (prev.some((item) => item.id === c.id) ? prev : [c, ...prev]));
          } else if (parsed.event === 'complaint:updated') {
            const c = parsed.payload as Complaint;
            setComplaints((prev) => prev.map((item) => (item.id === c.id ? c : item)));
          } else if (parsed.event === 'alert:created') {
            const al = parsed.payload as OfficialAlert;
            setOfficialAlerts((prev) =>
              prev.some((a) => a.id === al.id) ? prev : [al, ...prev]
            );
            dispatchPersonalizedPushNotification({
              title: al.title,
              body: al.summary,
              targetScreen: 'official-alerts',
            });
          } else if (parsed.event === 'alert:deleted') {
            const { id } = parsed.payload as { id: string };
            setOfficialAlerts((prev) => prev.filter((a) => a.id !== id));
          } else if (parsed.event === 'station:updated') {
            const list = parsed.payload as PoliceStation[];
            setStations((prev) =>
              list.map((s) => ({
                ...s,
                isFavorite: prev.find((p) => p.id === s.id)?.isFavorite ?? false,
              }))
            );
          } else if (parsed.event === 'map:incident') {
            const pin = parsed.payload as PublicMapIncident;
            setMapIncidents((prev) =>
              prev.some((p) => p.id === pin.id)
                ? prev.map((p) => (p.id === pin.id ? pin : p))
                : [pin, ...prev]
            );
          } else if (parsed.event === 'chat:message') {
            const msg = parsed.payload as ChatMessage;
            setChatMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
            );
          } else if (parsed.event === 'notification:created') {
            const n = parsed.payload as AppNotification;
            const isNew = !knownNotifIdsRef.current.has(n.id);
            knownNotifIdsRef.current.add(n.id);
            setNotifications((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev]));
            if (isNew && !n.title.toLowerCase().includes('silencieuse')) {
              dispatchPersonalizedPushNotification({
                title: n.title,
                body: n.body,
                targetScreen: n.targetScreen,
              });
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (active) {
          reconnectTimer = window.setTimeout(connectWs, 3000);
        }
      };
    };

    connectWs();
    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navigate = (next: ScreenId) => {
    if (!authToken && PROTECTED_SCREENS.includes(next)) {
      setScreen('login');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (next !== 'incident-map') {
      setMapFocusDistrict(undefined);
    }
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const resetReportDraft = () => {
    setReportDraft({
      category: 'Braquage',
      description: '',
      location: user.commune || '',
      attachments: [],
      anonymous: user.defaultAnonymous,
      contactName: user.fullName,
      contactPhone: user.phone ? `+243 ${user.phone}` : '',
    });
  };

  const handleSubmitReport = async () => {
    const created = await pncApi.createReport(
      {
        category: reportDraft.category || 'Incident',
        description: reportDraft.description.trim(),
        location: reportDraft.location.trim() || user.commune || 'Kinshasa',
        latitude: reportDraft.latitude,
        longitude: reportDraft.longitude,
        attachments: reportDraft.attachments,
        anonymous: reportDraft.anonymous,
        contactName: reportDraft.contactName,
        contactPhone: reportDraft.contactPhone,
      },
      authToken
    );
    setReports((prev) => (prev.some((r) => r.id === created.id) ? prev : [created, ...prev]));
    setSelectedReportId(created.id);
    resetReportDraft();
    setScreen('live-tracking');
  };

  const handleTriggerSosReport = async (coords?: {
    latitude: number;
    longitude: number;
    address?: string;
  }) => {
    const sosReport = await pncApi.createReport(
      {
        category: 'Urgence SOS',
        description:
          "Déclenchement d'alerte SOS d'urgence transmis au Centre de Commandement PNC.",
        location: coords?.address || user.commune || 'Position GPS',
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        anonymous: false,
        contactName: user.fullName || undefined,
        contactPhone: user.phone ? `+243 ${user.phone}` : undefined,
        attachments: [],
        isSos: true,
      },
      authToken
    );
    setReports((prev) => (prev.some((r) => r.id === sosReport.id) ? prev : [sosReport, ...prev]));
    setSelectedReportId(sosReport.id);
    setScreen('live-tracking');
  };

  const handleTriggerSilentAlert = async (payload: {
    latitude?: number;
    longitude?: number;
    address?: string;
    attachments: MediaAttachment[];
    notifyContacts: string[];
  }): Promise<IncidentReport> => {
    const created = await pncApi.createReport(
      {
        category: 'Alerte silencieuse',
        description: `Alerte silencieuse ("Je suis en danger") envoyée discrètement à la PNC${
          payload.notifyContacts.length > 0
            ? ` et aux proches (${payload.notifyContacts.join(', ')})`
            : ''
        }.`,
        location: payload.address || user.commune || 'Position GPS',
        latitude: payload.latitude,
        longitude: payload.longitude,
        anonymous: false,
        contactName: user.fullName || undefined,
        contactPhone: user.phone ? `+243 ${user.phone}` : undefined,
        attachments: payload.attachments,
        isSos: true,
        silentAlert: true,
        notifyContacts: payload.notifyContacts,
      },
      authToken
    );
    setReports((prev) => (prev.some((r) => r.id === created.id) ? prev : [created, ...prev]));
    setSelectedReportId(created.id);
    return created;
  };

  const handleSubmitComplaint = async (
    data: Omit<Complaint, 'id' | 'reference' | 'date' | 'status' | 'assignedStation'>
  ) => {
    if (!authToken) {
      navigate('login');
      return;
    }
    const created = await pncApi.createComplaint(data, authToken);
    setComplaints((prev) => (prev.some((c) => c.id === created.id) ? prev : [created, ...prev]));
    navigate('complaints-history');
  };

  const handleToggleFavoriteStation = async (stationId: string) => {
    if (!authToken) {
      navigate('login');
      return;
    }
    try {
      const res = await pncApi.toggleFavoriteStation(stationId, authToken);
      setStations((prev) =>
        prev.map((s) => (s.id === stationId ? { ...s, isFavorite: res.isFavorite } : s))
      );
    } catch {
      // Ignore transient error
    }
  };

  const handleSendChat = async (text: string, reportId?: string) => {
    if (!authToken) {
      navigate('login');
      return;
    }
    const msg = await pncApi.sendChatMessage({ text, reportId }, authToken);
    setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
  };

  const handleSaveProfile = async (patch: Partial<UserProfile>) => {
    if (!authToken) return;
    const res = await pncApi.updateProfile(patch, authToken);
    saveExtendedProfile(res.user.id || res.user.phone || res.user.email, patch);
    setUser((prev) => mergeUserProfile(res.user, { ...prev, ...patch }));
  };

  /* -------------------- Pre-auth & Standalone Screens -------------------- */
  if (screen === 'splash') {
    return <SplashScreen onContinue={() => navigate('onboarding')} />;
  }

  if (screen === 'onboarding') {
    return <OnboardingScreen onFinish={() => navigate('login')} />;
  }

  if (screen === 'login') {
    return (
      <LoginScreen
        supabaseEnabled={supabaseReady}
        onAuthenticated={(token, loggedUser) => {
          setAuthToken(token);
          const merged = mergeUserProfile(loggedUser);
          setUser(merged);
          setScreen('dashboard');
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onGoToRegister={() => navigate('register')}
      />
    );
  }

  if (screen === 'register') {
    return (
      <RegisterScreen
        supabaseEnabled={supabaseReady}
        onAuthenticated={(token, registeredUser) => {
          setAuthToken(token);
          const storageKey = registeredUser.id || registeredUser.phone || registeredUser.email;
          clearExtendedProfile(storageKey);
          const cleanUser: UserProfile = {
            ...EMPTY_USER,
            ...registeredUser,
            profileCompleted: false,
            citizenCardId: '',
          };
          setUser(cleanUser);
          setScreen('dashboard');
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onGoToLogin={() => navigate('login')}
      />
    );
  }

  if (screen === 'sos-alert') {
    return (
      <SosAlertScreen
        user={user}
        onCancel={() => navigate(authToken ? 'dashboard' : 'login')}
        onTriggerEmergencyReport={handleTriggerSosReport}
      />
    );
  }

  if (screen === 'silent-alert') {
    return (
      <SilentAlertScreen
        user={user}
        reports={reports}
        onRefreshStatus={() => {
          if (authToken) refreshCitizenMe(authToken);
        }}
        onCancel={() => navigate(authToken ? 'dashboard' : 'login')}
        onTriggerSilentAlert={handleTriggerSilentAlert}
      />
    );
  }

  const activeReport = reports.find((r) => r.id === selectedReportId) || reports[0];

  const screensWithBottomNav: ScreenId[] = [
    'dashboard',
    'my-alerts',
    'official-alerts',
    'complaints-history',
    'prevention-center',
    'emergency-directory',
    'profile',
    'settings',
    'citizen-card',
    'digital-vault',
    'offline-mode',
    'notifications',
    'notification-settings',
  ];

  return (
    <>
      <AppShell
        currentScreen={screen}
        onNavigate={navigate}
        showBottomNav={screensWithBottomNav.includes(screen)}
        unreadNotifications={unreadCount}
      >
        {screen === 'dashboard' && (
          <DashboardScreen
            user={user}
            officialAlerts={officialAlerts}
            userReports={reports}
            unreadNotifications={unreadCount}
            onNavigate={navigate}
            onOpenQuickGuide={openQuickGuide}
            onSelectReport={(reportId) => {
              setSelectedReportId(reportId);
              navigate('live-tracking');
            }}
          />
        )}

      {screen === 'official-alerts' && (
        <OfficialAlertsScreen
          alerts={officialAlerts}
          onBack={() => navigate('dashboard')}
          onNavigate={navigate}
        />
      )}

      {screen === 'incident-map' && (
        <IncidentMapScreen
          incidents={mapIncidents}
          stations={stations}
          onBack={() => navigate('dashboard')}
          initialFocusDistrict={mapFocusDistrict}
        />
      )}

      {screen === 'police-stations' && (
        <PoliceStationsScreen
          stations={stations}
          onToggleFavorite={(id) => {
            void handleToggleFavoriteStation(id);
          }}
          onBack={() => navigate('dashboard')}
          onViewMap={(commune) => {
            setMapFocusDistrict(commune);
            navigate('incident-map');
          }}
        />
      )}

      {screen === 'report-step1' && (
        <ReportStep1Screen
          draft={reportDraft}
          onUpdate={(patch) => setReportDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => navigate('dashboard')}
          onNext={() => navigate('report-step2')}
        />
      )}

      {screen === 'report-step2' && (
        <ReportStep2Screen
          draft={reportDraft}
          onUpdate={(patch) => setReportDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => navigate('report-step1')}
          onNext={() => navigate('report-step3')}
        />
      )}

      {screen === 'report-step3' && (
        <ReportStep3Screen
          draft={reportDraft}
          onUpdate={(patch) => setReportDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => navigate('report-step2')}
          onSubmit={handleSubmitReport}
        />
      )}

      {screen === 'my-alerts' && (
        <MyAlertsScreen
          reports={reports}
          onBack={() => navigate('dashboard')}
          onSelectReport={(id) => {
            setSelectedReportId(id);
            navigate('live-tracking');
          }}
          onNewReport={() => {
            resetReportDraft();
            navigate('report-step1');
          }}
        />
      )}

      {screen === 'live-tracking' && activeReport && (
        <LiveTrackingScreen
          report={activeReport}
          onBack={() => navigate('my-alerts')}
          onContactDispatch={() => navigate('dispatch-chat')}
        />
      )}

      {screen === 'file-complaint' && (
        <FileComplaintScreen
          onBack={() => navigate('dashboard')}
          onSubmitComplaint={(data) => {
            void handleSubmitComplaint(data);
          }}
        />
      )}

      {screen === 'complaints-history' && (
        <ComplaintsHistoryScreen
          complaints={complaints}
          onBack={() => navigate('dashboard')}
          onNewComplaint={() => navigate('file-complaint')}
        />
      )}

      {screen === 'doc-verification' && (
        <DocVerificationScreen onBack={() => navigate('dashboard')} />
      )}

      {screen === 'prevention-center' && (
        <PreventionCenterScreen
          onBack={() => navigate('dashboard')}
          onOpenQuickGuide={openQuickGuide}
        />
      )}

      {screen === 'emergency-directory' && (
        <EmergencyDirectoryScreen onBack={() => navigate('dashboard')} />
      )}

      {screen === 'dispatch-chat' && (
        <DispatchChatScreen
          messages={chatMessages}
          onSendMessage={(text) => handleSendChat(text, activeReport?.id)}
          onBack={() => navigate(activeReport ? 'live-tracking' : 'dashboard')}
        />
      )}

      {screen === 'notifications' && (
        <NotificationsScreen
          notifications={notifications}
          onMarkAllRead={() => {
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            if (authToken) void pncApi.markAllNotificationsRead(authToken);
          }}
          onSelectNotification={(n) => {
            setNotifications((prev) =>
              prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
            );
            if (authToken) void pncApi.markNotificationRead(n.id, authToken);
            if (n.targetScreen) {
              navigate(n.targetScreen);
            }
          }}
          onOpenSoundSettings={() => navigate('notification-settings')}
          onBack={() => navigate('dashboard')}
        />
      )}

      {screen === 'notification-settings' && (
        <NotificationSettingsScreen onBack={() => navigate('settings')} />
      )}

      {screen === 'complete-profile' && (
        <CompleteProfileScreen
          user={user}
          onSaveProfile={handleSaveProfile}
          onDone={() => navigate('citizen-card')}
          onSkipToDashboard={() => navigate('dashboard')}
        />
      )}

      {screen === 'citizen-card' && (
        <CitizenCardGoldScreen
          user={user}
          onEditProfile={() => navigate('complete-profile')}
          onGoToAccount={() => navigate('profile')}
          onGoToDashboard={() => navigate('dashboard')}
          onBack={() => navigate('profile')}
        />
      )}

      {screen === 'digital-vault' && (
        <DigitalVaultScreen
          user={user}
          onNavigate={navigate}
          onBack={() => navigate('profile')}
        />
      )}

      {screen === 'offline-mode' && (
        <OfflineModeScreen
          onNavigate={navigate}
          onBack={() => navigate('profile')}
        />
      )}

      {screen === 'profile' && (
        <AccountSettingsScreen
          user={user}
          onNavigate={navigate}
          onLogout={() => {
            const sb = getSupabaseClientSync();
            if (sb) {
              void sb.auth.signOut();
            }
            setAuthToken(null);
            setUser(EMPTY_USER);
            setScreen('login');
          }}
          onBack={() => navigate('dashboard')}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          user={user}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onSaveProfile={handleSaveProfile}
          onNavigate={navigate}
          onOpenQuickGuide={openQuickGuide}
          onBack={() => navigate('profile')}
        />
      )}
    </AppShell>

      {pushToast && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md bg-brand-navy text-on-brand-navy rounded-xl shadow-xl border border-white/15 px-4 py-3 flex items-start gap-3">
          <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[18px]">notifications_active</span>
          </span>
          <button
            type="button"
            onClick={() => {
              const target = pushToast.targetScreen as ScreenId | undefined;
              setPushToast(null);
              if (target) navigate(target);
            }}
            className="flex-1 min-w-0 text-left"
          >
            <p className="font-headline text-xs font-bold truncate">{pushToast.title}</p>
            <p className="text-[11px] text-light-inverse-primary line-clamp-2 mt-0.5">
              {pushToast.body}
            </p>
          </button>
          <button
            type="button"
            aria-label="Fermer"
            onClick={() => setPushToast(null)}
            className="text-light-inverse-primary hover:text-white shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      <QuickGuideModal open={quickGuideOpen} onClose={closeQuickGuide} />
    </>
  );
}
