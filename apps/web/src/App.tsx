import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import type { GameMode, Player, PrivatePlayerState, PublicGameState } from '@thc-u-know/shared';
import { Events } from '@thc-u-know/shared';
import { GameTable } from './components/GameTable';
import { InvitePanel } from './components/InvitePanel';
import { socket } from './realtime/socket';

type PublicSession = {
  code: string;
  hostId: string;
  players: Player[];
  started: boolean;
  settings?: {
    mode: GameMode;
    maxPlayers: number;
    startingHandSize: number;
    stacking: boolean;
    jumpIn: boolean;
    targetScore: number;
    thcUKnowPenaltyCards: number;
  };
};

type SocketErrorPayload = {
  message?: string;
};

const savedSessionKey = 'thc-u-know-session';
const logoPath = 'assets/logos/thc-u-know-logo.svg?v=20261226';

type SavedSession = {
  code: string;
  playerId: string;
  name: string;
  resumeToken: string;
};

function readSavedSession(): SavedSession | null {
  try {
    const raw = window.localStorage.getItem(savedSessionKey);
    return raw ? (JSON.parse(raw) as SavedSession) : null;
  } catch {
    return null;
  }
}

function savePlayerSession(code: string, player: Player, resumeToken: string) {
  window.localStorage.setItem(
    savedSessionKey,
    JSON.stringify({ code, playerId: player.id, name: player.name, resumeToken })
  );
}

export function App() {
  const joinCode = useMemo(() => new URLSearchParams(window.location.search).get('join') ?? '', []);
  const savedSession = useMemo(readSavedSession, []);
  const [name, setName] = useState(savedSession?.name ?? '');
  const [code, setCode] = useState(joinCode || savedSession?.code || '');
  const [mode, setMode] = useState<GameMode>('classic');
  const [player, setPlayer] = useState<Player | null>(null);
  const [session, setSession] = useState<PublicSession | null>(null);
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(socket.connected);
  const [connectionFailed, setConnectionFailed] = useState(false);

  function requestSavedRejoin() {
    const saved = readSavedSession();
    if (!saved?.code || !saved.playerId || !saved.resumeToken || joinCode) return;
    socket.emit(Events.SESSION_REJOIN, {
      code: saved.code,
      playerId: saved.playerId,
      resumeToken: saved.resumeToken
    });
  }

  useEffect(() => {
    function onConnect() {
      setSocketConnected(true);
      setConnectionFailed(false);
      requestSavedRejoin();
    }

    function onDisconnect() {
      setSocketConnected(false);
    }

    function onConnectError() {
      setSocketConnected(false);
      setConnectionFailed(true);
    }

    function onJoined(payload: { session: PublicSession; player: Player; resumeToken?: string }) {
      setPlayer(payload.player);
      setSession(payload.session);
      if (payload.resumeToken) savePlayerSession(payload.session.code, payload.player, payload.resumeToken);
      setError(null);
    }

    socket.on(Events.SESSION_CREATED, onJoined);
    socket.on(Events.SESSION_JOINED, onJoined);
    socket.on(Events.SESSION_UPDATE, setSession);
    socket.on(Events.GAME_STARTED, setSession);
    socket.on(Events.GAME_PUBLIC_STATE, setPublicState);
    socket.on(Events.GAME_PRIVATE_STATE, setPrivateState);
    socket.on(Events.ERROR, (payload: SocketErrorPayload) => setError(payload.message ?? 'Something went wrong'));
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);

    if (socket.connected) requestSavedRejoin();

    return () => {
      socket.off(Events.SESSION_CREATED, onJoined);
      socket.off(Events.SESSION_JOINED, onJoined);
      socket.off(Events.SESSION_UPDATE);
      socket.off(Events.GAME_STARTED);
      socket.off(Events.GAME_PUBLIC_STATE);
      socket.off(Events.GAME_PRIVATE_STATE);
      socket.off(Events.ERROR);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
    };
  }, []);

  function hostGame() {
    const playerName = name.trim();
    if (!playerName || !socketConnected) return;
    setError(null);
    socket.emit(Events.SESSION_CREATE, {
      playerName,
      settings: {
        mode,
        startingHandSize: mode === 'fast-sesh' ? 5 : 7,
        stacking: mode === 'no-mercy',
        jumpIn: false,
        targetScore: 500,
        thcUKnowPenaltyCards: 2
      }
    });
  }

  function joinGame() {
    const playerName = name.trim();
    const sessionCode = code.trim().toUpperCase();
    if (!playerName || !sessionCode || !socketConnected) return;
    const saved = readSavedSession();
    setError(null);
    setCode(sessionCode);
    socket.emit(Events.SESSION_JOIN, {
      code: sessionCode,
      playerName,
      playerId: saved?.code === sessionCode ? saved.playerId : undefined,
      resumeToken: saved?.code === sessionCode ? saved.resumeToken : undefined
    });
  }

  function startGame() {
    if (!session || !player) return;
    socket.emit(Events.GAME_START, { code: session.code, playerId: player.id });
  }

  function kick(targetPlayerId: string) {
    if (!session || !player) return;
    socket.emit(Events.SESSION_KICK_PLAYER, { code: session.code, hostId: player.id, targetPlayerId });
  }

  function clearSavedSession() {
    window.localStorage.removeItem(savedSessionKey);
    window.location.reload();
  }

  function onNameChange(event: ChangeEvent<HTMLInputElement>) {
    setName(event.target.value);
    if (error) setError(null);
  }

  function onModeChange(event: ChangeEvent<HTMLSelectElement>) {
    setMode(event.target.value as GameMode);
  }

  function onCodeChange(event: ChangeEvent<HTMLInputElement>) {
    setCode(event.target.value.toUpperCase().replace(/\s+/g, ''));
    if (error) setError(null);
  }

  if (player && session && publicState && privateState) {
    return (
      <GameTable
        playerId={player.id}
        publicState={publicState}
        privateState={privateState}
        socketConnected={socketConnected}
      />
    );
  }

  const isHost = Boolean(player && session?.hostId === player.id);
  const disconnectedPlayers = session?.players.filter(item => !item.connected) ?? [];
  const canStartLobby = Boolean(session && isHost && session.players.length >= 2 && disconnectedPlayers.length === 0);
  const connectionCopy = socketConnected
    ? 'Multiplayer server connected.'
    : connectionFailed
      ? 'Multiplayer server unavailable. Reconnect is required before hosting or joining.'
      : 'Connecting to multiplayer server…';
  const connectionState = socketConnected ? 'connected' : connectionFailed ? 'error' : 'connecting';
  const modeLabel = (value: GameMode) => {
    if (value === 'fast-sesh') return 'Fast Sesh';
    if (value === 'no-mercy') return 'No Mercy';
    if (value === 'party') return 'Party';
    return 'Classic';
  };

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-lockup">
          <img className="hero-logo" src={logoPath} alt="THC U Know emblem" />
          <div className="hero-copy">
            <p className="eyebrow">DTF Game Hub · 2–8 Players</p>
            <h1>THC U Know</h1>
            <p className="hero-subtitle">Host a private Smoke Circle, share the room code, and play original cannabis-parody card rules.</p>
          </div>
        </div>
        <p className={`connection-status is-${connectionState}`} data-state={connectionState} role="status" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          {connectionCopy}
        </p>
      </header>

      {error && <div className="error-box" role="alert" aria-live="assertive">{error}</div>}
      {connectionFailed && (
        <div className="error-box" role="alert">
          Multiplayer server unavailable. The game server is not connected.
        </div>
      )}

      {!session && (
        <section className="panel start-panel" aria-labelledby="session-start-heading">
          <div className="panel-heading">
            <h2 id="session-start-heading">Start or join a Smoke Circle</h2>
            <p className="panel-subtitle">Pick your seat name, then host a new table or jump into a friend&apos;s room.</p>
          </div>
          <div className="start-fields">
            <label>
              Player name
              <input
                value={name}
                onChange={onNameChange}
                placeholder="Enter your name"
                autoComplete="nickname"
                maxLength={32}
              />
            </label>
            <label>
              Game mode
              <select value={mode} onChange={onModeChange}>
                <option value="classic">Classic Mode · 7 cards</option>
                <option value="party">Party Mode · Chaos deck</option>
                <option value="fast-sesh">Fast Sesh · 5 cards</option>
                <option value="no-mercy">No Mercy · Draw stacking</option>
              </select>
            </label>
          </div>
          <button className="btn-primary btn-block" type="button" disabled={!name.trim() || !socketConnected} onClick={hostGame}>
            Host Smoke Circle
          </button>
          <div className="section-divider" aria-hidden="true"><span>or join with a code</span></div>
          <div className="join-row">
            <label className="join-code-field">
              Session code
              <input
                value={code}
                onChange={onCodeChange}
                placeholder="ABC123"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="session-code-help"
              />
            </label>
            <button className="btn-secondary join-submit" type="button" disabled={!name.trim() || !code.trim() || !socketConnected} onClick={joinGame}>
              Join Smoke Circle
            </button>
          </div>
          <p className="field-help" id="session-code-help">Paste the invite code exactly as shared. Spaces are removed automatically.</p>
          {savedSession && (
            <button className="ghost-button btn-quiet" type="button" onClick={clearSavedSession}>
              Forget Saved Session
            </button>
          )}
        </section>
      )}

      {session && player && (
        <section className="lobby-grid" aria-label={`Smoke Circle ${session.code}`}>
          <InvitePanel code={session.code} />
          <section className="panel room-panel">
            <div className="panel-heading">
              <h2>Smoke Circle</h2>
              {session.settings && (
                <div className="room-meta-pills">
                  <span>{modeLabel(session.settings.mode)}</span>
                  <span>{session.settings.startingHandSize}-card hand</span>
                  <span>Target {session.settings.targetScore}</span>
                </div>
              )}
            </div>
            <p className="room-status" role="status" aria-live="polite">
              {session.players.length} player{session.players.length === 1 ? '' : 's'} in the room. {session.started ? 'Game started.' : isHost ? 'You are the host.' : 'Waiting for the host to start.'}
            </p>
            <ul className="player-list">
              {session.players.map((item, idx) => (
                <li key={item.id} className={!item.connected ? 'is-offline' : ''}>
                  <div className="lobby-player-info">
                    <span className={`seat-avatar seat-${idx % 6}`} aria-hidden="true">
                      {item.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="lobby-player-name">
                      <strong>{item.name}</strong>
                      <span className="lobby-player-tags">
                        {item.host && <em className="tag-host">Host</em>}
                        {item.id === player.id && <em className="tag-you">You</em>}
                        {!item.connected && <em className="tag-offline">Offline</em>}
                      </span>
                    </span>
                  </div>
                  {isHost && item.id !== player.id && !session.started && (
                    <button className="btn-danger" type="button" onClick={() => kick(item.id)} aria-label={`Kick ${item.name} from the Smoke Circle`}>Kick</button>
                  )}
                </li>
              ))}
            </ul>
            <button className="btn-primary btn-block" type="button" disabled={!canStartLobby} onClick={startGame}>
              Start Game
            </button>
            {session.players.length < 2 && <p className="field-help center">Waiting for at least one more player to join.</p>}
            {disconnectedPlayers.length > 0 && (
              <p className="field-help warn center" role="status">
                Waiting for {disconnectedPlayers.map(item => item.name).join(', ')} to reconnect before the host can start.
              </p>
            )}
            {!isHost && !session.started && <p className="field-help center">Only the host can start the game.</p>}
          </section>
        </section>
      )}
    </div>
  );
}
