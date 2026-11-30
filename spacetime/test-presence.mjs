import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { DatabasePresence } from './dist/client.js';

const visibility = new EventTarget();
globalThis.document = visibility;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
const config = { server: 'http://127.0.0.1:3027', database: 'smacktown-presence-test' };

async function until(condition, message) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (condition()) return;
    await delay(50);
  }
  assert.fail(message);
}

test('SpacetimeDB roster, recipient-only invitations, and reconnect', async t => {
  function connect(name, state) {
    const client = new DatabasePresence(config, () => state);
    t.after(() => client.stop());
    client.setProfile({ name, color: '#00e5c3' });
    client.start();
    return client;
  }

  const room = { status: 'lobby', act: 'lobby', idle: false, code: 'TEST', open: true };
  const menu = { status: 'menu', act: 'menu', idle: false, code: null, open: false };
  const suffix = crypto.randomUUID().slice(0, 5);
  const hostName = `Host-${suffix}`;
  const guestName = `Guest-${suffix}`;
  const observerName = `Watcher-${suffix}`;
  const host = connect(hostName, room);
  const guest = connect(guestName, menu);
  const observer = connect(observerName, menu);
  const invites = [];
  const leaked = [];
  guest.on('invite', data => invites.push(data));
  observer.on('invite', data => leaked.push(data));
  const seen = (client, name) => client.list().find(fighter => fighter.name === name);
  await until(() => seen(host, guestName) && seen(guest, observerName) && seen(observer, hostName),
    'the guests and host should see one another');
  await until(() => seen(guest, hostName)?.code === room.code, 'guest should see the host’s room code');
  await assert.rejects(guest.conn.reducers.registerAccount(), /verified SmackTown email/);

  const hat = 'a'.repeat(24 * 23);
  let hats;
  observer.on('hats', entries => { hats = entries; });
  host.setHats([hat]);
  await until(() => hats?.some(entry => entry.name === hostName && entry.hats[0] === hat),
    'shared hat should appear in Town Hats');

  const observedRows = [];
  observer.conn.db.myInvitations.onInsert((_, invite) => observedRows.push(invite));
  await host.invite(guest.myId, room.code);
  await until(() => invites.length === 1 && guest.conn.db.myInvitations.count() === 0n,
    'guest should receive and acknowledge the invite');
  assert.equal(invites[0].from.name, hostName);
  assert.equal(invites[0].code, room.code);
  assert.equal(invites[0].confirm, true);
  await host.invite(guest.myId, room.code);
  assert.equal(invites.length, 1);
  assert.deepEqual(leaked, []);
  assert.deepEqual(observedRows, []);

  const oldId = host.myId;
  host.conn.disconnect();
  await until(() => !observer.list().some(fighter => fighter.id === oldId),
    'disconnect should remove the fighter');
  await until(() => seen(observer, hostName) && seen(observer, hostName).id !== oldId,
    'fighter should rejoin with a new connection');
});
