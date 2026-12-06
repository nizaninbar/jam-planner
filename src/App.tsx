import { useCallback, useEffect, useRef, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { BandLinks } from './components/BandLinks';
import { Calendar } from './components/Calendar';
import { DayEditorModal } from './components/DayEditorModal';
import { CalendarSkeleton } from './components/CalendarSkeleton';
import { MembersAdminView } from './components/MembersAdminView';
import { NavTabs, type Section } from './components/NavTabs';
import { useHistoryNav } from './hooks/useHistoryNav';
import { NoAccessScreen } from './components/NoAccessScreen';
import { Toast } from './components/Toast';
import { UpcomingView } from './components/UpcomingView';
import { PlaylistDetail } from './components/PlaylistDetail';
import { PlaylistsView } from './components/PlaylistsView';
import { SongDetail } from './components/SongDetail';
import { SongsView } from './components/SongsView';
import {
  attachGoogle,
  attachPassword,
  claimInvite,
  clearPendingInvite,
  getPendingInvite,
  savePendingInvite,
  getMyAccounts,
  getLoginMethods,
  hasSession,
  type LoginMethods,
  signInWithGoogle,
  signInWithPassword,
  signOut,
  takeInviteToken,
  takeOAuthError,
} from './data/authService';
import {
  createEvent,
  createPlaylist,
  deleteEvent,
  getBand,
  setEventPlaylist,
  setEventReminder,
  setEventTime,
  updateEventDetails,
  setMemberAvailability,
} from './data/bandService';
import type { Account, AvailabilityStatus, Band, EventType } from './types/band';
import { getMemberStatus, toIsoDate } from './utils/calendar';
import { remindAtAfterTimeChange } from './utils/events';
import { newId } from './utils/id';
import { canEditAvailability, canEditContent, canManageAccess } from './utils/permissions';

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

type View = { section: Section; playlistId?: string; songId?: string; fromPlaylistId?: string };

type AuthState =
  | { status: 'loading' }
  | { status: 'none'; message: string | null; signedIn: boolean; pendingInvite: boolean }
  | { status: 'ready'; account: Account; accounts: Account[]; methods: LoginMethods };

interface Session {
  auth: AuthState;
  band?: Band;
}

const BAND_KEY = 'jam-planner.band';

function rememberedBandId(): string | null {
  try {
    return localStorage.getItem(BAND_KEY);
  } catch {
    return null;
  }
}

function rememberBandId(bandId: string) {
  try {
    localStorage.setItem(BAND_KEY, bandId);
  } catch {
    // Blocked storage only costs us the remembered choice.
  }
}

// Claims an invite from the URL (if any), then resolves who the user is and loads their band: the band
// the invite just added, else the last one used on this device, else the first.
// An invite opened with no session is parked until the user either signs in (it is then added to their
// existing account, so all their bands show up) or explicitly continues as a new user (`asNewUser`).
async function loadSession(
  oauthError: string | null,
  urlToken: string | null,
  asNewUser = false,
): Promise<Session> {
  let message = oauthError;
  let knownBandIds: string[] = [];
  const inviteToken = urlToken ?? getPendingInvite();
  if (inviteToken) {
    const signedIn = await hasSession();
    if (!signedIn && !asNewUser) {
      savePendingInvite(inviteToken);
      return { auth: { status: 'none', message, signedIn: false, pendingInvite: true } };
    }
    clearPendingInvite();
    try {
      knownBandIds = signedIn ? (await getMyAccounts()).map((a) => a.bandId) : [];
      await claimInvite(inviteToken);
    } catch (err) {
      message = `ההזמנה לא נקלטה: ${(err as Error).message}`;
    }
  }
  if (!(await hasSession())) {
    return { auth: { status: 'none', message, signedIn: false, pendingInvite: false } };
  }
  const accounts = await getMyAccounts();
  if (accounts.length === 0) {
    return { auth: { status: 'none', message, signedIn: true, pendingInvite: false } };
  }
  const remembered = rememberedBandId();
  const account =
    accounts.find((a) => inviteToken && !knownBandIds.includes(a.bandId)) ??
    accounts.find((a) => a.bandId === remembered) ??
    accounts[0];
  rememberBandId(account.bandId);
  const [band, methods] = await Promise.all([getBand(account.bandId), getLoginMethods()]);
  return { auth: { status: 'ready', account, accounts, methods }, band };
}

// Applies an availability change locally (absence of a record means available).
function patchAvailability(band: Band, memberId: string, date: string, status: AvailabilityStatus): Band {
  const others = band.availability.filter((a) => !(a.memberId === memberId && a.date === date));
  return { ...band, availability: status === 'available' ? others : [...others, { memberId, date, status }] };
}

// Module-level so React StrictMode's double effect doesn't consume the invite token twice.
let bootstrap: Promise<Session> | null = null;

function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [band, setBand] = useState<Band | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingMemberIds, setPendingMemberIds] = useState<ReadonlySet<string>>(new Set());
  const dismissToast = useCallback(() => setToast(null), []);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [view, setView] = useState<View>({ section: 'calendar' });
  const wantedBandId = useRef<string | null>(null);

  useEffect(() => {
    bootstrap ??= loadSession(takeOAuthError(), takeInviteToken());
    bootstrap
      .then((session) => {
        setAuth(session.auth);
        setBand(session.band ?? null);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const handleGoogle = (action: () => Promise<void>) => {
    action().catch((err: Error) => setToast(err.message));
  };

  const reloadSession = (asNewUser = false) => {
    setAuth({ status: 'loading' });
    loadSession(null, null, asNewUser)
      .then((session) => {
        setAuth(session.auth);
        setBand(session.band ?? null);
      })
      .catch((err: Error) => setError(err.message));
  };

  const handleSwitchBand = (bandId: string) => {
    if (auth.status !== 'ready' || bandId === auth.account.bandId) {
      return;
    }
    const account = auth.accounts.find((a) => a.bandId === bandId);
    if (!account) {
      return;
    }
    rememberBandId(bandId);
    wantedBandId.current = bandId;
    setBand(null);
    setSelectedDate(null);
    setView({ section: 'calendar' });
    setAuth({ ...auth, account });
    getBand(bandId)
      .then((loaded) => {
        if (wantedBandId.current === bandId) {
          setBand(loaded);
        }
      })
      .catch((err: Error) => setError(err.message));
  };

  const handleSignOut = () => {
    signOut()
      .then(() => {
        setBand(null);
        setView({ section: 'calendar' });
        setAuth({ status: 'none', message: null, signedIn: false, pendingInvite: false });
      })
      .catch((err: Error) => setToast(err.message));
  };

  const ready = auth.status === 'ready' && band !== null;
  const selectedIso = selectedDate ? toIsoDate(selectedDate) : null;

  // Phone back gesture steps through in-app views and the open day instead of closing the app.
  useHistoryNav(
    { view, date: selectedIso },
    (nav) => {
      setView(nav.view);
      setSelectedDate(nav.date ? parseIsoDate(nav.date) : null);
    },
    ready,
  );

  if (error) {
    return <div className="loading">שגיאה בטעינת הנתונים: {error}</div>;
  }

  if (auth.status === 'loading') {
    return <CalendarSkeleton />;
  }

  if (auth.status === 'none') {
    return (
      <NoAccessScreen
        message={auth.message}
        signedIn={auth.signedIn}
        pendingInvite={auth.pendingInvite}
        onContinueAsNew={() => reloadSession(true)}
        onGoogleSignIn={() => handleGoogle(signInWithGoogle)}
        onPasswordSignIn={signInWithPassword}
        onSignedIn={() => reloadSession()}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!band) {
    return <CalendarSkeleton />;
  }

  const { account } = auth;
  const editContent = canEditContent(account);

  const handleToggle = (memberId: string, nextStatus: AvailabilityStatus) => {
    if (!selectedDate || !canEditAvailability(account, memberId)) {
      return;
    }
    const date = toIsoDate(selectedDate);
    const previousStatus = getMemberStatus(band.availability, memberId, selectedDate);
    setBand((current) => current && patchAvailability(current, memberId, date, nextStatus));
    setPendingMemberIds((ids) => new Set(ids).add(memberId));
    setMemberAvailability(band.id, memberId, date, nextStatus)
      .then(setBand)
      .catch((err: Error) => {
        setBand((current) => current && patchAvailability(current, memberId, date, previousStatus));
        setToast(err.message);
      })
      .finally(() =>
        setPendingMemberIds((ids) => {
          const next = new Set(ids);
          next.delete(memberId);
          return next;
        }),
      );
  };

  const handleCreateEvent = (type: EventType, label: string, location?: string, time?: string) => {
    if (!selectedDate) {
      return;
    }
    createEvent(band.id, toIsoDate(selectedDate), type, label, location, time)
      .then(setBand)
      .catch((err: Error) => setToast(err.message));
  };

  const handleDeleteEvent = (eventId: string) => {
    deleteEvent(band.id, eventId)
      .then(setBand)
      .catch((err: Error) => setToast(err.message));
  };

  // Resolves true once saved, false after a failure (already shown in the toast).
  const apply = (next: Promise<Band>): Promise<boolean> =>
    next
      .then((result) => {
        setBand(result);
        return true;
      })
      .catch((err: Error) => {
        setToast(err.message);
        return false;
      });

  const openPlaylist = (playlistId: string) => {
    setSelectedDate(null);
    setView({ section: 'playlists', playlistId });
  };

  const handleCreateEventPlaylist = (eventId: string, name: string) => {
    const playlistId = newId();
    apply(
      createPlaylist(band.id, name, '', playlistId).then(() => setEventPlaylist(band.id, eventId, playlistId)),
    );
  };

  const handleLinkPlaylist = (playlistId: string, eventId: string) => {
    apply(setEventPlaylist(band.id, eventId, playlistId));
  };

  return (
    <div className="app-shell">
      <AppHeader
        bandId={band.id}
        bandName={band.name}
        bands={auth.accounts.map((a) => ({ id: a.bandId, name: a.bandName }))}
        onSwitchBand={handleSwitchBand}
        userName={band.members.find((m) => m.id === account.memberId)?.name}
        methods={auth.methods}
        onAttachGoogle={() => handleGoogle(attachGoogle)}
        onAttachPassword={async (username, password) => {
          await attachPassword(username, password);
          setAuth((current) => (current.status === 'ready' ? { ...current, methods: { ...current.methods, password: true } } : current));
        }}
        onSignOut={handleSignOut}
      />
      <BandLinks band={band} canEdit={editContent} apply={apply} />
      <NavTabs
        active={view.section}
        showAdmin={canManageAccess(account)}
        onSelect={(section) => setView({ section })}
      />
      {view.section === 'calendar' && <Calendar band={band} onDayClick={setSelectedDate} />}
      {view.section === 'upcoming' && (
        <UpcomingView
          band={band}
          onOpenDay={(date) => {
            setView({ section: 'calendar' });
            setSelectedDate(parseIsoDate(date));
          }}
        />
      )}
      {view.section === 'admin' && canManageAccess(account) && <MembersAdminView band={band} />}
      {view.section === 'playlists' &&
        (view.songId ? (
          // No key: SongDetail must survive prev/next so full-screen mode stays on; it resets itself per song.
          <SongDetail
            band={band}
            songId={view.songId}
            apply={apply}
            canEdit={editContent}
            memberId={account.memberId}
            playlist={band.playlists.find((p) => p.id === view.fromPlaylistId)}
            onSelectSong={(songId) => setView({ ...view, songId })}
            onOpenPlaylist={openPlaylist}
            onBack={() => setView({ section: 'playlists', playlistId: view.fromPlaylistId })}
          />
        ) : view.playlistId ? (
          <PlaylistDetail
            band={band}
            playlistId={view.playlistId}
            apply={apply}
            canEdit={editContent}
            onOpenSong={(songId) =>
              setView({ section: 'playlists', songId, fromPlaylistId: view.playlistId })
            }
            onBack={() => setView({ section: 'playlists' })}
          />
        ) : (
          <PlaylistsView band={band} apply={apply} canEdit={editContent} onOpenPlaylist={openPlaylist} />
        ))}
      {view.section === 'songs' &&
        (view.songId ? (
          <SongDetail
            band={band}
            songId={view.songId}
            apply={apply}
            canEdit={editContent}
            memberId={account.memberId}
            onOpenPlaylist={openPlaylist}
            onBack={() => setView({ section: 'songs' })}
          />
        ) : (
          <SongsView
            band={band}
            apply={apply}
            canEdit={editContent}
            onOpenSong={(songId) => setView({ section: 'songs', songId })}
          />
        ))}
      {view.section === 'calendar' && selectedDate && (
        <DayEditorModal
          date={selectedDate}
          events={band.events}
          playlists={band.playlists}
          availability={band.availability}
          members={band.members}
          currentMemberId={account.memberId}
          canEditContent={editContent}
          canEditAvailability={(memberId) => canEditAvailability(account, memberId)}
          pendingMemberIds={pendingMemberIds}
          onToggle={handleToggle}
          onCreateEvent={handleCreateEvent}
          onDeleteEvent={handleDeleteEvent}
          onOpenPlaylist={openPlaylist}
          onCreateEventPlaylist={handleCreateEventPlaylist}
          onLinkPlaylist={handleLinkPlaylist}
          onSetTime={(eventId, time) => {
            const event = band.events.find((e) => e.id === eventId);
            apply(setEventTime(band.id, eventId, time, event && remindAtAfterTimeChange(event, time)));
          }}
          onUpdateEvent={(eventId, type, label, location) =>
            apply(updateEventDetails(band.id, eventId, type, label, location))
          }
          onSetReminder={(eventId, remindAt) => apply(setEventReminder(band.id, eventId, remindAt))}
          onClose={() => setSelectedDate(null)}
        />
      )}
      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
