(function () {
  function readMeta(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? (el.getAttribute('content') || '').trim() : '';
  }

  function serverTimestampVal() {
    return { _ts: true, ms: Date.now() };
  }

  function toIsoIfTimestamp(val) {
    if (val && typeof val === 'object' && val._ts && typeof val.ms === 'number') {
      return new Date(val.ms).toISOString();
    }
    return val;
  }

  function camelToSnake(str) {
    return str.replace(/[A-Z]/g, function (m) { return '_' + m.toLowerCase(); });
  }

  function snakeToCamel(str) {
    return str.replace(/_([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
  }

  function normalizeWrite(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function (k) {
      out[camelToSnake(k)] = toIsoIfTimestamp(obj[k]);
    });
    return out;
  }

  function maybeTimestamp(key, val) {
    if (typeof val === 'string' && (/_at$/.test(key) || /At$/.test(key))) {
      var ms = Date.parse(val);
      if (!Number.isNaN(ms)) return { _ts: true, ms: ms };
    }
    return val;
  }

  function normalizeRead(row) {
    var out = {};
    Object.keys(row || {}).forEach(function (k) {
      var ck = snakeToCamel(k);
      out[ck] = maybeTimestamp(ck, row[k]);
    });
    return out;
  }

  function mapAuthError(error, fallbackCode) {
    var msg = (error && (error.message || error.error_description || error.error)) || 'Authentication failed.';
    var code = fallbackCode || 'auth/internal-error';

    if (/Invalid login credentials/i.test(msg)) code = 'auth/invalid-credential';
    else if (/Email not confirmed/i.test(msg)) code = 'auth/email-not-verified';
    else if (/User already registered/i.test(msg)) code = 'auth/email-already-in-use';
    else if (/Password should be at least/i.test(msg)) code = 'auth/weak-password';
    else if (/Unable to validate email address/i.test(msg)) code = 'auth/invalid-email';

    return { code: code, message: msg };
  }

  function createLocalFallback() {
    function lsGet(key) {
      try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
    }
    function lsSet(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
    function genId() {
      return Math.random().toString(36).slice(2) + Date.now().toString(36);
    }

    function Collection(name) {
      this._key = 'col::' + name;
    }
    Collection.prototype._docs = function () { return lsGet(this._key) || []; };
    Collection.prototype._save = function (docs) { lsSet(this._key, docs); };
    Collection.prototype.add = function (data) {
      var docs = this._docs();
      var id = genId();
      data.__id = id;
      docs.push(data);
      this._save(docs);
      return Promise.resolve({ id: id });
    };
    Collection.prototype.doc = function (id) {
      var col = this;
      return {
        set: function (data) {
          var docs = col._docs().filter(function (d) { return d.__id !== id; });
          data.__id = id;
          docs.push(data);
          col._save(docs);
          return Promise.resolve();
        },
        get: function () {
          var docs = col._docs();
          var found = docs.filter(function (d) { return d.__id === id; })[0] || null;
          return Promise.resolve({ exists: !!found, data: function () { return found; } });
        }
      };
    };
    Collection.prototype.where = function (field, op, val) {
      var col = this;
      var q = {
        _filters: [[field, op, val]],
        _order: null,
        where: function (f, o, v) { q._filters.push([f, o, v]); return q; },
        orderBy: function (f, d) { q._order = [f, d || 'asc']; return q; },
        get: function () {
          var docs = col._docs().filter(function (d) {
            return q._filters.every(function (fi) { return fi[1] === '==' ? d[fi[0]] === fi[2] : true; });
          });
          if (q._order) {
            var f = q._order[0];
            var desc = q._order[1] === 'desc';
            docs.sort(function (a, b) {
              var av = a[f]; var bv = b[f];
              av = (av && av._ts) ? av.ms : av;
              bv = (bv && bv._ts) ? bv.ms : bv;
              if (av === bv) return 0;
              return desc ? (av < bv ? 1 : -1) : (av < bv ? -1 : 1);
            });
          }
          return Promise.resolve({
            docs: docs.map(function (d) { return { id: d.__id, data: function () { return d; } }; })
          });
        }
      };
      return q;
    };
    Collection.prototype.orderBy = function (field, dir) {
      var col = this;
      var q = {
        _filters: [],
        _order: [field, dir || 'asc'],
        where: function (f, o, v) { q._filters.push([f, o, v]); return q; },
        orderBy: function (f, d) { q._order = [f, d || 'asc']; return q; },
        get: function () {
          var docs = col._docs();
          if (q._filters.length) {
            docs = docs.filter(function (d) {
              return q._filters.every(function (fi) { return fi[1] === '==' ? d[fi[0]] === fi[2] : true; });
            });
          }
          if (q._order) {
            var f = q._order[0];
            var desc = q._order[1] === 'desc';
            docs.sort(function (a, b) {
              var av = a[f]; var bv = b[f];
              av = (av && av._ts) ? av.ms : av;
              bv = (bv && bv._ts) ? bv.ms : bv;
              if (av === bv) return 0;
              return desc ? (av < bv ? 1 : -1) : (av < bv ? -1 : 1);
            });
          }
          return Promise.resolve({
            docs: docs.map(function (d) { return { id: d.__id, data: function () { return d; } }; })
          });
        }
      };
      return q;
    };

    var users = lsGet('auth::users') || {};
    var session = lsGet('auth::session') || null;
    var listeners = [];

    function notify(user) {
      listeners.forEach(function (cb) { try { cb(user); } catch (e) {} });
    }

    var authShim = {
      currentUser: session ? (users[session] || null) : null,
      onAuthStateChanged: function (cb) {
        listeners.push(cb);
        setTimeout(function () { cb(authShim.currentUser); }, 0);
      },
      createUserWithEmailAndPassword: function (email, password) {
        var existing = Object.values(users).find(function (u) { return u.email === email; });
        if (existing) return Promise.reject({ code: 'auth/email-already-in-use', message: 'Email already in use.' });
        var uid = genId();
        var user = { uid: uid, email: email, displayName: null, _password: password };
        users[uid] = user;
        lsSet('auth::users', users);
        session = uid;
        lsSet('auth::session', uid);
        authShim.currentUser = user;
        notify(user);
        return Promise.resolve({
          user: {
            uid: uid,
            email: email,
            displayName: null,
            updateProfile: function (p) {
              users[uid].displayName = p.displayName || null;
              authShim.currentUser = users[uid];
              lsSet('auth::users', users);
              notify(authShim.currentUser);
              return Promise.resolve();
            }
          }
        });
      },
      signInWithEmailAndPassword: function (email, password) {
        var user = Object.values(users).find(function (u) { return u.email === email; });
        if (!user) return Promise.reject({ code: 'auth/user-not-found', message: 'No account found with this email.' });
        if (user._password !== password) return Promise.reject({ code: 'auth/wrong-password', message: 'Incorrect password.' });
        session = user.uid;
        lsSet('auth::session', user.uid);
        authShim.currentUser = user;
        notify(user);
        return Promise.resolve({ user: user });
      },
      signOut: function () {
        session = null;
        lsSet('auth::session', null);
        authShim.currentUser = null;
        notify(null);
        return Promise.resolve();
      }
    };

    window._firebaseReady = true;
    window._auth = authShim;
    window._db = { collection: function (name) { return new Collection(name); } };
    window._serverTimestamp = serverTimestampVal;
    window._initFirebase = function () { return true; };
    window._dbMode = 'local-fallback';
  }

  function createSupabaseAdapter(url, anonKey) {
    var supa = window.supabase.createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    var TABLE_MAP = {
      users: 'profiles',
      reviews: 'reviews',
      analyses: 'analyses',
      payments: 'payments',
      loans: 'loans',
      rates: 'rates'
    };

    function tableFor(collectionName) {
      return TABLE_MAP[collectionName] || collectionName;
    }

    function mapUser(rawUser) {
      if (!rawUser) return null;
      return {
        uid: rawUser.id,
        email: rawUser.email || '',
        displayName: (rawUser.user_metadata && rawUser.user_metadata.display_name) ||
          (rawUser.email ? rawUser.email.split('@')[0] : '')
      };
    }

    function buildAuthUser(rawUser) {
      var base = mapUser(rawUser);
      if (!base) return null;
      base.updateProfile = function (profile) {
        return supa.auth.updateUser({ data: { display_name: profile.displayName || null } })
          .then(function (res) {
            if (res.error) throw mapAuthError(res.error);
            var mapped = mapUser(res.data && res.data.user ? res.data.user : rawUser);
            authShim.currentUser = mapped;
            return mapped;
          });
      };
      return base;
    }

    var listeners = [];

    function notify(user) {
      listeners.forEach(function (cb) { try { cb(user); } catch (e) {} });
    }

    var authShim = {
      currentUser: null,
      onAuthStateChanged: function (cb) {
        listeners.push(cb);
        supa.auth.getSession().then(function (res) {
          var user = mapUser(res.data && res.data.session ? res.data.session.user : null);
          authShim.currentUser = user;
          cb(user);
        });
      },
      createUserWithEmailAndPassword: function (email, password) {
        return supa.auth.signUp({ email: email, password: password })
          .then(function (res) {
            if (res.error) throw mapAuthError(res.error);
            var rawUser = res.data ? res.data.user : null;
            var session = res.data ? res.data.session : null;
            if (!rawUser) throw { code: 'auth/internal-error', message: 'Sign-up failed. No user returned.' };
            if (!session) {
              throw {
                code: 'auth/email-not-verified',
                message: 'Email verification is enabled. Please verify your email, then sign in.'
              };
            }
            var user = buildAuthUser(rawUser);
            authShim.currentUser = mapUser(rawUser);
            notify(authShim.currentUser);
            return { user: user };
          })
          .catch(function (e) {
            throw e.code ? e : mapAuthError(e);
          });
      },
      signInWithEmailAndPassword: function (email, password) {
        return supa.auth.signInWithPassword({ email: email, password: password })
          .then(function (res) {
            if (res.error) throw mapAuthError(res.error);
            var rawUser = res.data && res.data.user;
            var user = mapUser(rawUser);
            authShim.currentUser = user;
            notify(user);
            return { user: user };
          })
          .catch(function (e) {
            throw e.code ? e : mapAuthError(e, 'auth/invalid-credential');
          });
      },
      signOut: function () {
        return supa.auth.signOut().then(function (res) {
          if (res.error) throw mapAuthError(res.error);
          authShim.currentUser = null;
          notify(null);
        });
      }
    };

    supa.auth.onAuthStateChange(function (_event, session) {
      var user = mapUser(session ? session.user : null);
      authShim.currentUser = user;
      notify(user);
    });

    function makeCollection(collectionName) {
      var table = tableFor(collectionName);

      function runGet(filters, order) {
        var query = supa.from(table).select('*');

        (filters || []).forEach(function (f) {
          if (f[1] === '==') query = query.eq(camelToSnake(f[0]), f[2]);
        });

        if (order) {
          query = query.order(camelToSnake(order[0]), { ascending: order[1] !== 'desc' });
        }

        return query.then(function (res) {
          if (res.error) throw new Error(res.error.message);
          var docs = (res.data || []).map(function (row) {
            var data = normalizeRead(row);
            var idVal = row.id || row.user_id;
            return { id: idVal, data: function () { return data; } };
          });
          return { docs: docs };
        });
      }

      return {
        add: function (data) {
          var payload = normalizeWrite(data);
          return supa.from(table).insert(payload).select('id,user_id').single()
            .then(function (res) {
              if (res.error) throw new Error(res.error.message);
              return { id: (res.data && (res.data.id || res.data.user_id)) || null };
            });
        },
        doc: function (id) {
          return {
            set: function (data) {
              var payload = normalizeWrite(data);
              var pk = table === 'profiles' ? 'user_id' : 'id';
              payload[pk] = id;
              return supa.from(table).upsert(payload, { onConflict: pk }).then(function (res) {
                if (res.error) throw new Error(res.error.message);
              });
            },
            get: function () {
              var pk = table === 'profiles' ? 'user_id' : 'id';
              return supa.from(table).select('*').eq(pk, id).maybeSingle().then(function (res) {
                if (res.error) throw new Error(res.error.message);
                return {
                  exists: !!res.data,
                  data: function () { return res.data ? normalizeRead(res.data) : null; }
                };
              });
            }
          };
        },
        where: function (field, op, val) {
          var q = {
            _filters: [[field, op, val]],
            _order: null,
            where: function (f, o, v) { q._filters.push([f, o, v]); return q; },
            orderBy: function (f, d) { q._order = [f, d || 'asc']; return q; },
            get: function () { return runGet(q._filters, q._order); }
          };
          return q;
        },
        orderBy: function (field, dir) {
          return {
            get: function () { return runGet([], [field, dir || 'asc']); },
            where: function (f, o, v) {
              return makeCollection(collectionName).where(f, o, v).orderBy(field, dir || 'asc');
            }
          };
        }
      };
    }

    window._firebaseReady = true;
    window._auth = authShim;
    window._db = { collection: makeCollection };
    window._supa = supa;
    window._serverTimestamp = serverTimestampVal;
    window._initFirebase = function () { return true; };
    window._dbMode = 'supabase';
  }

  var supabaseUrl = readMeta('supabase-url');
  var supabaseAnonKey = readMeta('supabase-anon-key');

  if (window.supabase && supabaseUrl && supabaseAnonKey) {
    createSupabaseAdapter(supabaseUrl, supabaseAnonKey);
  } else {
    createLocalFallback();
    if (!supabaseUrl || !supabaseAnonKey) {
      console.warn('[DB] Supabase config missing. Running in local fallback mode.');
    } else if (!window.supabase) {
      console.warn('[DB] Supabase SDK missing. Running in local fallback mode.');
    }
  }
})();
