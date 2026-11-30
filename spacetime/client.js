import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { DbConnection } from './bindings';
import { sanitizeHat } from '../js/profile.js';

const authority = 'https://auth.spacetimedb.com/oidc';

function createAuth(clientId) {
  const gameRoot = new URL('../../', import.meta.url).href;
  const storage = new WebStorageStateStore({ store: localStorage });
  const manager = new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: gameRoot,
    response_type: 'code',
    scope: 'openid email offline_access',
    stateStore: storage,
    userStore: storage,
    automaticSilentRenew: false,
    loadUserInfo: false,
    requestTimeoutInSeconds: 15,
  });
  const url = new URL(location.href);
  const callback = url.searchParams.has('state') &&
    (url.searchParams.has('code') || url.searchParams.has('error'));
  let message = '';
  const initialized = callback ? manager.signinRedirectCallback(url.href).catch(() => {
    message = 'Email sign-in could not be completed. Request a fresh link in this browser.';
  }).finally(() => {
    for (const key of ['state', 'code', 'error', 'error_description', 'error_uri', 'session_state', 'iss']) {
      url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url.href);
  }) : Promise.resolve();

  const lock = run => navigator.locks
    ? navigator.locks.request('smacktown-auth-' + clientId, run)
    : run();
  let nextRefresh = 0;
  return {
    storageKey: 'oidc.user:' + authority + ':' + clientId,
    message: () => message,
    async user() {
      await initialized;
      return lock(async () => {
        let user = await manager.getUser();
        if (user?.refresh_token && user.expires_in <= 60 && Date.now() >= nextRefresh) {
          nextRefresh = Date.now() + 15_000;
          try { user = await manager.signinSilent() ?? user; } catch {
            user = await manager.getUser();
          }
        }
        return user?.id_token && !user.expired ? user : null;
      });
    },
    async signIn() {
      await initialized;
      await manager.signinRedirect({ prompt: 'login' });
    },
    async signOut() {
      await initialized;
      await lock(() => manager.removeUser());
      message = '';
    },
  };
}

export class DatabasePresence {
  #auth;
  #user;

  constructor(config, getState) {
    this.config = config;
    this.getState = getState;
    this.#auth = config.authClient ? createAuth(config.authClient) : null;
    this.handlers = {};
    this.closed = true;
    this.ready = false;
    this.generation = 0;
    this.hats = [];
    this.invitesSeen = new Set();
    this.onVisible = () => { if (!document.hidden) void this.tick(); };
    this.onStorage = event => {
      if (event.key === this.#auth?.storageKey) void this.tick();
    };
    this.setAccount({ busy: !!this.#auth, message: this.#auth ? 'Checking your account…' : '' });
  }

  on(event, fn) { (this.handlers[event] ||= []).push(fn); return this; }
  emit(event, ...args) { for (const fn of this.handlers[event] || []) fn(...args); }

  setAccount({ busy = false, email = '', message = '', canSignOut = false } = {}) {
    const next = { busy, email, message, canSignOut };
    if (JSON.stringify(next) === JSON.stringify(this.account)) return;
    this.account = next;
    this.emit('account', this.account);
  }

  get myId() { return this.conn?.connectionId.toHexString(); }

  list() {
    if (!this.ready) return [];
    const ownMember = this.conn.db.fighter.id.find(this.myId)?.member;
    const active = new Map();
    for (const fighter of this.conn.db.fighter.iter()) {
      if (fighter.id === this.myId || (ownMember !== undefined && fighter.member === ownMember)) continue;
      const key = fighter.member ?? fighter.id;
      const previous = active.get(key);
      const rank = row => (row.open ? 2 : 0) + (row.idle ? 0 : 1);
      if (!previous || rank(fighter) > rank(previous)) active.set(key, fighter);
    }
    return [...active.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  start() {
    if (!this.closed) return;
    this.closed = false;
    document.addEventListener('visibilitychange', this.onVisible);
    addEventListener('storage', this.onStorage);
    this.heartbeat = setInterval(() => this.update(), 5000);
    this.sessionCheck = setInterval(() => void this.tick(), 15_000);
    void this.tick();
  }

  stop() {
    this.closed = true;
    this.checking = null;
    this.resetConnection();
    clearInterval(this.heartbeat);
    clearInterval(this.sessionCheck);
    document.removeEventListener('visibilitychange', this.onVisible);
    removeEventListener('storage', this.onStorage);
  }

  resetConnection() {
    this.generation++;
    clearTimeout(this.retry);
    this.retry = null;
    clearTimeout(this.dialTimeout);
    const connection = this.conn;
    this.conn = null;
    this.ready = false;
    this.registration = null;
    this.hatsSent = null;
    this.invitesSeen.clear();
    connection?.disconnect();
    this.emit('roster');
    this.requestHats();
  }

  async tick() {
    if (this.closed || this.checking || this.signingOut) return;
    const checking = {};
    this.checking = checking;
    try {
      const user = await this.#auth?.user();
      if (this.checking !== checking || this.closed || this.signingOut) return;
      if (user?.id_token !== this.#user?.id_token) {
        this.#user = user;
        this.resetConnection();
      }
      if (!user) this.setAccount({ message: this.#auth?.message() });
      if (!this.conn && !this.retry) this.connect();
      this.update();
    } catch {
      if (this.checking !== checking || this.closed) return;
      this.setAccount({ message: 'Could not restore sign-in. Try signing in again.' });
      if (!this.conn && !this.retry) this.connect();
    } finally {
      if (this.checking === checking) this.checking = null;
    }
  }

  connect() {
    const generation = this.generation;
    const current = () => !this.closed && this.generation === generation;
    const user = this.#user;
    const failed = () => {
      if (!current()) return;
      this.resetConnection();
      if (user) this.setAccount({ message: 'Reconnecting your account…', canSignOut: true });
      this.retry = setTimeout(() => {
        this.retry = null;
        void this.tick();
      }, 3000 + Math.random() * 2000);
    };

    if (user && !this.account.email) {
      this.setAccount({ message: 'Connecting your account…', canSignOut: true });
    }
    const builder = DbConnection.builder()
      .withUri(this.config.server)
      .withDatabaseName(this.config.database)
      .onConnect(connection => {
        if (!current()) return;
        void this.subscribe(connection, user, current, failed).catch(failed);
      })
      .onConnectError(failed)
      .onDisconnect(failed);
    if (user) builder.withToken(user.id_token);
    try {
      this.conn = builder.build();
      this.dialTimeout = setTimeout(failed, 12_000);
    } catch {
      failed();
    }
  }

  async subscribe(connection, user, current, failed) {
    if (user) {
      try {
        await connection.reducers.registerAccount();
        if (!current()) return;
        this.setAccount({ email: user.profile.email || '', canSignOut: true, message: 'Signed in' });
      } catch {
        if (!current()) return;
        this.setAccount({ message: 'Could not verify your account. Sign out and try again.', canSignOut: true });
      }
    }
    if (!current()) return;
    const watch = (table, change) => {
      table.onInsert(change);
      table.onDelete(change);
      table.onUpdate?.(change);
    };
    watch(connection.db.fighter, () => {
      if (!current() || !this.ready) return;
      this.emit('roster');
      this.requestHats();
    });
    watch(connection.db.townHats, () => {
      if (current() && this.ready) this.requestHats();
    });
    connection.db.myInvitations.onInsert(() => {
      if (current() && this.ready) this.receiveInvites();
    });
    connection.db.myInvitations.onDelete((_, invite) => this.invitesSeen.delete(invite.id));
    connection.subscriptionBuilder()
      .onApplied(() => {
        if (!current()) return;
        clearTimeout(this.dialTimeout);
        this.ready = true;
        this.emit('roster');
        this.requestHats();
        this.receiveInvites();
        this.update();
      })
      .onError(failed)
      .subscribe(['SELECT * FROM fighter', 'SELECT * FROM town_hats', 'SELECT * FROM my_invitations']);
  }

  setProfile(profile) {
    this.profile = profile;
    this.update();
  }

  update() {
    if (!this.ready || !this.profile || this.registration) return;
    const connection = this.conn;
    const state = this.getState();
    const { name, color, hat } = this.profile;
    this.registration = connection.reducers.announce({
      ...state, name, color, hat: sanitizeHat(hat) ?? undefined, code: state.code ?? undefined,
    }).then(() => {
      if (this.conn === connection) this.publishHats();
    }).catch(() => {}).finally(() => {
      if (this.conn === connection) this.registration = null;
    });
  }

  setHats(arts) {
    this.hats = arts.map(sanitizeHat).filter(Boolean).slice(0, 12);
    if (!this.registration) this.publishHats();
  }

  publishHats() {
    if (!this.ready || !this.conn.db.fighter.id.find(this.myId)) return;
    const connection = this.conn;
    const hats = this.hats;
    // A sleeping tab can lose its server row before its socket closes.
    const shared = connection.db.townHats.id.find(this.myId)?.arts ?? [];
    if (this.hatsSent === hats) return;
    if (shared.length === hats.length && shared.every((art, i) => art === hats[i])) return;
    this.hatsSent = hats;
    void connection.reducers.shareHats({ arts: hats }).catch(() => {}).finally(() => {
      if (this.conn === connection && this.hatsSent === hats) this.hatsSent = null;
    });
  }

  requestHats() {
    const hats = [];
    if (this.ready) {
      for (const entry of this.conn.db.townHats.iter()) {
        const fighter = this.conn.db.fighter.id.find(entry.id);
        if (fighter) hats.push({ ...fighter, hats: entry.arts });
      }
    }
    this.emit('hats', hats);
  }

  async invite(target, code) {
    if (!this.ready) throw new Error('The town is reconnecting.');
    await this.registration;
    if (!this.ready) throw new Error('The town is reconnecting.');
    return this.conn.reducers.sendInvitation({ target, code });
  }

  receiveInvites() {
    const connection = this.conn;
    const now = BigInt(Date.now()) * 1000n;
    for (const row of connection.db.myInvitations.iter()) {
      if (row.target !== this.myId || this.invitesSeen.has(row.id)) continue;
      this.invitesSeen.add(row.id);
      void connection.reducers.acknowledgeInvitation({ id: row.id }).catch(() => {});
      const from = connection.db.fighter.id.find(row.from);
      if (from && row.expiresAt > now) this.emit('invite', { from, code: row.code, confirm: true });
    }
  }

  async signIn() {
    this.setAccount({ busy: true, message: 'Opening email sign-in…' });
    try { await this.#auth.signIn(); } catch {
      this.setAccount({ message: 'Could not open email sign-in. Try again.' });
    }
  }

  async signOut() {
    this.signingOut = true;
    this.setAccount({ busy: true, message: 'Signing out…', canSignOut: true });
    try {
      await this.#auth.signOut();
      this.#user = null;
      this.checking = null;
      this.resetConnection();
      this.setAccount();
    } catch {
      this.setAccount({ message: 'Could not sign out. Try again.', canSignOut: true });
    } finally {
      this.signingOut = false;
      await this.tick();
    }
  }
}
