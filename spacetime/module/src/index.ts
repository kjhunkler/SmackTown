import { ScheduleAt } from 'spacetimedb';
import { schema, SenderError, table, t, type ReducerCtx } from 'spacetimedb/server';

const account = table({}, {
  identity: t.identity().primaryKey(),
  number: t.u64().unique().autoInc(),
  createdAt: t.u64(),
});

const fighter = table({ public: true }, {
  id: t.string().primaryKey(),
  member: t.option(t.u64()),
  name: t.string(),
  color: t.string(),
  hat: t.option(t.string()),
  status: t.string(),
  act: t.string(),
  code: t.option(t.string()),
  open: t.bool(),
  idle: t.bool(),
});

const lease = table({}, {
  id: t.string().primaryKey(),
  owner: t.identity(),
  expiresAt: t.u64(),
});

const townHats = table({ public: true }, {
  id: t.string().primaryKey(),
  arts: t.array(t.string()),
});

const invitation = table({}, {
  id: t.u64().primaryKey().autoInc(),
  recipient: t.identity().index('btree'),
  target: t.string(),
  from: t.string(),
  code: t.string(),
  expiresAt: t.u64(),
  delivered: t.bool().default(false),
});

const cleanup = table({}, {
  id: t.u64().primaryKey(),
  scheduledAt: t.scheduleAt(),
});

const game = schema({ account, fighter, lease, townHats, invitation, cleanup }, {
  env: { SMACKTOWN_AUTH_CLIENT: t.option(t.string()) },
});
export default game;

const issuer = 'https://auth.spacetimedb.com/oidc';
const roomCode = /^[A-Z]{4}$/;
const activities = new Set(['menu', 'lobby', 'fighting', 'builder', 'settings', 'hat', 'hatlib', 'results']);
const statuses = new Set(['menu', 'lobby', 'fighting']);
const leaseDuration = 30_000_000n;

type Context = ReducerCtx<typeof game.schemaType>;

function time(ctx: Context) {
  return ctx.timestamp.microsSinceUnixEpoch;
}

function connectionKey(ctx: Context) {
  if (!ctx.connectionId) throw new SenderError('Open a lobby connection first.');
  return ctx.connectionId.toHexString();
}

function removeFighter(ctx: Context, id: string) {
  ctx.db.fighter.id.delete(id);
  ctx.db.townHats.id.delete(id);
  ctx.db.lease.id.delete(id);
}

function validHat(art: string) {
  return art.length === 24 * 23 && /^[.0-9a-f]+$/.test(art) && /[0-9a-f]/.test(art);
}

function verifiedAccountToken(ctx: Context) {
  const jwt = ctx.senderAuth.jwt;
  const clientId = ctx.env.SMACKTOWN_AUTH_CLIENT;
  return !!clientId && jwt?.issuer === issuer && jwt.audience.includes(clientId) &&
    jwt.fullPayload.email_verified === true;
}

export const initialize = game.init(ctx => {
  ctx.db.cleanup.insert({ id: 1n, scheduledAt: ScheduleAt.interval(5_000_000n) });
});

export const sweep = game.reducer({ onSchedule: cleanup }, { timer: cleanup.rowType }, ctx => {
  if (!ctx.sender.isEqual(ctx.identity)) throw new SenderError('Scheduled cleanup only.');
  const now = time(ctx);
  for (const entry of ctx.db.lease.iter()) {
    if (entry.expiresAt <= now) removeFighter(ctx, entry.id);
  }
  for (const entry of ctx.db.invitation.iter()) {
    if (entry.expiresAt <= now || !ctx.db.lease.id.find(entry.target)) ctx.db.invitation.id.delete(entry.id);
  }
});

export const disconnected = game.clientDisconnected(ctx => {
  if (ctx.connectionId) removeFighter(ctx, ctx.connectionId.toHexString());
});

export const registerAccount = game.reducer(ctx => {
  if (!verifiedAccountToken(ctx)) {
    throw new SenderError('A verified SmackTown email sign-in is required.');
  }
  if (!ctx.db.account.identity.find(ctx.sender)) {
    ctx.db.account.insert({ identity: ctx.sender, number: 0n, createdAt: time(ctx) });
  }
});

export const announce = game.reducer({
  name: t.string(), color: t.string(), hat: t.option(t.string()),
  status: t.string(), act: t.string(), code: t.option(t.string()), open: t.bool(), idle: t.bool(),
}, (ctx, state) => {
  const id = connectionKey(ctx);
  const name = state.name.trim();
  if (!/^[\w '\-!.]{2,14}$/.test(name) || !/^#[0-9a-f]{6}$/i.test(state.color) ||
      !statuses.has(state.status) || !activities.has(state.act) ||
      (state.code !== undefined && !roomCode.test(state.code)) ||
      (state.hat !== undefined && !validHat(state.hat))) {
    throw new SenderError('Invalid fighter presence.');
  }
  const member = verifiedAccountToken(ctx) ? ctx.db.account.identity.find(ctx.sender)?.number : undefined;
  const row = { ...state, id, name, member, hat: state.hat, code: state.code, open: state.open && state.code !== undefined };
  const prior = ctx.db.fighter.id.find(id);
  if (!prior) ctx.db.fighter.insert(row);
  else if (prior.member !== row.member || prior.name !== row.name || prior.color !== row.color ||
      prior.hat !== row.hat || prior.status !== row.status || prior.act !== row.act ||
      prior.code !== row.code || prior.open !== row.open || prior.idle !== row.idle) {
    ctx.db.fighter.id.update(row);
  }
  const heartbeat = { id, owner: ctx.sender, expiresAt: time(ctx) + leaseDuration };
  if (ctx.db.lease.id.find(id)) ctx.db.lease.id.update(heartbeat);
  else ctx.db.lease.insert(heartbeat);
});

export const shareHats = game.reducer({ arts: t.array(t.string()) }, (ctx, { arts }) => {
  const id = connectionKey(ctx);
  if (!ctx.db.lease.id.find(id) || arts.length > 12 || !arts.every(validHat)) {
    throw new SenderError('Invalid shared hats.');
  }
  const prior = ctx.db.townHats.id.find(id);
  if (arts.length === 0) {
    if (prior) ctx.db.townHats.id.delete(id);
  } else if (prior) ctx.db.townHats.id.update({ id, arts });
  else ctx.db.townHats.insert({ id, arts });
});

export const sendInvitation = game.reducer({ target: t.string(), code: t.string() }, (ctx, { target, code }) => {
  const id = connectionKey(ctx);
  const source = ctx.db.lease.id.find(id);
  const recipient = ctx.db.lease.id.find(target);
  const now = time(ctx);
  if (!source || source.expiresAt <= now || !recipient || recipient.expiresAt <= now || recipient.owner.isEqual(ctx.sender) ||
      !roomCode.test(code)) {
    throw new SenderError('This fighter is unavailable for an invite.');
  }
  for (const pending of ctx.db.invitation.recipient.filter(recipient.owner)) {
    if (pending.target === target && pending.from === id && pending.expiresAt > now) return;
  }
  ctx.db.invitation.insert({
    id: 0n, recipient: recipient.owner, target, from: id, code, expiresAt: now + leaseDuration, delivered: false,
  });
});

export const myInvitations = game.view(
  { public: true }, t.array(invitation.rowType),
  ctx => [...ctx.db.invitation.recipient.filter(ctx.sender)].filter(entry => !entry.delivered),
);

export const acknowledgeInvitation = game.reducer({ id: t.u64() }, (ctx, { id }) => {
  const entry = ctx.db.invitation.id.find(id);
  if (entry?.recipient.isEqual(ctx.sender) && entry.target === connectionKey(ctx)) {
    ctx.db.invitation.id.update({ ...entry, delivered: true });
  }
});
