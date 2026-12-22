import assert from 'node:assert/strict';
import fs from 'node:fs';

const handlers = fs.readFileSync('apps/server/src/socket/handlers.ts', 'utf8');
const memoryStore = fs.readFileSync('apps/server/src/state/memoryStore.ts', 'utf8');
const redisStore = fs.readFileSync('apps/server/src/state/redisStore.ts', 'utf8');

assert.match(
  handlers,
  /function boundPlayerId\(socket: Socket\): string \{[\s\S]*?socket\.data\.playerId/,
  'joined socket identity must come from socket.data.playerId'
);

const payloadPlayerReads = [...handlers.matchAll(/payloadString\(payload, 'playerId'/g)].length;
assert.equal(
  payloadPlayerReads,
  2,
  'only initial join/rejoin flows may read a playerId from the client payload'
);

assert.doesNotMatch(
  handlers,
  /payloadString\(payload, 'hostId'/,
  'kick authorization must never trust hostId from the client payload'
);

for (const source of [memoryStore, redisStore]) {
  assert.match(
    source,
    /if \(session\.game\?\.started\) return \{ error: 'Players cannot be kicked after the game starts' \};/,
    'stores must reject kick mutations after gameplay has started'
  );
}

// Reject room substitution for every authenticated game or chat action.
assert.match(handlers, /function boundSessionCode[\s\S]*?socket\.data\.sessionCode[\s\S]*?requested !== bound/, 'room authority must come from the joined socket');
for (const event of ['SESSION_KICK_PLAYER', 'GAME_START', 'GAME_REMATCH', 'GAME_PLAY_CARD', 'GAME_DRAW_CARD', 'GAME_CALL_THC_U_KNOW', 'CHAT_SEND']) {
  const start = handlers.indexOf('safeOn(socket, Events.' + event + ',');
  assert.notEqual(start, -1, event + ' handler must exist');
  const next = handlers.indexOf('safeOn(socket, Events.', start + 1);
  const body = handlers.slice(start, next === -1 ? undefined : next);
  assert.match(body, /const code = boundSessionCode\(socket, payload\);\s*if \(!code\) return;/, event + ' must reject mismatched room before accessing state');
}
const startHandler = handlers.slice(handlers.indexOf('safeOn(socket, Events.GAME_START,'), handlers.indexOf('safeOn(socket, Events.GAME_REMATCH,'));
assert.match(startHandler, /if \(session\.game\?\.started\) return emitSocketError[\s\S]*?createGameState/, 'duplicate start must not replace a started match');
assert.match(handlers, /Promise\.resolve\(\)\.then\(\(\) => handler/, 'safeOn must catch synchronous handler exceptions too');

assert.match(handlers, /const roomActions = new Map<string, Promise<void>>\(\)/, 'room actions must share a process-wide queue');
assert.match(handlers, /previous\.catch\(\(\) => undefined\)\.then\(action\)/, 'failed actions must not poison the next queued action');
assert.match(handlers, /roomActions\.get\(code\) === current\) roomActions\.delete\(code\)/, 'only the last queued action may clean up its room');
assert.match(handlers, /enqueueRoomAction\(code, \(\) => handler\(input\)\)/, 'socket events must enter the room queue');
assert.match(handlers, /socket\.on\('disconnect'[\s\S]*?enqueueRoomAction\(code, async/, 'disconnect updates must share the same room queue');

console.log('THC U Know socket-bound player authority contract passed.');
