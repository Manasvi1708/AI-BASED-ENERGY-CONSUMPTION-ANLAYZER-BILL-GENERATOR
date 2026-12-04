// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function $(id){ return document.getElementById(id); }

function showAlert(id, msg, type){
  type = type || 'error';
  const el = $(id);
  el.textContent = (type==='error'?'⚠️ ':'✅ ') + msg;
  el.className = 'alert alert-' + type + ' show';
  setTimeout(function(){ el.classList.remove('show'); }, 5000);
}

function setLoading(spinnerId, textId, loading){
  $(spinnerId).style.display = loading ? 'inline-block' : 'none';
  $(textId).style.display    = loading ? 'none' : 'inline';
}

function auth(){
  return window._auth;
}
function db(){
  return window._db;
}
function serverTimestamp(){
  return window._serverTimestamp ? window._serverTimestamp() : { _ts: true, ms: Date.now() };
}

function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function fmtDate(ts){
  if(!ts) return '';
  var d;
  if(ts && ts._ts) d = new Date(ts.ms);
  else if(ts && ts.toDate) d = ts.toDate();
  else d = new Date(ts);
  return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
}

function getBillingMonth(){
  const m = $('month-select').value;
  const y = $('year-select').value;
  const val = y + '-' + m;
  $('billing-month').value = val;
  return val;
}

window._currentProfile = null;
window._isAdmin = false;
window._adminData = { users: [], analyses: [], reviews: [], payments: [], loans: [] };

// ─────────────────────────────────────────────
//  CONNECTION TYPE → RATE AUTO-FILL
// ─────────────────────────────────────────────
// (Removed legacy static rates. Now fetched dynamically via updateRateByConnectionType in index.html)

// ─────────────────────────────────────────────
//  NAVIGATION
// ─────────────────────────────────────────────
function navigateTo(page){
  if(page === 'admin' && !window._isAdmin){
    alert('Admin access required.');
    page = 'app';
  }
  document.querySelectorAll('.page').forEach(function(p){ p.classList.remove('active'); });
  $('page-'+page).classList.add('active');
  window.scrollTo(0,0);
  updateNav(page);
  if(page==='review') loadReviews();
  if(page==='history') loadHistory();
  if(page==='admin') loadAdminPanel();
  if(page==='app' && window._currentUser){
    const u = window._currentUser;
    if(u.displayName) $('name').value = u.displayName;
  }
}

function updateNav(activePage){
  const nav = $('nav-bar');
  const u = window._currentUser;
  if(!u){ nav.innerHTML='<div class="badge">● System Online</div>'; return; }
  const name = u.displayName || u.email.split('@')[0];
  const initials = name.split(' ').map(function(n){return n[0];}).join('').toUpperCase().slice(0,2);
  nav.innerHTML =
    '<div class="user-pill"><div class="user-avatar">'+initials+'</div>'+name.split(' ')[0]+'</div>' +
    '<button class="nav-btn '+(activePage==='app'?'active':'')+'" onclick="navigateTo(\'app\')">⚡ Analyzer</button>' +
    '<button class="nav-btn '+(activePage==='history'?'active':'')+'" onclick="navigateTo(\'history\')">📋 History</button>' +
    '<button class="nav-btn '+(activePage==='review'?'active':'')+'" onclick="navigateTo(\'review\')">💬 Reviews</button>' +
    (window._isAdmin ? '<button class="nav-btn '+(activePage==='admin'?'active':'')+'" onclick="navigateTo(\'admin\')">🛡 Admin</button>' : '') +
    '<button class="nav-btn logout" onclick="handleLogout()">↩ Logout</button>';
}

// ─────────────────────────────────────────────
//  AUTH
// ─────────────────────────────────────────────
function switchTab(tab){
  $('tab-login-btn').classList.toggle('active', tab==='login');
  $('tab-reg-btn').classList.toggle('active',   tab==='register');
  $('login-form').style.display    = tab==='login'    ? 'block' : 'none';
  $('register-form').style.display = tab==='register' ? 'block' : 'none';
}

function handleLogin(){
  const email    = $('login-email').value.trim();
  const password = $('login-password').value;
  if(!email||!password) return showAlert('login-error','Please fill in all fields.');
  if(!auth()) return showAlert('login-error','Service not ready. Please refresh the page.');

  setLoading('login-spinner','login-btn-text',true);
  $('login-btn').disabled = true;

  auth().signInWithEmailAndPassword(email, password)
    .then(function(cred){
      window._currentUser = cred.user;
      return loadCurrentProfile().then(function(){
        setLoading('login-spinner','login-btn-text',false);
        $('login-btn').disabled = false;
        navigateTo('app');
      });
    })
    .catch(function(e){
      setLoading('login-spinner','login-btn-text',false);
      $('login-btn').disabled = false;
      var msgs = {
        'auth/user-not-found':'No account found with this email.',
        'auth/wrong-password':'Incorrect password. Please try again.',
        'auth/invalid-email':'Please enter a valid email address.',
        'auth/too-many-requests':'Too many attempts. Please try again later.',
        'auth/invalid-credential':'Invalid email or password.'
      };
      showAlert('login-error', msgs[e.code] || e.message);
    });
}

function handleRegister(){
  const name     = $('reg-name').value.trim();
  const email    = $('reg-email').value.trim();
  const password = $('reg-password').value;
  const confirm  = $('reg-confirm').value;

  if(!name||!email||!password) return showAlert('register-error','Please fill in all fields.');
  if(password.length<6) return showAlert('register-error','Password must be at least 6 characters.');
  if(password!==confirm) return showAlert('register-error','Passwords do not match.');
  if(!auth()) return showAlert('register-error','Service not ready. Please refresh the page.');

  setLoading('register-spinner','register-btn-text',true);
  $('register-btn').disabled = true;

  auth().createUserWithEmailAndPassword(email, password)
    .then(function(cred){
      return cred.user.updateProfile({ displayName: name }).then(function(){
        return db().collection('users').doc(cred.user.uid).set({
          name: name, email: email, createdAt: serverTimestamp()
        }).then(function(){
          window._currentUser = cred.user;
          window._currentUser.displayName = name;
          return loadCurrentProfile().then(function(){
            setLoading('register-spinner','register-btn-text',false);
            $('register-btn').disabled = false;
            navigateTo('app');
          });
        });
      });
    })
    .catch(function(e){
      setLoading('register-spinner','register-btn-text',false);
      $('register-btn').disabled = false;
      var msgs = {
        'auth/email-already-in-use':'An account with this email already exists.',
        'auth/invalid-email':'Please enter a valid email address.',
        'auth/weak-password':'Password is too weak. Use at least 6 characters.',
        'auth/email-not-verified':'Email verification is enabled. Verify your email first, then sign in.'
      };
      showAlert('register-error', msgs[e.code] || e.message);
    });
}

function handleLogout(){
  auth().signOut().then(function(){
    window._currentUser = null;
    window._currentProfile = null;
    window._isAdmin = false;
    navigateTo('login');
  });
}

function loadCurrentProfile(){
  const u = window._currentUser;
  if(!u || !u.uid){
    window._currentProfile = null;
    window._isAdmin = false;
    return Promise.resolve(null);
  }
  return db().collection('users').doc(u.uid).get()
    .then(function(snap){
      const profile = snap && snap.exists ? (snap.data() || {}) : {};
      window._currentProfile = profile;
      window._isAdmin = !!profile.isAdmin;
      return profile;
    })
    .catch(function(){
      window._currentProfile = null;
      window._isAdmin = false;
      return null;
    });
}

function loadGlobalRates(){
  return db().collection('rates').doc('global').get()
    .then(function(snap){
      if(!snap || !snap.exists) return;
      const data = snap.data() || {};
      const res = parseFloat(data.residentialRate);
      const com = parseFloat(data.commercialRate);
      const ind = parseFloat(data.industrialRate);
      if(!isNaN(res)) $('resRate').value = res.toFixed(2);
      if(!isNaN(com)) $('comRate').value = com.toFixed(2);
      if(!isNaN(ind)) $('indRate').value = ind.toFixed(2);
      saveRatesLocally();
      updateRateByConnectionType();
    })
    .catch(function(){});
}

function saveGlobalRates(){
  if(!window._isAdmin) return alert('Only admins can update global tariff rates.');
  const res = parseFloat($('admin-res-rate').value);
  const com = parseFloat($('admin-com-rate').value);
  const ind = parseFloat($('admin-ind-rate').value);
  if(isNaN(res) || isNaN(com) || isNaN(ind)) return alert('Please enter valid rate values.');

  db().collection('rates').doc('global').set({
    id: 'global',
    residentialRate: res,
    commercialRate: com,
    industrialRate: ind,
    updatedBy: window._currentUser ? window._currentUser.uid : null,
    updatedAt: serverTimestamp()
  }).then(function(){
    $('resRate').value = res.toFixed(2);
    $('comRate').value = com.toFixed(2);
    $('indRate').value = ind.toFixed(2);
    saveRatesLocally();
    updateRateByConnectionType();
    alert('Global tariff rates updated.');
  }).catch(function(e){
    alert('Could not update rates: ' + (e.message || 'Unknown error'));
  });
}

function renderAdminUsers(){
  const searchEl = $('admin-user-search');
  const search = searchEl ? searchEl.value.trim().toLowerCase() : '';
  const list = (window._adminData.users || []).filter(function(u){
    if(!search) return true;
    const name = String(u.name || '').toLowerCase();
    const email = String(u.email || '').toLowerCase();
    return name.indexOf(search) !== -1 || email.indexOf(search) !== -1;
  });

  $('admin-users-list').innerHTML = list.slice(0,20).map(function(u){
    const uid = escHtml(u.userId || '');
    return '<div class="admin-item">' +
      '<div class="admin-item-main">' +
        '<span class="k">'+escHtml(u.name || 'User')+'</span>' +
        '<span class="admin-sub">'+escHtml(u.email || '')+'</span>' +
      '</div>' +
      '<div class="admin-actions">' +
        '<span class="v">'+(u.isAdmin ? 'Admin' : 'User')+'</span>' +
        '<button class="admin-mini-btn" onclick="toggleUserAdmin(\''+uid+'\','+(u.isAdmin ? 'true' : 'false')+')">'+(u.isAdmin ? 'Revoke' : 'Make Admin')+'</button>' +
      '</div>' +
    '</div>';
  }).join('') || '<div class="admin-empty">No matching users.</div>';
}

function renderAdminReviews(){
  $('admin-reviews-list').innerHTML = (window._adminData.reviews || []).slice(0,20).map(function(r){
    const rid = escHtml(r.id || '');
    return '<div class="admin-item">' +
      '<div class="admin-item-main">' +
        '<span class="k">'+escHtml(r.userName || 'User')+' · '+('★'.repeat(r.rating||0))+'</span>' +
        '<span class="admin-sub">'+escHtml(r.title || 'Review')+'</span>' +
      '</div>' +
      '<div class="admin-actions">' +
        '<button class="admin-mini-btn danger" onclick="deleteAdminReview(\''+rid+'\')">Delete</button>' +
      '</div>' +
    '</div>';
  }).join('') || '<div class="admin-empty">No reviews yet.</div>';
}

function renderAdminLoans(){
  $('admin-loans-list').innerHTML = (window._adminData.loans || []).slice(0,20).map(function(l){
    const lid = escHtml(l.id || '');
    const status = escHtml((l.status || 'pending').toLowerCase());
    return '<div class="admin-item">' +
      '<div class="admin-item-main">' +
        '<span class="k">'+escHtml(l.applicantName || 'Applicant')+'</span>' +
        '<span class="admin-sub">'+escHtml(l.mobile || '')+' · ₹'+((l.billAmount||0).toFixed ? l.billAmount.toFixed(2) : l.billAmount)+'</span>' +
      '</div>' +
      '<div class="admin-actions">' +
        '<select id="loan-status-'+lid+'" class="admin-mini-select">' +
          '<option value="pending" '+(status==='pending'?'selected':'')+'>Pending</option>' +
          '<option value="approved" '+(status==='approved'?'selected':'')+'>Approved</option>' +
          '<option value="rejected" '+(status==='rejected'?'selected':'')+'>Rejected</option>' +
        '</select>' +
        '<button class="admin-mini-btn" onclick="updateLoanStatus(\''+lid+'\')">Save</button>' +
      '</div>' +
    '</div>';
  }).join('') || '<div class="admin-empty">No loan applications yet.</div>';
}

function toggleUserAdmin(userId, currentIsAdmin){
  if(!window._isAdmin) return;
  if(!window._supa) return alert('Admin action needs Supabase connection.');
  const next = !currentIsAdmin;
  window._supa.from('profiles').update({ is_admin: next }).eq('user_id', userId)
    .then(function(res){
      if(res.error) throw res.error;
      loadAdminPanel();
    })
    .catch(function(e){
      alert('Could not update role: ' + (e.message || 'Unknown error'));
    });
}

function deleteAdminReview(reviewId){
  if(!window._isAdmin) return;
  if(!window._supa) return alert('Admin action needs Supabase connection.');
  if(!confirm('Delete this review?')) return;
  window._supa.from('reviews').delete().eq('id', reviewId)
    .then(function(res){
      if(res.error) throw res.error;
      loadAdminPanel();
    })
    .catch(function(e){
      alert('Could not delete review: ' + (e.message || 'Unknown error'));
    });
}

function updateLoanStatus(loanId){
  if(!window._isAdmin) return;
  if(!window._supa) return alert('Admin action needs Supabase connection.');
  const el = $('loan-status-'+loanId);
  if(!el) return;
  const status = el.value;
  window._supa.from('loans').update({ status: status }).eq('id', loanId)
    .then(function(res){
      if(res.error) throw res.error;
      loadAdminPanel();
    })
    .catch(function(e){
      alert('Could not update loan status: ' + (e.message || 'Unknown error'));
    });
}

function loadAdminPanel(){
  if(!window._isAdmin){
    $('admin-content').innerHTML = '<div class="history-empty">Admin access required.</div>';
    return;
  }

  $('admin-content').innerHTML = '<div class="loading-msg" style="grid-column:1/-1;">⚡ Loading admin dashboard...</div>';

  Promise.all([
    db().collection('users').orderBy('createdAt','desc').get(),
    db().collection('analyses').orderBy('savedAt','desc').get(),
    db().collection('reviews').orderBy('createdAt','desc').get(),
    db().collection('payments').orderBy('createdAt','desc').get(),
    db().collection('loans').orderBy('createdAt','desc').get(),
    db().collection('rates').doc('global').get()
  ]).then(function(results){
    const users = results[0].docs.map(function(d){ return Object.assign({ userId: d.id }, d.data()); });
    const analyses = results[1].docs.map(function(d){ return d.data(); });
    const reviews = results[2].docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); });
    const payments = results[3].docs.map(function(d){ return d.data(); });
    const loans = results[4].docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); });
    const ratesSnap = results[5];
    const rates = ratesSnap && ratesSnap.exists ? ratesSnap.data() : {};

    window._adminData = { users: users, analyses: analyses, reviews: reviews, payments: payments, loans: loans };

    $('admin-stat-users').textContent = String(users.length);
    $('admin-stat-analyses').textContent = String(analyses.length);
    $('admin-stat-reviews').textContent = String(reviews.length);
    $('admin-stat-payments').textContent = String(payments.length);
    $('admin-stat-loans').textContent = String(loans.length);

    $('admin-res-rate').value = ((parseFloat(rates.residentialRate) || parseFloat($('resRate').value) || 6.5)).toFixed(2);
    $('admin-com-rate').value = ((parseFloat(rates.commercialRate) || parseFloat($('comRate').value) || 14.03)).toFixed(2);
    $('admin-ind-rate').value = ((parseFloat(rates.industrialRate) || parseFloat($('indRate').value) || 10.78)).toFixed(2);

    renderAdminUsers();
    renderAdminReviews();
    renderAdminLoans();
    $('admin-content').innerHTML = '';
  }).catch(function(e){
    $('admin-content').innerHTML = '<div class="history-empty" style="color:#f08080;">⚠️ Admin data could not load: '+(e.message || 'Unknown error')+'</div>';
  });
}

// ─────────────────────────────────────────────
//  REVIEWS
// ─────────────────────────────────────────────
var selectedRating = 0;

function setRating(val){
  selectedRating = val;
  document.querySelectorAll('.star-btn').forEach(function(b,i){ b.classList.toggle('selected', i<val); });
}

function submitReview(){
  const u = window._currentUser;
  if(!u) return showAlert('review-error','You must be logged in.');
  if(!selectedRating) return showAlert('review-error','Please select a star rating.');

  const title    = $('review-title').value.trim();
  const body     = $('review-body').value.trim();
  const category = $('review-category').value;

  if(!title) return showAlert('review-error','Please enter a review title.');
  if(!body)  return showAlert('review-error','Please write your review.');

  setLoading('review-spinner','review-btn-text',true);

  db().collection('reviews').add({
    userId:    u.uid,
    userName:  u.displayName || u.email.split('@')[0],
    rating:    selectedRating,
    category:  category,
    title:     title,
    body:      body,
    createdAt: serverTimestamp()
  }).then(function(){
    setLoading('review-spinner','review-btn-text',false);
    showAlert('review-success','Thank you! Your review has been saved.','success');
    $('review-title').value = '';
    $('review-body').value  = '';
    setRating(0);
    loadReviews();
  }).catch(function(e){
    setLoading('review-spinner','review-btn-text',false);
    var msg = (e && e.message) ? e.message : 'Please try again.';
    if(/row-level security policy/i.test(msg)){
      msg = 'Session expired or not verified. Please sign in again, then retry.';
    }
    showAlert('review-error','Failed to submit: ' + msg);
  });
}

function loadReviews(){
  $('reviews-container').innerHTML = '<div class="loading-msg">⚡ Loading reviews...</div>';

  db().collection('reviews').orderBy('createdAt','desc').get()
    .then(function(snap){
      const reviews = snap.docs.map(function(d){ return Object.assign({id:d.id}, d.data()); });

      if(reviews.length > 0){
        const avg = (reviews.reduce(function(s,r){return s+r.rating;},0)/reviews.length).toFixed(1);
        const counts=[0,0,0,0,0];
        reviews.forEach(function(r){ counts[r.rating-1]++; });
        const barsHtml = [5,4,3,2,1].map(function(n){
          return '<div class="rating-bar-row"><span class="rating-bar-lbl">'+n+'</span><div class="rating-bar-track"><div class="rating-bar-fill" style="width:'+((counts[n-1]/reviews.length*100).toFixed(0))+'%"></div></div><span class="rating-bar-cnt">'+counts[n-1]+'</span></div>';
        }).join('');
        $('rating-summary-wrap').innerHTML =
          '<div class="rating-top"><div class="big-avg">'+avg+'</div><div class="rating-bars">'+barsHtml+'</div><div class="total-badge"><span class="num">'+reviews.length+'</span><span class="lbl">Reviews</span></div></div>' +
          '<div class="avg-stars">'+'★'.repeat(Math.round(parseFloat(avg)))+'☆'.repeat(5-Math.round(parseFloat(avg)))+'</div>';
      } else {
        $('rating-summary-wrap').innerHTML = '';
      }

      if(reviews.length === 0){
        $('reviews-container').innerHTML = '<div class="no-reviews">No reviews yet. Be the first! 🌟</div>';
        return;
      }

      $('reviews-container').innerHTML = reviews.map(function(r){
        return '<div class="review-card">' +
          '<div class="review-card-header"><span class="reviewer-name">'+escHtml(r.userName)+'</span><span class="review-date">'+fmtDate(r.createdAt)+'</span></div>' +
          '<div class="review-stars">'+'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+'</div>' +
          '<div style="font-weight:600;font-size:13px;color:var(--text);margin-bottom:5px;">'+escHtml(r.title)+'</div>' +
          '<div class="review-text">'+escHtml(r.body)+'</div>' +
          '<span class="review-category-tag">'+escHtml(r.category)+'</span></div>';
      }).join('');
    })
    .catch(function(e){
      $('reviews-container').innerHTML = '<div class="no-reviews" style="color:#f08080;">⚠️ Could not load reviews: '+e.message+'</div>';
    });
}

// ─────────────────────────────────────────────
//  HISTORY
// ─────────────────────────────────────────────
function showSaveToast(){
  const t = $('save-toast');
  t.classList.add('show');
  setTimeout(function(){ t.classList.remove('show'); }, 3000);
}

function saveAnalysisToHistory(appliances, monthly, daily, cost, co2, score){
  const u = window._currentUser;
  if(!u) return;
  const rate        = parseFloat($('rate').value)||6.5;
  const name        = $('name').value||'';
  const consumerId  = $('consumer-id').value||'';
  const address     = $('address').value||'';
  const billingMonth= getBillingMonth();
  const connType    = $('connection-type').value||'residential';

  db().collection('analyses').add({
    userId: u.uid, name: name, consumerId: consumerId, address: address,
    billingMonth: billingMonth, connType: connType, rate: rate,
    daily: daily, monthly: monthly, cost: cost, co2: co2, score: score,
    appliances: appliances,
    savedAt: serverTimestamp()
  }).then(function(){ showSaveToast(); })
    .catch(function(e){ console.warn('Could not save history:', e.message); });
}

function loadHistory(){
  const u = window._currentUser;
  if(!u){ $('history-grid').innerHTML='<div class="history-empty">Please log in to see your history.</div>'; return; }
  $('history-grid').innerHTML='<div class="loading-msg" style="grid-column:1/-1;">⚡ Loading your history...</div>';
  $('history-count-badge').textContent='Loading...';

  db().collection('analyses').where('userId','==',u.uid).get()
    .then(function(snap){
      const items = snap.docs
        .map(function(d){ return Object.assign({id:d.id}, d.data()); })
        .sort(function(a,b){
          var ta = a.savedAt ? (a.savedAt._ts ? a.savedAt.ms : (a.savedAt.toMillis ? a.savedAt.toMillis() : 0)) : 0;
          var tb = b.savedAt ? (b.savedAt._ts ? b.savedAt.ms : (b.savedAt.toMillis ? b.savedAt.toMillis() : 0)) : 0;
          return tb - ta;
        });

      $('history-count-badge').textContent = items.length + ' Analysis' + (items.length!==1?'es':'');

      if(items.length === 0){
        $('history-grid').innerHTML='<div class="history-empty">📊 No analyses saved yet.<br><br>Run an analysis on the Analyzer page — it will appear here automatically.</div>';
        return;
      }

      $('history-grid').innerHTML = items.map(function(item){
        const dt = item.savedAt ? fmtDate(item.savedAt) : 'Recently';
        const monthLabel = item.billingMonth ? new Date(item.billingMonth+'-01').toLocaleDateString('en-IN',{month:'long',year:'numeric'}) : '—';
        const appList = (item.appliances||[]).slice(0,4).map(function(a){return a.name;}).join(', ');
        const moreCount = (item.appliances||[]).length > 4 ? ' +' + (item.appliances.length-4) + ' more' : '';
        return '<div class="history-card">' +
          '<div class="history-card-date">Saved on '+dt+'</div>' +
          '<div class="history-card-month">📅 '+monthLabel+'</div>' +
          (item.name ? '<div class="history-card-name">👤 '+escHtml(item.name)+(item.consumerId?' · '+escHtml(item.consumerId):'' )+'</div>' : '') +
          '<div class="history-card-stats">' +
            '<div class="hstat"><span class="hstat-val">'+((item.monthly||0).toFixed(1))+'</span><span class="hstat-lbl">kWh/mo</span></div>' +
            '<div class="hstat"><span class="hstat-val">'+((item.co2||0).toFixed(1))+'</span><span class="hstat-lbl">kg CO₂</span></div>' +
            '<div class="hstat"><span class="hstat-val">'+(item.score||'—')+'</span><span class="hstat-lbl">Score</span></div>' +
            '<div class="hstat"><span class="hstat-val">₹'+((item.rate||6.5).toFixed(2))+'</span><span class="hstat-lbl">Rate</span></div>' +
          '</div>' +
          '<div class="history-card-appliances">🔌 '+escHtml(appList)+moreCount+'</div>' +
          '<div class="history-card-total"><span class="history-card-total-label">Total Bill</span><span class="history-card-total-val">₹'+((item.cost||0).toFixed(2))+'</span></div>' +
        '</div>';
      }).join('');
    })
    .catch(function(e){
      $('history-grid').innerHTML='<div class="history-empty" style="color:#f08080;">⚠️ Could not load history: '+e.message+'</div>';
      $('history-count-badge').textContent='Error';
    });
}

// ─────────────────────────────────────────────
//  ENERGY ANALYZER
// ─────────────────────────────────────────────
const defaultAppliances = [
  {name:'BULB',watts:25,hours:1},
  {name:'BULB',watts:25,hours:1},
  {name:'K BULB',watts:40,hours:5},
  {name:'CFL',watts:20,hours:2},
  {name:'TUBE LIGHT',watts:20,hours:2},
  {name:'BULB',watts:60,hours:1},
  {name:'BEDROOM BULB',watts:40,hours:5},
  {name:'FAN',watts:30,hours:2},
  {name:'FAN',watts:30,hours:2},
  {name:'FAN',watts:50,hours:10},
  {name:'IRON',watts:750,hours:0.5},
  {name:'GEYSER',watts:2000,hours:1},
  {name:'AC',watts:1800,hours:2},
  {name:'FRIDGE',watts:165,hours:24},
  {name:'WASHING MACHINE',watts:200,hours:0.5},
  {name:'OVEN',watts:300,hours:0.5},
  {name:'TOASTER',watts:1000,hours:0.5},
  {name:'MIXER',watts:200,hours:0.5},
  {name:'TV',watts:150,hours:3},
  {name:'COMPUTER',watts:200,hours:4},
  {name:'WATER PURIFIER',watts:750,hours:5},
  {name:'INVERTER',watts:480,hours:24},
];
const industrialAppliances = [
  {name:'PUMP MOTOR',watts:5,hours:12},
  {name:'AIR COMPRESSOR',watts:7.5,hours:8},
  {name:'INDUSTRIAL BLOWER',watts:10,hours:10},
  {name:'CONVEYOR MOTOR',watts:3,hours:14},
  {name:'CNC MACHINE',watts:15,hours:8},
  {name:'LATHE MACHINE',watts:7.5,hours:8},
  {name:'MILLING MACHINE',watts:10,hours:8},
  {name:'HYDRAULIC PRESS',watts:20,hours:6},
  {name:'WELDING MACHINE',watts:12,hours:6},
  {name:'COOLING TOWER MOTOR',watts:15,hours:12},
  {name:'CHILLER COMPRESSOR',watts:25,hours:10},
  {name:'EXHAUST FAN (INDUSTRIAL)',watts:2,hours:14},
  {name:'DUST COLLECTOR MOTOR',watts:5,hours:10},
  {name:'HOIST/CRANE MOTOR',watts:10,hours:4},
  {name:'GENERATOR SET (MOTOR LOAD)',watts:30,hours:5},
];
var applianceCount = 0;
var _lastApplianceConnType = null;

function getConnectionType(){
  const el = $('connection-type');
  return el ? (el.value || 'residential') : 'residential';
}

function isIndustrialConnection(){
  return getConnectionType() === 'industrial';
}

function getPowerUnitLabel(){
  return isIndustrialConnection() ? 'HP' : 'Watts';
}

function getPowerPlaceholder(){
  return isIndustrialConnection() ? 'HP' : 'Watts';
}

function getPowerInKw(power){
  return isIndustrialConnection() ? (power * 0.746) : (power / 1000);
}

function updatePowerUnitUI(){
  const header = $('power-unit-header');
  if(header) header.textContent = getPowerUnitLabel();
  document.querySelectorAll('.app-watts').forEach(function(input){
    input.placeholder = getPowerPlaceholder();
  });
}

function loadIndustrialAppliances(){
  const list = $('appliance-list');
  if(!list) return;
  list.innerHTML = '';
  applianceCount = 0;
  industrialAppliances.forEach(function(a){ addAppliance(a.name, a.watts, a.hours); });
}

function loadDefaultAppliances(){
  const list = $('appliance-list');
  if(!list) return;
  list.innerHTML = '';
  applianceCount = 0;
  defaultAppliances.forEach(function(a){ addAppliance(a.name, a.watts, a.hours); });
}

function onConnectionTypeUpdated(connectionType){
  updatePowerUnitUI();
  const prev = _lastApplianceConnType;
  if(connectionType === 'industrial' && prev !== 'industrial') loadIndustrialAppliances();
  if(connectionType !== 'industrial' && prev === 'industrial') loadDefaultAppliances();
  _lastApplianceConnType = connectionType;
}
window.onConnectionTypeUpdated = onConnectionTypeUpdated;

function addAppliance(name,watts,hours){
  name  = name  || '';
  watts = watts || '';
  hours = hours || '';
  const list = $('appliance-list');
  const id = applianceCount++;
  const row = document.createElement('div');
  row.className='appliance-row'; row.id='app-'+id;
  row.innerHTML =
    '<input type="text" placeholder="AC, Fan..." value="'+name+'" class="app-name"/>'+
    '<input type="number" placeholder="'+getPowerPlaceholder()+'" value="'+watts+'" class="app-watts" min="0" inputmode="numeric"/>'+
    '<input type="number" placeholder="Hrs" value="'+hours+'" class="app-hours" min="0" max="24" step="0.5" inputmode="decimal"/>'+
    '<button class="btn-remove" onclick="removeAppliance(\'app-'+id+'\')" type="button">✕</button>';
  list.appendChild(row);
}

function removeAppliance(id){ const el=$(id); if(el)el.remove(); }

function getAppliances(){
  const apps=[];
  document.querySelectorAll('.appliance-row').forEach(function(row){
    const name  = row.querySelector('.app-name').value.trim();
    const watts = parseFloat(row.querySelector('.app-watts').value)||0;
    const hours = parseFloat(row.querySelector('.app-hours').value)||0;
    if(name&&watts>0) apps.push({name:name,watts:watts,hours:hours});
  });
  return apps;
}

function analyze(){
  const appliances=getAppliances();
  // Allow zero usage — fixed charges still apply
  const rate=parseFloat($('rate').value)||6.5;
  var daily=0;
  appliances.forEach(function(a){daily+=getPowerInKw(a.watts)*a.hours;});
  const monthly=daily*30, cost=monthly*rate, co2=monthly*0.82;
  animVal('stat-daily',0,daily,function(x){return x.toFixed(2);});
  animVal('stat-monthly',0,monthly,function(x){return x.toFixed(2);});
  setTimeout(function(){$('stat-cost').textContent='₹'+cost.toFixed(2);},400);
  animVal('stat-co2',0,co2,function(x){return x.toFixed(1);});
  renderChart(appliances,rate);
  const score=getScore(appliances,monthly);
  $('efficiency-score').textContent=score;
  setTimeout(function(){$('efficiency-fill').style.width=score+'%';},200);
  $('ai-tips-container').innerHTML=genTips(appliances,monthly,rate).map(function(t){
    return '<div class="ai-tip"><span class="tip-icon">'+t.icon+'</span>'+t.text+'</div>';
  }).join('');
  $('ai-analysis').style.display='block';
  $('bill-output').style.display='none';
  saveAnalysisToHistory(appliances, monthly, daily, cost, co2, score);
}

function animVal(id,start,end,fmt){
  const el=$(id),dur=700,st=performance.now();
  (function upd(now){
    const t=Math.min((now-st)/dur,1),e=1-Math.pow(1-t,3);
    el.textContent=fmt(start+(end-start)*e);
    if(t<1)requestAnimationFrame(upd);
  })(performance.now());
}

function renderChart(apps,rate){
  const chart=$('bar-chart');
  const max=Math.max.apply(null,apps.map(function(a){return (getPowerInKw(a.watts)*a.hours*30);}));
  chart.innerHTML=apps.map(function(a){
    const kwh=(getPowerInKw(a.watts)*a.hours*30),pct=max>0?(kwh/max)*100:0;
    return '<div class="bar-wrap"><div class="bar-val">'+kwh.toFixed(1)+'</div><div class="bar" style="height:'+pct+'%"></div><div class="bar-label">'+a.name+'</div></div>';
  }).join('');
}

function getScore(apps,monthly){
  var s=100;
  if(monthly>500)s-=30; else if(monthly>300)s-=20; else if(monthly>150)s-=10;
  apps.forEach(function(a){
    if(a.name.toLowerCase().includes('ac')&&a.hours>8)s-=10;
    if(a.name.toLowerCase().includes('geyser')&&a.hours>2)s-=8;
    if(a.hours>20&&getPowerInKw(a.watts)>0.2)s-=5;
  });
  return Math.max(10,Math.min(100,s));
}

function genTips(apps,monthly,rate){
  const tips=[];
  tips.push(monthly>300
    ?{icon:'⚠️',text:'Monthly usage '+monthly.toFixed(1)+' kWh is above the 250 kWh national average.'}
    :{icon:'✅',text:'Great! Your '+monthly.toFixed(1)+' kWh/month is below average.'});
  const ac=apps.find(function(a){return a.name.toLowerCase().includes('ac')||a.name.toLowerCase().includes('air');});
  if(ac)tips.push({icon:'❄️',text:'Your AC costs ~₹'+((getPowerInKw(ac.watts)*ac.hours*30)*rate).toFixed(0)+'/month. Setting 24°C saves up to 24%.'});
  tips.push({icon:'🔌',text:'Standby devices waste 10–15% extra power. Use smart plugs to cut phantom load.'});
  if(monthly>200)tips.push({icon:'☀️',text:'A 2 kW solar panel could save ~₹'+(monthly*0.4*rate).toFixed(0)+'/month.'});
  tips.push({icon:'🕐',text:'Run heavy appliances 10 PM–6 AM for off-peak tariff savings.'});
  return tips;
}

function generateBill(){
  const apps=getAppliances()||[],rate=parseFloat($('rate').value)||6.5;
  const name=$('name').value||'N/A', cid=$('consumer-id').value||'N/A';
  const addr=$('address').value||'N/A', conn=$('connection-type').value;
  const month=getBillingMonth();
  var daily=0; apps.forEach(function(a){daily+=getPowerInKw(a.watts)*a.hours;});
  const monthly=daily*30;
  const ec=monthly*rate;
  const transmission=ec*0.12;
  // MSEDCL Maharashtra rates based on connection type
  const connType=$('connection-type').value||'residential';
  const meterRent = connType==='industrial' ? 50 : connType==='commercial' ? 25 : 10;
  const fixedService = connType==='industrial' ? 500 : connType==='commercial' ? 200 : 75;
  const taxable=ec+transmission+meterRent+fixedService;
  const gst=taxable*0.18;
  const duty=ec*0.02;
  const total=taxable+gst+duty;
  $('b-name').textContent=name; $('b-id').textContent=cid; $('b-address').textContent=addr;
  $('b-conn').textContent=conn.charAt(0).toUpperCase()+conn.slice(1);
  $('b-rate').textContent='₹'+rate.toFixed(2)+'/kWh';
  $('b-billdate').textContent=new Date().toLocaleDateString('en-IN');
  if(month){
    const d=new Date(month+'-01'),end=new Date(d.getFullYear(),d.getMonth()+1,0);
    $('bill-date-range').textContent='Billing Period: '+d.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'})+' — '+end.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});
  }
  const unitLabel = getPowerUnitLabel();
  $('b-appliances').innerHTML=apps.map(function(a){
    const kwh=(getPowerInKw(a.watts)*a.hours*30),cost=kwh*rate;
    return '<div class="appliance-bill-item"><span>'+a.name+' ('+a.watts+unitLabel+' × '+a.hours+'h/day)</span><span>'+kwh.toFixed(2)+' kWh — ₹'+cost.toFixed(2)+'</span></div>';
  }).join('');
  $('b-units').textContent=monthly.toFixed(2)+' kWh';
  $('b-energy-charge').textContent='₹'+ec.toFixed(2);
  $('b-transmission').textContent='₹'+transmission.toFixed(2);
  $('b-meter-rent').textContent='₹'+meterRent.toFixed(2);
  $('b-fixed').textContent='₹'+fixedService.toFixed(2);
  $('b-gst').textContent='₹'+gst.toFixed(2);
  $('b-duty').textContent='₹'+duty.toFixed(2);
  $('b-total').textContent='₹'+total.toFixed(2);
  const tipArr=['Use LED bulbs to save up to 80% on lighting.','Set AC to 24°C for optimal efficiency.','Unplug chargers when not in use.','Consider a solar water heater.'];
  $('b-ai-tip').textContent=tipArr[Math.floor(Math.random()*tipArr.length)];
  $('bill-output').style.display='block';
  $('bill-output').scrollIntoView({behavior:'smooth',block:'start'});

  // Draw barcode AFTER bill is visible so canvas has real dimensions
  setTimeout(function(){
    var barcodeData = 'MSPS' + cid.replace(/[^A-Z0-9]/gi,'').toUpperCase() + String(Math.round(total)) + new Date().getFullYear();
    drawBarcode('bill-barcode-canvas', barcodeData);
    $('barcode-ref-text').textContent = barcodeData;
    calcEMI();
    setTimeout(showReviewPopup, 3000);
  }, 80);
}

function exportCSV(){
  const apps=getAppliances(),rate=parseFloat($('rate').value)||6.5;
  const unitLabel = getPowerUnitLabel();
  var csv='Appliance,Power ('+unitLabel+'),Hours/Day,Monthly kWh,Monthly Cost (INR)\n';
  var tk=0,tc=0;
  apps.forEach(function(a){const k=(getPowerInKw(a.watts)*a.hours*30),c=k*rate;tk+=k;tc+=c;csv+='"'+a.name+'",'+a.watts+','+a.hours+','+k.toFixed(2)+','+c.toFixed(2)+'\n';});
  csv+='"TOTAL",,,'+tk.toFixed(2)+','+tc.toFixed(2)+'\n';
  const b=new Blob([csv],{type:'text/csv'}),u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download='energy_report.csv';a.click();URL.revokeObjectURL(u);
}

function downloadBillHTML(){
  // Check bill has been generated
  if($('b-total').textContent === '₹0.00' || $('b-total').textContent === '') {
    alert('⚠️ Please generate a bill first before downloading.');
    return;
  }

  // Capture barcode canvas as base64 image
  var barcodeImg = '';
  var canvas = $('bill-barcode-canvas');
  if(canvas){ try{ barcodeImg = canvas.toDataURL('image/png'); }catch(e){} }

  // Collect all bill data from the DOM
  var name      = $('b-name').textContent;
  var cid       = $('b-id').textContent;
  var address   = $('b-address').textContent;
  var conn      = $('b-conn').textContent;
  var rate      = $('b-rate').textContent;
  var billdate  = $('b-billdate').textContent;
  var daterange = $('bill-date-range').textContent;
  var units     = $('b-units').textContent;
  var energy    = $('b-energy-charge').textContent;
  var fixed     = $('b-fixed').textContent;
  var gst       = $('b-gst').textContent;
  var duty      = $('b-duty').textContent;
  var total     = $('b-total').textContent;
  var aitip     = $('b-ai-tip').textContent;
  var barcodeRef= $('barcode-ref-text').textContent;
  var appHtml   = $('b-appliances').innerHTML;

  var html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<title>Energy Bill - MSPS</title>' +
    '<style>' +
      '*{box-sizing:border-box;margin:0;padding:0}' +
      'body{font-family:Arial,sans-serif;background:#fff;color:#111;padding:24px}' +
      '.bill-wrap{max-width:620px;margin:0 auto;border:2px solid #c9a84c;border-radius:10px;padding:24px;position:relative}' +
      '.top-bar{height:4px;background:linear-gradient(90deg,transparent,#c9a84c,transparent);border-radius:3px;margin-bottom:18px}' +
      '.co-name{text-align:center;font-size:15px;color:#b8860b;letter-spacing:2px;text-transform:uppercase;font-weight:700;margin-bottom:3px}' +
      '.co-sub{text-align:center;font-size:10px;color:#666;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:12px}' +
      'h2{text-align:center;font-size:19px;color:#b8860b;font-weight:600;margin-bottom:4px}' +
      '.daterange{text-align:center;font-size:11px;color:#666;margin-bottom:14px}' +
      'hr{border:none;border-top:1px solid #ddd;margin:12px 0}' +
      'hr.dash{border-top:1px dashed #c9a84c}' +
      '.section-title{font-size:10px;font-weight:700;color:#666;letter-spacing:1.5px;text-transform:uppercase;margin:12px 0 6px}' +
      '.row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f0f0f0;font-size:12.5px}' +
      '.lbl{color:#555;font-weight:400}' +
      '.val{color:#111;font-weight:600;text-align:right}' +
      '.app-item{display:flex;justify-content:space-between;padding:4px 0;font-size:11px;border-bottom:1px dotted #e0d0a0;flex-wrap:wrap;gap:4px;color:#444}' +
      '.total-box{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:12px 16px;background:#fffbee;border:2px solid #c9a84c;border-radius:8px;font-size:18px;color:#b8860b;font-weight:700}' +
      '.barcode-wrap{text-align:center;margin:16px 0 8px;padding:12px;border:1px solid #eee;border-radius:8px;background:#fafafa}' +
      '.barcode-wrap img{max-width:280px;height:80px;display:block;margin:0 auto}' +
      '.barcode-ref{font-size:9px;color:#888;font-family:monospace;margin-top:4px;letter-spacing:1px}' +
      '.barcode-label{font-size:10px;color:#666;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:8px}' +
      '.tip-box{margin-top:14px;padding:10px 14px;background:#fffdf0;border-left:3px solid #c9a84c;border-radius:0 6px 6px 0;font-size:12px;color:#555}' +
      '.footer{text-align:center;margin-top:14px;font-size:9px;color:#aaa;letter-spacing:1.5px}' +
      '.print-btn{display:block;margin:20px auto 0;padding:12px 32px;background:#c9a84c;color:#fff;border:none;border-radius:6px;font-size:14px;font-weight:700;cursor:pointer;letter-spacing:1px}' +
      '@media print{.print-btn{display:none!important}body{padding:10px}}' +
    '</style></head><body>' +
    '<div class="bill-wrap">' +
      '<div class="top-bar"></div>' +
      '<div class="co-name">⚡ MSPS-Smart Volt Energy Solutions</div>' +
      '<div class="co-sub">Authorized Electricity Distribution — Smart Bill</div>' +
      '<h2>Energy Consumption Bill</h2>' +
      '<div class="daterange">' + daterange + '</div>' +
      '<hr>' +
      '<div class="section-title">Consumer Details</div>' +
      '<div class="row"><span class="lbl">Consumer Name</span><span class="val">' + name + '</span></div>' +
      '<div class="row"><span class="lbl">Consumer ID</span><span class="val">' + cid + '</span></div>' +
      '<div class="row"><span class="lbl">Address</span><span class="val">' + address + '</span></div>' +
      '<div class="row"><span class="lbl">Connection Type</span><span class="val">' + conn + '</span></div>' +
      '<div class="row"><span class="lbl">Rate per kWh</span><span class="val">' + rate + '</span></div>' +
      '<div class="row"><span class="lbl">Bill Date</span><span class="val">' + billdate + '</span></div>' +
      '<div class="section-title">Appliance Breakdown</div>' +
      '<div>' + appHtml + '</div>' +
      '<hr>' +
      '<div class="section-title">Charges</div>' +
      '<div class="row"><span class="lbl">Total Units Consumed</span><span class="val">' + units + '</span></div>' +
      '<div class="row"><span class="lbl">Energy Charges</span><span class="val">' + energy + '</span></div>' +
      '<div class="row"><span class="lbl">Fixed Charges (5%)</span><span class="val">' + fixed + '</span></div>' +
      '<div class="row"><span class="lbl">GST (18%)</span><span class="val">' + gst + '</span></div>' +
      '<div class="row"><span class="lbl">Electricity Duty (2%)</span><span class="val">' + duty + '</span></div>' +
      '<div class="total-box"><span>Total Amount Due</span><span>' + total + '</span></div>' +
      (barcodeImg
        ? '<div class="barcode-wrap"><div class="barcode-label">Payment Barcode</div><img src="' + barcodeImg + '" alt="Payment Barcode"><div class="barcode-ref">' + barcodeRef + '</div></div>'
        : '') +
      '<div class="tip-box">💡 AI Tip: ' + aitip + '</div>' +
      '<div class="footer">MSPS-Smart Volt Energy Solutions — Powered by AI Energy Analyzer v3.0</div>' +
      '<button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>' +
    '</div>' +
    '</body></html>';

  // Method 1: Try Blob download (works in most desktop browsers)
  try {
    var blob = new Blob([html], {type:'text/html;charset=utf-8'});
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href     = url;
    a.download = 'MSPS_Energy_Bill_' + (name||'Customer').replace(/\s+/g,'_') + '_' + new Date().toISOString().slice(0,10) + '.html';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
  } catch(e) {
    // Method 2: Fallback — open in new tab so user can Print → Save as PDF
    var w = window.open('', '_blank');
    if(w){ w.document.write(html); w.document.close(); }
    else { alert('⚠️ Pop-up blocked. Please allow pop-ups and try again, or use the Print Bill button instead.'); }
  }
}

function resetAll(){
  if(!confirm('Reset all data?'))return;
  $('appliance-list').innerHTML='';
  $('name').value=window._currentUser&&window._currentUser.displayName||'';
  $('consumer-id').value='';$('address').value='';
  $('connection-type').value='residential';
  updateRateByConnectionType();
  ['stat-daily','stat-monthly','stat-co2'].forEach(function(i){$(i).textContent='0.00';});
  $('stat-cost').textContent='₹0.00';
  $('ai-analysis').style.display='none';
  $('bill-output').style.display='none';
  $('bar-chart').innerHTML='<div style="color:var(--dim);font-size:11px;align-self:center;width:100%;text-align:center;font-weight:300;font-style:italic;">Add appliances and click Analyze to see chart</div>';
  loadDefaultAppliances();
}

// ─────────────────────────────────────────────
//  BARCODE GENERATOR (Code 128-style visual)
// ─────────────────────────────────────────────
function drawBarcode(canvasId, text){
  var canvas = $(canvasId);
  if(!canvas) return;

  // Make canvas larger for crisp rendering
  canvas.width  = 280;
  canvas.height = 80;

  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height;

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Build bar pattern from each character (Code-39 style widths)
  var bars = [];
  // Start quiet zone + guard
  bars.push({w:3, bar:true});
  bars.push({w:2, bar:false});
  bars.push({w:1, bar:true});
  bars.push({w:1, bar:false});

  for(var i = 0; i < text.length; i++){
    var c = text.charCodeAt(i);
    // 5 bars and 4 spaces per character, widths 1 or 2
    var pattern = [
      1 + (c >> 4 & 1),
      1,
      1 + (c >> 3 & 1),
      1,
      1 + (c >> 2 & 1),
      1,
      1 + (c >> 1 & 1),
      1,
      1 + (c & 1)
    ];
    for(var j = 0; j < pattern.length; j++){
      bars.push({w: pattern[j], bar: (j % 2 === 0)});
    }
    // inter-char gap
    bars.push({w:1, bar:false});
  }

  // End guard + quiet zone
  bars.push({w:1, bar:true});
  bars.push({w:1, bar:false});
  bars.push({w:2, bar:true});
  bars.push({w:3, bar:false});

  // Total width in units
  var totalUnits = bars.reduce(function(s,b){ return s + b.w; }, 0);
  var unitW = (W - 10) / totalUnits;
  var x = 5;
  var barH = H - 18;

  ctx.fillStyle = '#000000';
  bars.forEach(function(b){
    if(b.bar){
      ctx.fillRect(Math.round(x), 4, Math.max(1, Math.floor(b.w * unitW)), barH);
    }
    x += b.w * unitW;
  });

  // Reference number below barcode
  ctx.fillStyle = '#333333';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, H - 3);
}

// ─────────────────────────────────────────────
//  PAYMENT SYSTEM
// ─────────────────────────────────────────────
function onPayMethodChange(){
  const el = $('pay-method');
  if(!el) return;
  const v = el.value;
  $('pay-upi-section').style.display = (v==='upi') ? 'block' : 'none';
  $('pay-card-section').style.display = (v==='card') ? 'block' : 'none';
}

function processPayment(){
  const method = $('pay-method').value;
  const total = $('b-total').textContent || '₹0.00';
  const name = $('b-name').textContent || 'Customer';

  if(method === 'upi'){
    const upiId = $('pay-upi-id').value.trim();
    if(!upiId) return showPayAlert('Please enter your UPI ID.','error');
    if(!upiId.includes('@')) return showPayAlert('Please enter a valid UPI ID (e.g. 9876543210@upi).','error');
  }
  if(method === 'card'){
    const num = $('pay-card-num').value.replace(/\s/g,'');
    if(num.length < 16) return showPayAlert('Please enter a valid 16-digit card number.','error');
    if(!$('pay-card-exp').value.includes('/')) return showPayAlert('Please enter card expiry in MM/YY format.','error');
    if($('pay-card-cvv').value.length < 3) return showPayAlert('Please enter a valid CVV.','error');
  }

  setLoading('pay-spinner','pay-btn-text',true);
  setTimeout(function(){
    setLoading('pay-spinner','pay-btn-text',false);
    const txnId = 'MSPS' + Date.now().toString().slice(-8);
    showPayAlert('✅ Payment of '+total+' initiated! Transaction ID: '+txnId+'. You will receive a confirmation SMS shortly.','success');
    // Save payment if logged in
    const u = window._currentUser;
    if(u){
      const numericAmount = parseFloat(String(total).replace(/[^0-9.]/g,'')) || 0;
      db().collection('payments').add({
        userId: u.uid, name: name, amount: numericAmount,
        method: method, txnId: txnId, status: 'initiated',
        createdAt: serverTimestamp()
      }).catch(function(){});
    }
  }, 1800);
}

function showPayAlert(msg, type){
  const el = $('pay-alert');
  el.textContent = msg;
  el.className = 'alert alert-' + (type==='success'?'success':'error') + ' show';
  setTimeout(function(){ el.classList.remove('show'); }, 7000);
}

// ─────────────────────────────────────────────
//  EMI / LOAN CALCULATOR
// ─────────────────────────────────────────────
function calcEMI(){
  const totalText = $('b-total').textContent;
  const principal = parseFloat(totalText.replace(/[^0-9.]/g,''));
  if(!principal || principal <= 0){ $('emi-calc-result').style.display='none'; return; }
  const n = parseInt($('emi-tenure').value);
  const annualRate = parseFloat($('emi-rate').value);
  var emi, totalPayable, totalInterest;
  if(annualRate === 0){
    emi = principal / n;
    totalPayable = principal;
    totalInterest = 0;
  } else {
    const r = annualRate / 12 / 100;
    emi = principal * r * Math.pow(1+r,n) / (Math.pow(1+r,n)-1);
    totalPayable = emi * n;
    totalInterest = totalPayable - principal;
  }
  $('emi-monthly-val').textContent = '₹' + emi.toFixed(2);
  $('emi-total-val').textContent   = '₹' + totalPayable.toFixed(2);
  $('emi-interest-val').textContent= '₹' + totalInterest.toFixed(2);
  $('emi-calc-result').style.display = 'block';
}

function applyLoan(){
  const loanName = $('loan-name').value.trim();
  const mobile   = $('loan-mobile').value.trim();
  const total    = $('b-total').textContent || '₹0.00';
  const tenure   = $('emi-tenure').value;

  if(!loanName) return showLoanAlert('Please enter applicant name.','error');
  if(!mobile || mobile.length !== 10 || isNaN(mobile)) return showLoanAlert('Please enter a valid 10-digit mobile number.','error');

  calcEMI();

  setLoading('loan-spinner','loan-btn-text',true);
  setTimeout(function(){
    setLoading('loan-spinner','loan-btn-text',false);
    const appId = 'LOAN' + Date.now().toString().slice(-8);
    showLoanAlert('✅ Loan application submitted! App ID: '+appId+'. Our team will contact '+mobile+' within 24 hours for a '+tenure+'-month EMI plan on '+total+'.','success');
    const u = window._currentUser;
    if(u){
      const numericBillAmount = parseFloat(String(total).replace(/[^0-9.]/g,'')) || 0;
      db().collection('loans').add({
        userId: u.uid, applicantName: loanName, mobile: mobile,
        billAmount: numericBillAmount, tenure: parseInt(tenure), applicationId: appId,
        status: 'pending', createdAt: serverTimestamp()
      }).catch(function(){});
    }
  }, 2000);
}

function showLoanAlert(msg, type){
  const el = $('loan-alert');
  el.textContent = msg;
  el.className = 'alert alert-'+(type==='success'?'success':'error')+' show';
  setTimeout(function(){ el.classList.remove('show'); }, 8000);
}

// ─────────────────────────────────────────────
//  REVIEW POPUP
// ─────────────────────────────────────────────
var _reviewPopupShown = false;
function showReviewPopup(){
  if(_reviewPopupShown) return;
  _reviewPopupShown = true;
  const p = $('review-popup');
  p.style.display = 'flex';
}
function closeReviewPopup(goToReview){
  $('review-popup').style.display = 'none';
  if(goToReview) navigateTo('review');
}


window.addEventListener('DOMContentLoaded', function(){
  const dbBadge = document.querySelector('.db-badge');
  if (dbBadge) {
    if (window._dbMode === 'supabase') {
      dbBadge.innerHTML = '<span class="db-dot"></span> PostgreSQL (Supabase) Connected';
    } else {
      dbBadge.innerHTML = '<span class="db-dot"></span> Local Fallback Mode';
    }
  }

  // Populate year select
  const yearSel = $('year-select');
  const now = new Date();
  for(var y = now.getFullYear(); y >= now.getFullYear()-3; y--){
    const opt = document.createElement('option');
    opt.value = String(y); opt.textContent = String(y);
    yearSel.appendChild(opt);
  }
  $('month-select').value = String(now.getMonth()+1).padStart(2,'0');
  getBillingMonth();

  // Load default appliances
  loadDefaultAppliances();
  updatePowerUnitUI();

  // Load global rates from DB (if available)
  loadGlobalRates();

  // Auth state listener
  auth().onAuthStateChanged(function(user){
    window._currentUser = user;
    if(user){
      loadCurrentProfile().then(function(){
        navigateTo('app');
      });
    } else {
      window._currentProfile = null;
      window._isAdmin = false;
      navigateTo('login');
    }
  });
});
