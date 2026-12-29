import type { PublicPlayerState } from '@thc-u-know/shared';

type Props = {
  players: PublicPlayerState[];
  currentPlayerId: string;
  localPlayerId: string;
  roundComplete: boolean;
};

export function PlayerRail({ players, currentPlayerId, localPlayerId, roundComplete }: Props) {
  return (
    <aside className={`player-rail${players.length >= 6 ? ' is-crowded' : ''}`} aria-label="Players">
      {players.map((player, idx) => {
        const isLocal = player.id === localPlayerId;
        const isCurrent = !roundComplete && player.id === currentPlayerId;
        const initial = player.name.trim().slice(0, 1).toUpperCase() || '?';

        return (
          <div
            key={player.id}
            className={`player-pill ${isCurrent ? 'active' : ''}${isLocal ? ' is-local' : ''}${player.connected ? '' : ' is-disconnected'}`}
            data-player-id={player.id}
            data-score={player.score}
            data-connected={String(player.connected)}
            data-local={String(isLocal)}
            data-current-turn={String(isCurrent)}
          >
            <div className="player-badges">
              {isLocal && <span>You</span>}
              {player.host && <span>Host</span>}
              {isCurrent && <span className="badge-turn">Turn</span>}
              {!player.connected && <span className="badge-offline">Offline</span>}
            </div>
            <div className="player-identity">
              <span className={`seat-avatar seat-${idx % 6}`} aria-hidden="true">{initial}</span>
              <div className="player-meta">
                <span className="player-name">{player.name}</span>
                <small>{player.connected ? `${player.score} pts` : `Disconnected · ${player.score} pts`}</small>
              </div>
              <strong className="player-card-count">{player.cardCount} card{player.cardCount === 1 ? '' : 's'}</strong>
            </div>
            {player.calledThcUKnow && <em className="called-badge">THC U Know!</em>}
          </div>
        );
      })}
    </aside>
  );
}
