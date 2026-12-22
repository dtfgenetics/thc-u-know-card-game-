import type { Server, Socket } from 'socket.io';
import { Events, canCallThcUKnow, canStartRound, createGameState, createNextRoundState, drawCards, playCard } from '@thc-u-know/shared';
import type { CardColor, GameSettings } from '@thc-u-know/shared';
import { publicSession } from '../state/store.js';
import type { SessionStore } from '../state/store.js';
import { broadcastGame, broadcastSession } from './broadcast.js';

type SocketPayload = Record<string, unknown> | undefined;

function joinSocketRooms(socket: Socket, code: string, playerId: string): void {
  socket.join(code);
  socket.join(`player:${playerId}`);
  socket.data.sessionCode = code;
  socket.data.playerId = playerId;
}

function emitSocketError(socket: Socket, message = 'Server error while handling game action'): void {
  socket.emit(Events.ERROR, { message });
}

function boundPlayerId(socket: Socket): string {
  return String(socket.data.playerId ?? '');
}

// Serialize room mutations within this Node process. Distributed workers need a shared lock.
const roomActions = new Map<string, Promise<void>>();

function enqueueRoomAction(code: string, action: () => Promise<void> | void): Promise<void> {
  const previous = roomActions.get(code) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(action);
  roomActions.set(code, current);
  return current.finally(() => {
    if (roomActions.get(code) === current) roomActions.delete(code);
  });
}

function safeOn(
  socket: Socket,
  event: string,
  handler: (payload: SocketPayload) => Promise<void> | void
): void {
  socket.on(event, payload => {
    const input = payload as SocketPayload;
    // Join/rejoin target the requested room; other events use the existing binding.
    const code = (event === Events.SESSION_JOIN || event === Events.SESSION_REJOIN)
      ? payloadString(input, 'code').trim().toUpperCase()
      : String(socket.data.sessionCode ?? '').trim().toUpperCase();
    void (code
      ? enqueueRoomAction(code, () => handler(input))
      : Promise.resolve().then(() => handler(input))).catch(error => {
      console.error(`Socket handler failed for ${event}`, error);
      emitSocketError(socket);
    });
  });
}

function payloadString(payload: SocketPayload, key: string, fallback: unknown = ''): string {
  return String(payload?.[key] ?? fallback ?? '');
}

function boundSessionCode(socket: Socket, payload: SocketPayload): string | undefined {
  const bound = String(socket.data.sessionCode ?? '').trim().toUpperCase();
  const requested = payloadString(payload, 'code', bound).trim().toUpperCase();
  if (!bound || requested !== bound) {
    emitSocketError(socket, 'Game action must target your joined Smoke Circle');
    return undefined;
  }
  return bound;
}

function payloadSettings(payload: SocketPayload): Partial<GameSettings> | undefined {
  return payload?.settings && typeof payload.settings === 'object'
    ? (payload.settings as Partial<GameSettings>)
    : undefined;
}

async function emitFullState(io: Server, store: SessionStore, sessionCode: string): Promise<void> {
  const session = await store.getSession(sessionCode);
  if (!session) return;
  broadcastSession(io, session);
  if (session.game) broadcastGame(io, session);
}

export function registerSocketHandlers(io: Server, store: SessionStore): void {
  io.on('connection', socket => {
    safeOn(socket, Events.SESSION_CREATE, async payload => {
      const name = payloadString(payload, 'playerName').trim();
      if (!name) {
        socket.emit(Events.ERROR, { message: 'Player name is required' });
        return;
      }

      const session = await store.createSession(name, payloadSettings(payload));
      const player = session.players[0];
      if (!player) return;
      joinSocketRooms(socket, session.code, player.id);
      socket.emit(Events.SESSION_CREATED, {
        session: publicSession(session),
        player,
        resumeToken: session.resumeTokens[player.id]
      });
      broadcastSession(io, session);
    });

    safeOn(socket, Events.SESSION_JOIN, async payload => {
      const code = payloadString(payload, 'code').trim().toUpperCase();
      const name = payloadString(payload, 'playerName').trim();
      const playerId = payloadString(payload, 'playerId') || undefined;
      const resumeToken = payloadString(payload, 'resumeToken') || undefined;
      const result = await store.joinSession(code, name, playerId, resumeToken);
      if (result.error || !result.session || !result.player) {
        socket.emit(Events.ERROR, { message: result.error ?? 'Unable to join Smoke Circle' });
        return;
      }

      joinSocketRooms(socket, result.session.code, result.player.id);
      socket.emit(Events.SESSION_JOINED, {
        session: publicSession(result.session),
        player: result.player,
        resumeToken: result.resumeToken
      });
      broadcastSession(io, result.session);
      if (result.session.game) broadcastGame(io, result.session);
    });

    safeOn(socket, Events.SESSION_REJOIN, async payload => {
      const code = payloadString(payload, 'code').trim().toUpperCase();
      const playerId = payloadString(payload, 'playerId');
      const resumeToken = payloadString(payload, 'resumeToken');
      const result = await store.rejoinSession(code, playerId, resumeToken);
      if (result.error || !result.session || !result.player) {
        socket.emit(Events.ERROR, { message: result.error ?? 'Unable to reconnect' });
        return;
      }

      joinSocketRooms(socket, result.session.code, result.player.id);
      socket.emit(Events.SESSION_JOINED, {
        session: publicSession(result.session),
        player: result.player,
        resumeToken: result.resumeToken
      });
      await emitFullState(io, store, result.session.code);
    });

    safeOn(socket, Events.SESSION_KICK_PLAYER, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const hostId = boundPlayerId(socket);
      if (!hostId) return emitSocketError(socket, 'Join a Smoke Circle before managing players');
      const targetPlayerId = payloadString(payload, 'targetPlayerId');
      const result = await store.kickPlayer(code, hostId, targetPlayerId);
      if (result.error || !result.session) {
        socket.emit(Events.ERROR, { message: result.error ?? 'Unable to kick player' });
        return;
      }
      io.to(`player:${targetPlayerId}`).emit(Events.ERROR, { message: 'You were removed from the Smoke Circle by the host.' });
      broadcastSession(io, result.session);
      broadcastGame(io, result.session);
    });

    safeOn(socket, Events.GAME_START, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      if (!session) return emitSocketError(socket, 'Smoke Circle not found');
      if (session.game?.started) return emitSocketError(socket, 'Game already started; use rematch after the round ends');
      const start = canStartRound(session.players, session.hostId, playerId);
      if (!start.ok) return emitSocketError(socket, start.reason);

      const game = createGameState({ sessionCode: session.code, players: session.players, settings: session.settings });
      const updated = await store.setGame(code, game);
      if (!updated) return;
      io.to(code).emit(Events.GAME_STARTED, publicSession(updated));
      broadcastSession(io, updated);
      broadcastGame(io, updated);
    });

    safeOn(socket, Events.GAME_REMATCH, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      if (!session?.game) return emitSocketError(socket, 'Game not found');
      if (!session.game.winnerId && !session.game.drawRound) return emitSocketError(socket, 'Round is not over yet');
      const start = canStartRound(session.players, session.hostId, playerId);
      if (!start.ok) return emitSocketError(socket, start.reason);

      const game = session.game.matchWinnerId
        ? createGameState({ sessionCode: session.code, players: session.players.map(player => ({ ...player, calledThcUKnow: false })), settings: session.settings })
        : createNextRoundState(session.game);
      const updated = await store.saveSession({ ...session, players: game.players, game });
      io.to(code).emit(Events.GAME_STARTED, publicSession(updated));
      broadcastSession(io, updated);
      broadcastGame(io, updated);
    });

    safeOn(socket, Events.GAME_PLAY_CARD, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      if (!session?.game) return emitSocketError(socket, 'Game not found');

      const result = playCard(session.game, {
        playerId,
        cardId: payloadString(payload, 'cardId'),
        chosenColor: payload?.chosenColor as CardColor | undefined,
        targetPlayerId: payloadString(payload, 'targetPlayerId') || undefined
      });

      if (!result.ok) return emitSocketError(socket, result.reason ?? 'Invalid move');
      const updated = await store.saveSession({ ...session, players: result.state.players, game: result.state });
      broadcastSession(io, updated);
      broadcastGame(io, updated);
      if (result.state.winnerId) {
        io.to(code).emit(Events.GAME_OVER, {
          winnerId: result.state.winnerId,
          matchWinnerId: result.state.matchWinnerId,
          lastRoundScore: result.state.lastRoundScore,
          scores: result.state.scores
        });
      }
    });

    safeOn(socket, Events.GAME_DRAW_CARD, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      if (!session?.game) return emitSocketError(socket, 'Game not found');

      const drawCount = session.game.pendingDraw > 0 ? session.game.pendingDraw : 1;
      const result = drawCards(session.game, playerId, drawCount, true);
      if (!result.ok) return emitSocketError(socket, result.reason ?? 'Unable to draw');
      const updated = await store.saveSession({ ...session, players: result.state.players, game: result.state });
      broadcastSession(io, updated);
      broadcastGame(io, updated);
    });

    safeOn(socket, Events.GAME_CALL_THC_U_KNOW, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      if (!session?.game) return emitSocketError(socket, 'Game not found');
      const call = canCallThcUKnow(session.game, playerId);
      if (!call.ok) return emitSocketError(socket, call.reason);
      const players = session.players.map(player =>
        player.id === playerId ? { ...player, calledThcUKnow: true } : player
      );
      const game = {
        ...session.game,
        players
      };
      const updated = await store.saveSession({ ...session, players, game });
      broadcastSession(io, updated);
      broadcastGame(io, updated);
    });

    safeOn(socket, Events.CHAT_SEND, async payload => {
      const code = boundSessionCode(socket, payload);
      if (!code) return;
      const playerId = boundPlayerId(socket);
      if (!playerId) return emitSocketError(socket, 'Join a Smoke Circle before using game actions');
      const session = await store.getSession(code);
      const player = session?.players.find(item => item.id === playerId);
      if (!session || !player) return;
      io.to(code).emit(Events.CHAT_RECEIVE, {
        playerId,
        playerName: player.name,
        message: payloadString(payload, 'message').slice(0, 240),
        createdAt: Date.now()
      });
    });

    socket.on('disconnect', () => {
      const code = String(socket.data.sessionCode ?? '').trim().toUpperCase();
      const playerId = socket.data.playerId;
      if (!code || !playerId) return;
      void enqueueRoomAction(code, async () => {
        const session = await store.markDisconnected(playerId);
        if (session) {
          broadcastSession(io, session);
          broadcastGame(io, session);
        }
      }).catch(error => {
        console.error('Socket disconnect handler failed', error);
      });
    });
  });
}
