/* Cycle tracker prototype v2. Accounts live only in this browser (localStorage).
   "AI" reading of free text is simulated with keyword matching. */
(function () {
  'use strict';
  var TOPICS = window.CYCLE_DATA.TOPICS, LIBRARY = window.CYCLE_DATA.LIBRARY;  var STORE = 'cycle-proto-v2';

  // ---------- Dates (local YYYY-MM-DD keys) ----------
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymd(k) { var p = k.split('-'); return [+p[0], +p[1] - 1, +p[2]]; }
  function parse(k) { var a = ymd(k); return new Date(a[0], a[1], a[2]); }
  function today() { return keyOf(new Date()); }
  function add(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); }
  function diff(a, b) { var x = ymd(a), y = ymd(b); return Math.round((Date.UTC(x[0], x[1], x[2]) - Date.UTC(y[0], y[1], y[2])) / 864e5); }
  function fmt(k, long) { var d = parse(k); return (long ? DL : DS)[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate(); }
  function relName(k) { var n = diff(k, today()); return n === 0 ? 'Today' : n === -1 ? 'Yesterday' : n === 1 ? 'Tomorrow' : DL[parse(k).getDay()]; }
  function relShort(k) { var n = diff(k, today()); return n === 0 ? 'today' : n === -1 ? 'yesterday' : fmt(k); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---------- Store ----------
  function blank() { return { accounts: {}, links: [], session: null }; }
  function load() { try { var r = localStorage.getItem(STORE); if (r) { var d = JSON.parse(r); if (d && d.accounts) return d; } } catch (e) { /* no storage */ } return blank(); }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { /* ignore */ } }
  var db = load();
  function me() { return db.session ? db.accounts[db.session] || null : null; }
  function uid() { return 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e4); }
  function linksAsOwner(id) { return db.links.filter(function (l) { return l.owner === id && db.accounts[l.supporter] && l.status !== 'declined'; }); }
  function linksAsSupporter(id) { return db.links.filter(function (l) { return l.supporter === id && db.accounts[l.owner]; }); }
  function relOf(l) { var sp = db.accounts[l.supporter]; return l.rel || (sp && sp.profile && sp.profile.relationship) || ''; }
  function linkBetween(owner, sup) { return db.links.filter(function (l) { return l.owner === owner && l.supporter === sup; })[0]; }
  function approvedOwners(id) { return linksAsSupporter(id).filter(function (l) { return l.status === 'approved'; }).map(function (l) { return l.owner; }); }
  function subject() {
    var m = me(); if (!m) return null;
    var owners = approvedOwners(m.id);
    if (m.type === 'support') { if (owners.indexOf(m.viewing) < 0) m.viewing = owners[0] || null; return m.viewing ? db.accounts[m.viewing] : null; }
    if (m.viewing && owners.indexOf(m.viewing) > -1) return db.accounts[m.viewing];
    m.viewing = m.id; return m;
  }
  function isOwn() { var m = me(), s = subject(); return !!(m && s && m.id === s.id); }
  function firstName(a) { return (a.name || '').trim().split(/\s+/)[0] || 'They'; }
  // Everyone the signed-in account can switch between with the "Viewing" button.
  function viewOptions() { var m = me(); if (!m) return []; return (m.type === 'cycle' ? [m.id] : []).concat(approvedOwners(m.id)); }
  function relWith(ownerId) { var m = me(), l = m && linkBetween(ownerId, m.id); return l ? relOf(l) : ''; }

  // ---------- What each kind of close relationship sees ----------
  // Rows are listed in priority order for that relationship.
  var VIEWS = {
    partner: { today: ['feel', 'help', 'together', 'snack'], cal: ['feel', 'help'], fc: ['help', 'together', 'snack'], fertile: true, focus: 'how they might feel, ways to help, plans together and the fertile window' },
    parent: { today: ['supplies', 'feel', 'checkin', 'help'], cal: ['supplies', 'checkin'], fc: ['supplies', 'checkin', 'help'], fertile: false, focus: 'when their period is due, supplies to have ready and gentle ways to check in' },
    friend: { today: ['plans', 'together', 'help'], cal: ['plans', 'together'], fc: ['plans', 'together', 'help'], fertile: false, focus: 'energy for plans, ideas to do together and ways to help' },
    roommate: { today: ['supplies', 'plans', 'snack', 'help'], cal: ['supplies', 'plans'], fc: ['supplies', 'plans', 'snack'], fertile: false, focus: 'when their period is due, shared supplies and snacks, and energy levels' },
    other: { today: ['feel', 'help', 'snack', 'together'], cal: ['feel', 'help'], fc: ['help', 'snack', 'together'], fertile: false, focus: 'how they might feel and ways to help' }
  };
  function relGroup(rel) { return { Partner: 'partner', Spouse: 'partner', Parent: 'parent', Friend: 'friend', Sibling: 'friend', Roommate: 'roommate' }[rel] || 'other'; }
  function viewFor(rel) { return VIEWS[relGroup(rel)]; }
  // The same focus text, worded for the person being supported.
  function focusForOwner(rel) { return viewFor(rel).focus.replace(/\bthey\b/g, 'you').replace(/\btheir\b/g, 'your'); }
  function relPhrase(rel) { return rel && rel !== 'Other' ? 'their ' + rel.toLowerCase() : 'someone close to them'; }

  // ---------- Cycle math ----------
  var anchorCache = {};
  function cfg(a) {
    var p = a.profile || {};
    var L = p.unsure || !p.cycleLen ? 28 : clamp(Math.round(+p.cycleLen) || 28, 18, 60);
    var P = p.periodUnsure || !p.periodLen ? 5 : clamp(Math.round(+p.periodLen) || 5, 1, 10);
    if (P > L - 8) P = L - 8;
    return { L: L, P: P };
  }
  function isStart(logs, d) {
    if (!logs[d] || logs[d].period !== 'Yes') return false;
    for (var j = 1; j <= 7; j++) { var x = logs[add(d, -j)]; if (x && x.period === 'Yes') return false; }
    return true;
  }
  function starts(a) {
    if (anchorCache[a.id]) return anchorCache[a.id];
    var logs = a.logs || {}, t = today(), list = [a.profile.lastPeriod || t];
    Object.keys(logs).forEach(function (d) { if (d <= t && isStart(logs, d) && list.indexOf(d) < 0) list.push(d); });
    list.sort();
    return (anchorCache[a.id] = list);
  }
  function anchor(a) { var l = starts(a); return l[l.length - 1]; }
  function anchorFor(a, k) { var l = starts(a), base = l[0]; l.forEach(function (d) { if (d <= k) base = d; }); return base; }
  function cyc(a, k) {
    var c = cfg(a), n = diff(k, anchorFor(a, k));
    var day = ((n % c.L) + c.L) % c.L + 1;
    var ov = Math.max(c.L - 14, c.P + 3);
    var phase = day <= c.P ? 'Period' : day < ov - 2 ? 'Follicular' : day <= ov + 1 ? 'Ovulation window' : 'Luteal';
    return { day: day, L: c.L, P: c.P, ov: ov, phase: phase, fertile: day > c.P && day >= ov - 5 && day <= ov + 1, until: day <= c.P ? 0 : c.L - day + 1 };
  }
  function stage(c) {
    if (c.phase === 'Period') return c.day <= 2 ? 'p1' : 'p2';
    if (c.phase === 'Follicular') return 'fol';
    if (c.phase === 'Ovulation window') return 'ov';
    return c.L - c.day < 7 ? 'late' : 'early';
  }
  var PHASE_LIB = { Period: 'menstrual', Follicular: 'follicular', 'Ovulation window': 'ovulation', Luteal: 'luteal' };
  var PHASE_NAME = { Period: 'menstrual', Follicular: 'follicular', 'Ovulation window': 'ovulation', Luteal: 'luteal' };
  var CONTENT = {
    p1: { feel: 'Cramps, lower energy, back ache', feelT: 'cramps', eat: 'Iron-rich foods like beans, spinach or lean meat, with vitamin C', move: 'Rest or a gentle walk; heat can ease cramps', sleep: '8 or more hours', help: 'Offer a heating pad or warm drink, and take a chore off their plate', snack: 'Warm tea, dark chocolate, water', together: 'A cozy night in', e: 1, why: 'Prostaglandins cause cramps early in a period, and blood loss can lower energy.' },
    p2: { feel: 'Cramps easing, energy slowly coming back', feelT: 'flow', eat: 'Iron-rich foods and plenty of water', move: 'Walking or gentle yoga', sleep: '7 to 9 hours', help: 'Keep plans low-key and flexible', snack: 'Fruit, nuts, water', together: 'A short walk', e: 2, why: 'Cramps usually ease after the first 2 to 3 days as prostaglandin levels fall.' },
    fol: { feel: 'Energy and mood often rising', feelT: 'energy', eat: 'Balanced meals with protein and whole grains', move: 'A good time for harder workouts', sleep: '7 to 9 hours', help: 'A great time for plans and activities together', snack: 'Whatever they love', together: 'Try something new or active', e: 4, why: 'Rising estrogen in the follicular phase is often linked with more energy and a better mood.' },
    ov: { feel: 'Often high energy; maybe a mild one-sided twinge or bloating', feelT: 'symptoms', eat: 'Fruits, vegetables and fiber', move: 'Energy is often highest; try a harder workout', sleep: '7 to 9 hours', help: 'Energy is often high, so a fun outing could be welcome', snack: 'Fresh fruit and veggies', together: 'An active outing', e: 5, why: 'Estrogen peaks around ovulation, and many people feel their most energetic.' },
    early: { feel: 'Mostly steady, with appetite starting to rise', feelT: 'cravings', eat: 'Complex carbs like oats, beans and whole grains', move: 'Moderate workouts', sleep: '7 to 9 hours', help: 'Check in on how they are feeling', snack: 'Whole-grain snacks, yogurt', together: 'A relaxed activity', e: 3, why: 'Progesterone rises after ovulation, which can raise appetite.' },
    late: { feel: 'Bloating, breast tenderness, cravings or mood changes', feelT: 'pms', eat: 'Magnesium and calcium: leafy greens, nuts, yogurt', move: 'About 30 minutes, gentle to moderate', sleep: '8 or more hours; sleep is often lighter', help: 'Be patient with mood changes; snacks and a quiet night in may help', snack: 'Dark chocolate, nuts, yogurt', together: 'A movie night or a calm walk', e: 2, why: 'In the late luteal phase, progesterone and estrogen fall, which is linked to PMS.' }
  };
  // Extra context shown when a "Today at a glance" row is expanded.
  var EXTRA = {
    p1: { feel: 'Prostaglandins make the uterus contract to shed its lining. That causes cramps, which can spread to the lower back, and blood loss plus poor sleep can leave you tired.', eat: 'You lose iron with each period. Pairing iron foods with vitamin C (citrus, peppers, tomatoes) helps your body absorb it, and water can ease bloating.', move: 'Gentle movement increases blood flow and eases cramps for some people, but resting is fine too. Heat on your belly or back relaxes the muscles.', sleep: 'Pain and low hormone levels can make sleep lighter. A heating pad and a cool, dark room can help you settle.', help: 'Small, practical help (a chore, a warm drink, a heating pad) often means more than advice. Ask what they need.', snack: 'Warm drinks can be soothing, and iron-rich snacks help replace what is lost. Dark chocolate is a favorite for many.', together: 'Low-effort plans like a movie or takeout let them rest without missing out.' },
    p2: { feel: 'Prostaglandin levels drop after the first couple of days, so cramps usually fade, and estrogen starts rising again.', eat: 'Keep replacing iron while you are still bleeding, and drink water to make up for fluid loss.', move: 'As energy returns, walking or yoga is an easy way to ease back into exercise.', sleep: 'Most adults need 7 to 9 hours. A steady bedtime helps your energy recover.', help: 'Energy is coming back, but they may still be tired. Keeping plans flexible helps.', snack: 'Water and iron-rich foods help them recover.', together: 'A short walk or a relaxed outing can feel good as cramps ease.' },
    fol: { feel: 'Estrogen rises as an egg matures. Many people notice more energy, a brighter mood and clearer skin.', eat: 'Protein and whole grains give steady fuel for the extra activity this phase often brings.', move: 'Many people feel stronger and recover faster now, so it can be a good time for harder workouts or trying something new.', sleep: '7 to 9 hours helps you make the most of the higher-energy days.', help: 'Many people feel energetic and social now, so it is a good time to make plans together.', snack: 'No special needs right now. Their usual favorites work.', together: 'Try something new or active, like a hike, a class or a day trip.' },
    ov: { feel: 'A surge of luteinizing hormone (LH) releases an egg. Some people feel a brief twinge on one side or notice clear, stretchy discharge.', eat: 'Fiber, fruits and vegetables support steady energy and digestion if you feel a little bloated.', move: 'Many people feel their strongest around ovulation, so it is a good day for a tougher workout if you feel up to it.', sleep: 'Energy is often high, but steady sleep keeps it going into the next phase.', help: 'Energy and mood are often high. A brief one-sided twinge is common and usually normal.', snack: 'Fresh fruit and veggies are easy go-tos.', together: 'An active outing or a social plan often fits well.' },
    early: { feel: 'After ovulation, progesterone rises. It can raise body temperature slightly and increase appetite.', eat: 'Complex carbs and protein keep blood sugar steady, which can head off cravings later in the cycle.', move: 'Moderate exercise like jogging, cycling or strength training usually feels good now.', sleep: 'Progesterone can make some people feel sleepier, so listen to your body.', help: 'Appetite may start to rise. A quick check-in on how they are feeling goes a long way.', snack: 'Filling snacks like whole-grain crackers or yogurt help steady energy.', together: 'Something relaxed, like cooking together or a board game.' },
    late: { feel: 'If there is no pregnancy, progesterone and estrogen fall in the days before a period. This drop is linked to PMS: bloating, tender breasts, cravings and mood changes.', eat: 'Research links calcium to milder PMS, and magnesium may help with bloating and mood. Cutting back on salt, caffeine and alcohol can also help.', move: 'Regular exercise is one of the best-studied ways to ease PMS. Even a short walk counts.', sleep: 'Body temperature runs a little higher before a period, which can make sleep lighter. A cool, dark room helps.', help: 'Falling hormones can bring PMS. Patience helps, and try not to brush off how they feel as "just hormones."', snack: 'Dark chocolate, nuts and yogurt contain magnesium and calcium, which may ease PMS.', together: 'A calm night in, a movie, or a gentle walk.' }
  };
  // Rows used only by close-relationship views, plus third-person versions of the explanations.
  var SUPPORT = {
    p1: { supplies: 'Period products, pain relief and a heating pad', checkin: 'Ask how they are feeling and if they need anything', plans: 'Energy is often low. Keep plans flexible and low-key' },
    p2: { supplies: 'Period products for a few more days', checkin: 'A quick message to see how they are doing', plans: 'Energy is coming back. Light plans work well' },
    fol: { supplies: 'Nothing special needed right now', checkin: 'A good time for a longer catch-up', plans: 'Energy is often good. A great time to make plans' },
    ov: { supplies: 'Nothing special needed right now', checkin: 'They are often feeling their best', plans: 'Energy is often at its highest. Active plans fit well' },
    early: { supplies: 'Nothing special needed yet', checkin: 'Check in on how they are feeling', plans: 'Energy is usually steady' },
    late: { supplies: 'Their period may start soon. Make sure products and pain relief are stocked', checkin: 'Be patient and gentle if they seem off', plans: 'Energy may dip. Calm plans are a safe bet' }
  };
  var EXTRA_THEM = {
    p1: { feel: 'Chemicals called prostaglandins make the uterus contract to shed its lining. That causes cramps, which can spread to the lower back, and blood loss plus poor sleep can leave them tired.', supplies: 'Having pads or tampons, pain relief and a heating pad on hand means they don\'t have to go looking when they feel worst.', checkin: 'A short, low-pressure check-in shows you care without making them explain how they feel.', plans: 'The first days of a period are often the hardest. Being flexible if they cancel or want a quiet night helps a lot.' },
    p2: { feel: 'Prostaglandin levels drop after the first couple of days, so cramps usually fade and energy starts to return.', supplies: 'Bleeding usually lasts 2 to 7 days, so they may still need products for a few more days.', checkin: 'They may be feeling better but still a little tired.', plans: 'As cramps ease, short outings usually feel fine again.' },
    fol: { feel: 'Estrogen rises as an egg matures. Many people notice more energy, a brighter mood and clearer skin.', supplies: 'There is usually nothing extra to plan for in this phase.', checkin: 'Mood and energy are often good, so it is an easy time to connect.', plans: 'Many people feel energetic and social now, so it is a good time to make plans together.' },
    ov: { feel: 'A surge of luteinizing hormone (LH) releases an egg. Some people feel a brief twinge on one side or a little bloating.', supplies: 'There is usually nothing extra to plan for in this phase.', checkin: 'Energy and mood are often high around ovulation.', plans: 'Many people feel their strongest around ovulation, so active or social plans often fit well.' },
    early: { feel: 'After ovulation, progesterone rises. It can raise body temperature slightly and increase appetite.', supplies: 'Their next period is still a week or more away.', checkin: 'Appetite may start to rise, and some people feel a little sleepier.', plans: 'Energy is usually steady, so most plans work.' },
    late: { feel: 'If there is no pregnancy, progesterone and estrogen fall in the days before a period. This drop is linked to PMS: bloating, tender breasts, cravings and mood changes.', supplies: 'Their period is estimated to start within about a week. Restocking now avoids a last-minute run to the store.', checkin: 'Falling hormones can bring PMS. Try not to brush off how they feel as "just hormones."', plans: 'Sleep is often lighter and energy lower before a period, so calm plans are a safe bet.' }
  };
  var EXTRA_LINK = { supplies: ['basics/products', 'period products'], checkin: ['symptoms/pms', 'PMS and mood'], plans: ['symptoms/energysleep', 'Energy & sleep'], eat:['symptoms/cravings', 'Cravings & bloating'], snack: ['symptoms/cravings', 'Cravings & bloating'], move: ['symptoms/energysleep', 'Energy & sleep'], sleep: ['symptoms/energysleep', 'Energy & sleep'] };
  var REL = { Cramps: ['p1', 'p2', 'late'], 'Back pain': ['p1'], Fatigue: ['p1', 'late'], Headache: ['p1', 'late'], Bloating: ['late', 'ov'], Cravings: ['late'], 'Breast tenderness': ['late'], 'Mood changes': ['late'], Acne: ['late', 'p1'], Nausea: ['p1'] };
  var ENERGY_WORDS = ['', 'Very low', 'Low', 'Moderate', 'Good', 'High'];
  function paused(a) { return a.profile.pregnancy === 'Pregnant' || a.profile.pregnancy === 'Menopause'; }
  function uncertain(a) { var p = a.profile; return p.unsure || p.periodUnsure || ['Postpartum', 'Breastfeeding', 'Perimenopause'].indexOf(p.pregnancy) > -1; }
  function feelFor(a, k, c) {
    var st = stage(c), base = CONTENT[st].feel, note = '';
    var counts = {}, ever = {}, logs = a.logs || {}, t = today();
    Object.keys(logs).forEach(function (d) {
      if (d >= t) return;
      var near = Math.abs(cyc(a, d).day - c.day) <= 2;
      (logs[d].symptoms || []).forEach(function (s) { ever[s.name] = (ever[s.name] || 0) + 1; if (near) counts[s.name] = (counts[s.name] || 0) + 1; });
    });
    // Usual symptoms from sign-up: known ones follow research timing; custom ones follow the user's own logs,
    // or, until they have been logged twice, are guessed for the days around a period.
    var mine = (a.profile.symptoms || []).filter(function (s) {
      if (REL[s]) return REL[s].indexOf(st) > -1;
      if ((ever[s] || 0) >= 2) return !!counts[s];
      return st === 'p1' || st === 'late';
    });
    var top = Object.keys(counts).sort(function (x, y) { return counts[y] - counts[x]; })[0];
    if (top) note = 'You logged ' + top.toLowerCase() + ' around cycle day ' + c.day + ' before.';
    var extra = mine.filter(function (x) { return x !== top; });
    if (extra.length) note += (note ? ' ' : '') + 'Watch for your usual ' + extra.join(', ').toLowerCase() + '.';
    return { text: base, note: note, topic: CONTENT[st].feelT, mine: mine };
  }
  function streak(a) {
    var logs = a.logs || {}, k = today(), n = 0;
    if (!logs[k]) k = add(k, -1);
    while (logs[k]) { n++; k = add(k, -1); }
    return n;
  }
  function events(a) {
    if (!a.profile.cal) return {};
    var t = today(), e = {};
    e[add(t, 1)] = { time: '8:00 AM', title: 'Early class' };
    e[add(t, 5)] = { time: '10:00 AM', title: 'Exam' };
    e[add(t, 9)] = { time: '6:00 PM', title: 'Intramural game' };
    e[add(t, 13)] = { time: '7:00 AM', title: 'Early shift' };
    return e;
  }
  function eventTip(a, k) {
    var st = stage(cyc(a, k));
    if (st === 'p1' || st === 'p2') return 'This is a predicted period day. Pack pain relief, period products and a snack, and plan a little extra rest.';
    if (st === 'late') return 'Sleep is often lighter late in your cycle. Try heading to bed early the night before.';
    if (st === 'ov' || st === 'fol') return 'Energy is often higher in this phase, so this could be a great day to take on something demanding.';
    return 'Energy is usually steady now. Eat regular meals so you stay fueled.';
  }

  // ---------- "AI" readers ----------
  var PAINFUL = ['Cramps', 'Headache', 'Back pain', 'Breast tenderness'];
  var SYM_MAP = [['cramp', 'Cramps'], ['headache', 'Headache'], ['migraine', 'Headache'], ['bloat', 'Bloating'], ['crav', 'Cravings'], ['breast', 'Breast tenderness'], ['back', 'Back pain'], ['acne', 'Acne'], ['breakout', 'Acne'], ['pimple', 'Acne'], ['nause', 'Nausea'], ['tired', 'Fatigue'], ['exhaust', 'Fatigue'], ['fatigue', 'Fatigue'], ['dizz', 'Dizziness']];
  var MOOD_MAP = [['moody', 'Moody'], ['mood swing', 'Moody'], ['irritab', 'Irritable'], ['cranky', 'Irritable'], ['annoyed', 'Irritable'], ['anxious', 'Anxious'], ['anxiety', 'Anxious'], ['nervous', 'Anxious'], ['sad', 'Sad'], ['down', 'Sad'], ['cry', 'Sad'], ['happy', 'Happy'], ['good mood', 'Happy'], ['calm', 'Calm'], ['stress', 'Stressed'], ['emotional', 'Sensitive'], ['sensitive', 'Sensitive']];
  function levelNear(t, i) {
    var w = t.slice(Math.max(0, i - 18), i).split(/,|\band\b/).pop();
    if (/really bad|severe|terrible|awful|worst|unbearable|horrible|killing/.test(w)) return 'Severe';
    if (/bad|moderate|pretty|strong/.test(w)) return 'Moderate';
    if (/mild|slight|little|light|small/.test(w)) return 'Mild';
    return null;
  }
  function readSymptoms(text, custom) {
    var t = (text || '').toLowerCase(), out = [], seen = {};
    (custom || []).forEach(function (c) {
      var known = SYM_MAP.some(function (m) { return m[1] === c; }) || c === 'Mood changes';
      var i = t.indexOf(c.toLowerCase());
      if (!known && i > -1 && !seen[c]) { seen[c] = 1; out.push({ name: c, level: null }); }
    });
    SYM_MAP.forEach(function (m) {
      var i = t.indexOf(m[0]); if (i < 0 || seen[m[1]]) return;
      seen[m[1]] = 1; out.push({ name: m[1], level: PAINFUL.indexOf(m[1]) > -1 ? levelNear(t, i) : null });
    });
    MOOD_MAP.forEach(function (m) { if (t.indexOf(m[0]) > -1 && !seen[m[1]]) { seen[m[1]] = 1; out.push({ name: m[1], mood: true }); } });
    return out;
  }
  var FOOD_MAP = [['Sweets', /chocolate|candy|cookie|sweet|dessert|ice cream|cake|donut/], ['Dairy', /dairy|milk|cheese|yogurt|yoghurt/], ['Protein', /turkey|chicken|beef|meat|fish|salmon|egg|tofu|beans|steak|pork/], ['Grains', /sandwich|bread|pasta|rice|oat|cereal|toast|bagel|tortilla/], ['Vegetables', /salad|spinach|greens|vegetable|veggie|broccoli|carrot/], ['Fruit', /fruit|apple|banana|berr|orange|grape/], ['Caffeine', /coffee|soda|energy drink|tea|latte/], ['Salty or fried', /chips|fries|pizza|salty|fried|burger/], ['Water', /water/]];
  function readFoods(text) { var t = (text || '').toLowerCase(); return FOOD_MAP.filter(function (m) { return m[1].test(t); }).map(function (m) { return m[0]; }); }
  // Splits a food note into the exact foods eaten, each tagged with its food groups.
  var LEAD = /^(and|also|then|plus|i|i've|i had|i ate|i drank|i got|i made|had|ate|drank|some|a few|a couple of|a couple|a lot of|lots of|a bunch of|a decent amount of|a little|a bit of|a|an|the|my|for breakfast|for lunch|for dinner|for a snack|\d+)\s+/;
  var TRAIL = /\s+(for breakfast|for lunch|for dinner|for a snack|today|yesterday|too|as well|at night|in the morning)$/;
  var FOOD_GROUPS = FOOD_MAP.map(function (m) { return m[0]; });
  // overrides: { 'lowercase food name': [groups] } set by the user when AI sorted a food wrong.
  function readFoodItems(text, overrides) {
    var items = readFoodItemsAI(text);
    if (overrides) items.forEach(function (x) { var o = overrides[x.name.toLowerCase()]; if (o) { x.cats = o.slice(); x.user = true; } });
    return items;
  }
  function readFoodItemsAI(text) {
    var parts = (text || '').toLowerCase().replace(/[.;!?\n]/g, ',').split(/,|\band\b|\bwith\b|\bplus\b|&|\bthen\b/), out = [], seen = {};
    parts.forEach(function (raw) {
      var x = raw.trim(), prev;
      do { prev = x; x = x.replace(LEAD, '').replace(TRAIL, '').trim(); } while (x !== prev);
      if (x.length < 2 || /^(i|it|that|stuff|food|things)$/.test(x)) return;
      var name = x.charAt(0).toUpperCase() + x.slice(1);
      if (seen[name]) return; seen[name] = 1;
      out.push({ name: name, cats: FOOD_MAP.filter(function (m) { return m[1].test(x); }).map(function (m) { return m[0]; }) });
    });
    return out;
  }
  function catsOf(items) { var c = []; items.forEach(function (i) { i.cats.forEach(function (g) { if (c.indexOf(g) < 0) c.push(g); }); }); return c; }
  function chipLabel(s) { return s.name + (s.level ? ' · ' + s.level.toLowerCase() : ''); }

  // ---------- Sample history ----------
  function genHistory(a) {
    var seed = (a.name || 'x').length * 7 + 3;
    function rnd(i) { var x = Math.sin(i * 12.9898 + seed) * 43758.5453; return x - Math.floor(x); }
    var t = today(), p = a.profile, mine = p.symptoms && p.symptoms.length ? p.symptoms : ['Cramps', 'Bloating', 'Fatigue'];
    var lvl = p.pain && p.pain !== 'None' ? p.pain : 'Mild';
    var flows = p.flow === 'Heavy' ? ['Heavy', 'Heavy', 'Medium', 'Light', 'Spotting'] : p.flow === 'Light' ? ['Light', 'Medium', 'Light', 'Spotting', 'Spotting'] : ['Medium', 'Heavy', 'Medium', 'Light', 'Spotting'];
    var foods = ['Oatmeal, a turkey sandwich and some chocolate', 'Pasta with chicken, a salad and a latte', 'Eggs, yogurt with fruit and pizza for dinner', 'Rice and beans, chips and a soda', 'Cereal with milk, a burger and fries'];
    a.logs = {}; a.habits = {};
    for (var i = 56; i >= 1; i--) {
      var k = add(t, -i);
      if (i > 6 && rnd(i) < 0.15) continue;
      var c = cyc(a, k), st = stage(c);
      var sym = mine.filter(function (s) { return REL[s] ? REL[s].indexOf(st) > -1 : (st === 'p1' || st === 'late'); }).slice(0, 3).map(function (s) { return { name: s, level: PAINFUL.indexOf(s) > -1 ? (st === 'p1' ? lvl : 'Mild') : null }; });
      if (st === 'late' && rnd(i + 99) < 0.6) sym.push({ name: 'Irritable', mood: true });
      a.logs[k] = { period: c.phase === 'Period' ? 'Yes' : 'No', flow: c.phase === 'Period' ? flows[Math.min(c.day, 5) - 1] : null, text: sym.length ? 'Sample entry: ' + sym.map(chipLabel).join(', ').toLowerCase() : 'Sample entry: feeling fine', symptoms: sym };
      if (rnd(i + 7) < 0.6) {
        var ft = foods[Math.floor(rnd(i + 3) * foods.length)];
        var fi = readFoodItems(ft); a.habits[k] = { food: ft, items: fi, foods: catsOf(fi), meds: st === 'p1' ? (p.meds || []).slice(0, 1) : [], medOther: '', sleep: Math.round((6 + rnd(i + 5) * 3) * 2) / 2, ex: rnd(i + 11) < 0.5 ? 'Yes' : 'No', exHrs: 0.5, types: ['Aerobic'] };
      }
    }
    delete a.habits[add(t, -1)];
    anchorCache = {};
  }

  // ---------- UI state ----------
  var ui = { gOpen: {}, connRel: null, libFrom: null, restoreTopic: null, auth: 'home', signinId: null, err: '', ob: null, day: null, cal: null, fcOpen: -1, sheet: null, dialog: null, toast: '', copied: false };
  function resetView() { ui.day = null; ui.cal = null; ui.fcOpen = -1; ui.sheet = null; ui.dialog = null; }
  function toast(t) { ui.toast = t; render(); clearTimeout(toast.t); toast.t = setTimeout(function () { ui.toast = ''; render(); }, 2600); }

  // ---------- HTML helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(inner, size, color, w) { return '<svg aria-hidden="true" width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>'; }
  var I = {
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M16 3v4M8 3v4M3 10h18"></path>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"></path><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"></path>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 1 0 6 19z"></path>',
    user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6"></path>',
    right: '<path d="M9 6l6 6-6 6"></path>', left: '<path d="M15 6l-6 6 6 6"></path>', down: '<path d="M6 9l6 6 6-6"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"></path>', close: '<path d="M6 6l12 12M18 6L6 18"></path>',
    info: '<circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.5"></path>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"></path>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"></path>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"></path>',
    swap: '<path d="M17 3l4 4-4 4"></path><path d="M3 11V9a2 2 0 0 1 2-2h16"></path><path d="M7 21l-4-4 4-4"></path><path d="M21 13v2a2 2 0 0 1-2 2H3"></path>',
    clip: '<rect x="4" y="4" width="16" height="17" rx="2"></rect><path d="M9 2.5v3M15 2.5v3M9 12h6M9 16h4"></path>',
    food: '<path d="M12 7c-3-3-8-1-8 4 0 5 4 10 8 10s8-5 8-10c0-5-5-7-8-4z"></path><path d="M12 7c0-2 1-4 3-4"></path>',
    run: '<circle cx="13" cy="4" r="2"></circle><path d="M7 21l3-6 3 2v5M10 15l1-6 4 3 3 1M11 9l-4 2-1 3"></path>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"></path>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path>',
    face: '<circle cx="12" cy="12" r="9"></circle><path d="M8.5 14.5s1.3 1.5 3.5 1.5 3.5-1.5 3.5-1.5M9 9.5h.01M15 9.5h.01"></path>',
    flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"></path>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>',
    people: '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"></path><circle cx="17" cy="9" r="2.8"></circle><path d="M17 14.5c2.6 0 4.5 1.6 4.5 4.5"></path>'
  };
  function note(html, icon) { return '<div class="note" role="note">' + svg(icon || I.info, 18, '#A44849', 2) + '<p>' + html + '</p></div>'; }
  var AI_NOTE = '<strong>AI can make mistakes.</strong> These are estimates from cycle research and logged data, not medical advice. Talk to a doctor about any health concerns.';
  function chip(on, act, attrs, text, cls) { return '<button type="button" class="' + (cls || 'chip') + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-act="' + act + '" ' + (attrs || '') + '>' + text + '</button>'; }
  function dv(v) { return 'data-v="' + esc(v) + '"'; }
  function initials(n) { var p = (n || '').trim().split(/\s+/); return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase() || '?'; }
  function nav(active) {
    var items = [['today', 'Today', I.sun], ['calendar', 'Calendar', I.cal], ['library', 'Library', I.book], ['forecast', 'Forecast', I.cloud], ['profile', 'Profile', I.user]];
    return '<nav class="nav" aria-label="Main">' + items.map(function (it) { var on = it[0] === active; return '<a href="#/' + it[0] + '"' + (on ? ' aria-current="page"' : '') + '>' + svg(it[2], 22, 'currentColor', on ? 2 : 1.8) + it[1] + '</a>'; }).join('') + '</nav>';
  }
  function seeRow(r) { return '<div class="row"><div class="row-text"><span class="row-label">' + esc(r.label) + '</span><span class="row-value">' + esc(r.value) + '</span></div><button class="see-more" data-act="topic" data-topic="' + esc(r.topic) + '" aria-label="See more about ' + esc(r.label) + '">See more' + svg(I.right, 16, '#A44849', 2) + '</button></div>'; }
  // "Viewing X's cycle" button. With more than one connected account, tapping it moves to the next one.
  function viewingPill() {
    var s = subject(), opts = viewOptions(), own = isOwn();
    if (!s || (own && opts.length < 2)) return '';
    var rel = own ? '' : relWith(s.id), who = own ? 'your cycle' : esc(firstName(s)) + '\'s cycle';
    var label = 'Viewing ' + who + (rel && rel !== 'Other' ? ' <span class="viewing-rel">· as their ' + esc(rel.toLowerCase()) + '</span>' : '');
    if (opts.length < 2) return '<span class="viewing">' + svg(I.people, 16, '#5A1838', 2) + label + '</span>';
    var next = db.accounts[opts[(opts.indexOf(s.id) + 1) % opts.length]], nextName = next.id === me().id ? 'your own cycle' : firstName(next) + '\'s cycle';
    return '<button type="button" class="viewing viewing-btn" data-act="cycleView" aria-label="Viewing ' + esc(own ? 'your cycle' : firstName(s) + '\'s cycle') + '. Switch to ' + esc(nextName) + '">' + svg(I.people, 16, '#5A1838', 2) + '<span>' + label + '</span><span class="viewing-next">' + (opts.indexOf(s.id) + 1) + '/' + opts.length + svg(I.swap, 15, '#A44849', 2.2) + '</span></button>';
  }
  var CONNECT_STEPS = ['Ask them to open <b>Profile</b> in their app and tap <b>Create an invite code</b> under Close relationships.', 'Enter the 6-character code they share with you and choose how you know them.', 'They get your request on their Today screen and in Profile, and choose whether to approve it.', 'Once approved, you\'ll see their estimated calendar, forecast and tips picked for your relationship. You never see their check-ins.'];
  var INVITE_STEPS = ['Create an invite code below.', 'Share it with the person (text it or tell them in person).', 'They enter it in their app and choose how they know you.', 'You approve or decline each request. You can remove anyone later.'];
  function stepList(list) { return '<ol class="steps">' + list.map(function (t, i) { return '<li><span class="step-n" aria-hidden="true">' + (i + 1) + '</span><span>' + t + '</span></li>'; }).join('') + '</ol>'; }
  // Shows a supporter where each request stands: sent, then approved, declined or still waiting.
  // It deliberately doesn't reveal whether the other person has looked at the request.
  function reqTracker(l) {
    var o = db.accounts[l.owner], nm = esc(firstName(o)), st = l.status;
    var stages = [['Request sent', true], [st === 'approved' ? 'Approved' : st === 'declined' ? 'Declined' : 'Waiting for ' + nm + '\'s answer', st !== 'pending']];
    var msg = st === 'approved' ? nm + ' approved your request. You can now see their estimated cycle.' : st === 'declined' ? nm + ' declined your request. You can ask them about it, or send a new request later.' : 'Your request was delivered. It stays here until ' + nm + ' approves or declines it.';
    return '<div class="req req-' + st + '" role="status"><p style="font-weight:700">' + (st === 'approved' ? 'Connected with ' : st === 'declined' ? 'Request declined by ' : 'Request to connect with ') + esc(o.name) + '</p>' +
      '<ol class="track">' + stages.map(function (x, i) { var bad = i === 1 && st === 'declined'; return '<li class="' + (x[1] ? (bad ? 'bad' : 'ok') : '') + '"><span class="track-dot" aria-hidden="true">' + (x[1] ? svg(bad ? I.close : I.check, 12, '#FFFFFF', 3) : '') + '</span><span>' + x[0] + (x[1] ? '' : ' (not yet)') + '</span></li>'; }).join('') + '</ol>' +
      '<p class="small muted">' + msg + (st === 'pending' ? ' Sent ' + esc(relShort(l.at)) + '.' : '') + '</p>' +
      (st === 'approved' ? '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-act="reqView" data-id="' + l.owner + '">View ' + nm + '\'s cycle</button><button class="btn btn-ghost btn-sm" data-act="reqAck" data-id="' + l.owner + '">Got it</button></div>' : st === 'declined' ? '<button class="btn btn-ghost btn-sm" style="align-self:flex-start" data-act="linkLeave" data-id="' + l.owner + '">Dismiss</button>' : '<button class="btn-text" style="align-self:flex-start;font-size:14px;min-height:36px;padding-left:0" data-act="linkLeave" data-id="' + l.owner + '">Cancel request</button>') + '</div>';
  }
  // Requests whose status the supporter hasn't acknowledged yet.
  function openRequests(id) { return linksAsSupporter(id).filter(function (l) { return l.status === 'pending' || l.seen === false; }); }
  function noSubject(page) {
    var reqs = openRequests(me().id), pend = reqs.some(function (l) { return l.status === 'pending'; });
    return '<main class="screen" data-scroll="nosub">' + '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:12px 8px 0">' + svg(I.people, 48, '#A44849', 1.6) + '<h1 class="h1-sm">' + (pend ? 'Almost there' : 'No one connected yet') + '</h1><p class="sub">' + (pend ? 'Your request is on its way. Once it\'s approved, their estimated cycle shows up here.' : 'Connect with the person you\'re supporting to see their estimated cycle and tips on how to help.') + '</p></div>' +
      reqs.map(reqTracker).join('') +
      '<section class="card"><h2>How connecting works</h2>' + stepList(CONNECT_STEPS) + '<a class="btn btn-primary" href="#/profile">' + (reqs.length ? 'Connect with someone else' : 'Enter an invite code') + '</a></section></main>' + nav(page);
  }

  // ---------- Auth & onboarding ----------
  function renderWelcome() {
    var ids = Object.keys(db.accounts);
    if (ui.auth === 'signin' && db.accounts[ui.signinId]) {
      var a = db.accounts[ui.signinId];
      return '<form class="welcome" data-form="signin"><button type="button" class="btn-text back" data-act="authHome">' + svg(I.left, 20, '#A44849', 2) + 'Back</button>' +
        '<div class="avatar">' + esc(initials(a.name)) + '</div><h1 class="h1">Welcome back, ' + esc(firstName(a)) + '</h1>' +
        '<label class="lbl" for="si-pw">Password</label><input id="si-pw" class="field" type="password" autocomplete="current-password">' +
        (ui.err ? '<p class="err" role="alert">' + esc(ui.err) + '</p>' : '') +
        '<button class="btn btn-primary btn-block" type="submit">Sign in</button></form>';
    }
    return '<main class="welcome"><div class="brand" aria-hidden="true"></div><h1 class="h1" style="font-size:32px">Menstrual Manager</h1><p class="sub">Understand your cycle, plan around it, and let the people close to you know how to help.</p>' +
      '<button class="btn btn-primary btn-block" data-act="obStart">Create an account</button>' +
      (ids.length ? '<h2 class="eyebrow" style="margin-top:10px">ACCOUNTS ON THIS DEVICE</h2>' + ids.map(function (id) {
        var a = db.accounts[id];
        return '<button class="acct" data-act="pickAcct" data-id="' + esc(id) + '"><span class="avatar">' + esc(initials(a.name)) + '</span><span style="flex:1;display:flex;flex-direction:column"><b>' + esc(a.name) + '</b><span class="small muted">' + (a.type === 'cycle' ? 'Tracking their cycle' : 'Supporting someone') + '</span></span>' + svg(I.right, 20, '#A44849', 2) + '</button>';
      }).join('') : '') +
      note('This is a class prototype. Accounts are saved only in this browser. Please don\'t use a real password.', I.lock) +
      (ids.length ? '<button class="btn-text" style="align-self:center;color:var(--muted);font-size:13px" data-act="askReset">For testers: delete all demo accounts</button>' : '') + '</main>';
  }

  var SYMPTOM_OPTS = ['Cramps', 'Bloating', 'Headache', 'Back pain', 'Breast tenderness', 'Cravings', 'Mood changes', 'Fatigue', 'Acne', 'Nausea'];
  var DIAG_OPTS = ['Endometriosis', 'Adenomyosis', 'PCOS', 'PMDD', 'Fibroids', 'Thyroid condition', 'Anemia'];
  var WHY_OPTS = ['Know when my period is coming', 'Understand my symptoms', 'Plan around my cycle', 'Manage a condition', 'Trying to get pregnant', 'Share info with my doctor'];
  var REL_OPTS = ['Partner', 'Spouse', 'Parent', 'Friend', 'Roommate', 'Sibling', 'Other'];
  var STAGE_OPTS = ['None of these', 'Pregnant', 'Postpartum', 'Breastfeeding', 'Perimenopause', 'Menopause', 'Prefer not to say'];
  var COMMA_HINT = 'Separate several with commas.';
  function obSteps() { var o = ui.ob; if (o.role === 'support') return ['role', 'supportBasics', 'supportCode']; var s = ['role', 'basics', 'cycle', 'periods', 'health', 'goals', 'calendar', 'start']; return o.edit ? s.slice(1, 7) : s; }
  function obStart(edit) {
    var a = { name: '', pw: '', age: null, cycleLen: '', unsure: false, periodLen: '', periodUnsure: false, lastPeriod: '', flow: null, pain: null, symptoms: [], symptomOther: '', bc: null, pregnancy: null, meds: [], diagnoses: [], why: [], whyOther: '', cal: null, history: null, relationship: null, code: '' };
    if (edit) { var m = me(); a = JSON.parse(JSON.stringify(m.profile)); a.name = m.name; a.cal = m.profile.cal ? 'Yes' : 'No'; a.symptomOther = ''; a.whyOther = a.whyOther || ''; }
    ui.ob = { role: edit ? 'cycle' : null, step: 0, a: a, edit: !!edit, err: '' };
  }
  function qChips(key, opts, multi) {
    var a = ui.ob.a;
    return '<div class="chips">' + opts.map(function (o) { var on = multi ? a[key].indexOf(o) > -1 : a[key] === o; return chip(on, multi ? 'obToggle' : 'obPick', 'data-k="' + key + '" ' + dv(o), esc(o)); }).join('') + '</div>';
  }
  function addList(key, ph, label) {
    var a = ui.ob.a;
    return (a[key].length ? '<div class="chips">' + a[key].map(function (m, i) { return '<span class="medrow" style="padding-right:0"><span>' + esc(m) + '</span><button type="button" class="icon-btn" style="border:none;background:none;width:40px;height:40px" data-act="obRemove" data-k="' + key + '" data-i="' + i + '" aria-label="Remove ' + esc(m) + '">' + svg(I.close, 16, '#A44849', 2) + '</button></span>'; }).join('') + '</div>' : '') +
      addRow(key, ph, label);
  }
  // A fill-in box that accepts one item or several separated by commas.
  function addRow(key, ph, label) {
    return '<div class="addrow"><label class="sr" for="add-' + key + '">' + label + '</label><input id="add-' + key + '" class="field" type="text" placeholder="' + esc(ph) + '" data-enter="obAdd" data-k="' + key + '" aria-describedby="hint-' + key + '"><button type="button" class="btn btn-outline btn-sm" style="border-radius:12px;min-height:44px" data-act="obAdd" data-k="' + key + '">Add</button></div><p class="small muted" id="hint-' + key + '" style="margin-top:-4px">' + COMMA_HINT + '</p>';
  }
  function splitList(v) { return String(v || '').split(/[,;\n]/).map(function (x) { x = x.trim(); return x ? x.charAt(0).toUpperCase() + x.slice(1) : ''; }).filter(Boolean); }
  function addItems(key, v) {
    var list = ui.ob.a[key], lower = list.map(function (x) { return x.toLowerCase(); });
    splitList(v).forEach(function (x) { if (lower.indexOf(x.toLowerCase()) < 0) { list.push(x); lower.push(x.toLowerCase()); } });
  }
  function codeMatch(code) {
    var c = String(code || '').trim().toUpperCase();
    if (c.length < 6) return '';
    var id = Object.keys(db.accounts).filter(function (k) { return db.accounts[k].inviteCode === c; })[0];
    return id ? '<span class="ok-text">' + svg(I.check, 14, '#2F7A5B', 3) + ' This code belongs to ' + esc(db.accounts[id].name) + '</span>' : '<span class="err">No one on this device has that code yet.</span>';
  }
  function renderOnboarding() {
    var o = ui.ob, a = o.a, steps = obSteps(), st = steps[o.step], b = '';
    var title = { role: 'Create an account', basics: 'About you', cycle: 'Your cycle', periods: 'Your periods', health: 'Your health', goals: 'Your goals', calendar: 'Your calendar', start: 'Getting started', supportBasics: 'About you', supportCode: 'Connect to someone' }[st];
    if (st === 'role') {
      b = '<p class="sub">Who is this account for?</p>' +
        '<button type="button" class="role' + (o.role === 'cycle' ? ' on' : '') + '" data-act="obRole" ' + dv('cycle') + ' aria-pressed="' + (o.role === 'cycle') + '"><b>I\'m tracking my own cycle</b><span class="small muted">Check in daily, get predictions and suggestions, and choose who to share with.</span></button>' +
        '<button type="button" class="role' + (o.role === 'support' ? ' on' : '') + '" data-act="obRole" ' + dv('support') + ' aria-pressed="' + (o.role === 'support') + '"><b>I\'m supporting someone</b><span class="small muted">For a partner, spouse, parent, friend, sibling or roommate. See their estimated calendar and tips on how to help. You can\'t see their check-ins.</span></button>';
    } else if (st === 'basics' || st === 'supportBasics') {
      b = '<div class="qblock"><label class="q" for="ob-name">Your name</label><input id="ob-name" class="field" type="text" autocomplete="name" value="' + esc(a.name) + '" data-bind="name"></div>' +
        (o.edit ? '' : '<div class="qblock"><label class="q" for="ob-pw">Create a password</label><input id="ob-pw" class="field" type="password" autocomplete="new-password" value="' + esc(a.pw) + '" data-bind="pw"><p class="small muted">At least 4 characters. Demo only, so please don\'t reuse a real password.</p></div>') +
        (st === 'basics' ? '<div class="qblock"><p class="q">How old are you?</p>' + qChips('age', ['Under 20', '20 to 29', '30 to 39', '40 or older', 'Prefer not to say']) + '<p class="small muted">Cycles are often less regular in the first few years and again in your 40s, so this helps set expectations.</p></div>' :
          '<section class="card"><h2>What a close relationship account does</h2><p class="small muted">You\'ll see an estimate of someone\'s cycle, picked for how you know them, so you know when to offer help. You won\'t see their check-ins, symptoms, habits or calendar.</p>' + stepList(['Set up your name and password.', 'Enter the invite code from the person you\'re supporting.', 'Wait for them to approve. We\'ll show you where your request stands.']) + '</section>');
    } else if (st === 'cycle') {
      b = '<div class="qblock"><label class="q" for="ob-cl">How long is your average cycle?</label><p class="small muted">From the first day of one period to the first day of the next. Most are 21 to 35 days.</p>' +
        '<div class="addrow" style="align-items:center"><input id="ob-cl" class="field" type="number" inputmode="numeric" min="18" max="60" style="max-width:120px" value="' + esc(a.cycleLen) + '" data-bind="cycleLen"' + (a.unsure ? ' disabled' : '') + '><span class="sub">days</span></div>' +
        '<label class="check"><input type="checkbox" data-check="unsure"' + (a.unsure ? ' checked' : '') + '>Unpredictable or not sure</label></div>' +
        '<div class="qblock"><label class="q" for="ob-pl">How many days do your periods usually last?</label><div class="addrow" style="align-items:center"><input id="ob-pl" class="field" type="number" inputmode="numeric" min="1" max="10" style="max-width:120px" value="' + esc(a.periodLen) + '" data-bind="periodLen"' + (a.periodUnsure ? ' disabled' : '') + '><span class="sub">days</span></div>' +
        '<label class="check"><input type="checkbox" data-check="periodUnsure"' + (a.periodUnsure ? ' checked' : '') + '>Unpredictable or not sure</label>' + (a.periodUnsure ? '<p class="small muted">We\'ll start with a typical 5-day estimate and learn your real length as you log your period.</p>' : '') + '</div>' +
        '<div class="qblock"><label class="q" for="ob-lp">When did your last period start?</label><input id="ob-lp" class="field" type="date" max="' + today() + '" value="' + esc(a.lastPeriod) + '" data-bind="lastPeriod"></div>';
    } else if (st === 'periods') {
      b = '<div class="qblock"><p class="q">How heavy are your periods usually?</p>' + qChips('flow', ['Light', 'Medium', 'Heavy', 'It varies']) + '</div>' +
        '<div class="qblock"><p class="q">How painful are your periods usually?</p>' + qChips('pain', ['None', 'Mild', 'Moderate', 'Severe']) +
        (a.pain === 'Severe' ? '<p class="warn" role="note">Period pain that keeps you from normal activities isn\'t something you just have to live with. It\'s worth talking to a doctor.</p>' : '') + '</div>' +
        '<div class="qblock"><p class="q">What are your most common cycle symptoms?</p><p class="small muted">Choose any, or add your own.</p>' + qChips('symptoms', SYMPTOM_OPTS.concat(a.symptoms.filter(function (s) { return SYMPTOM_OPTS.indexOf(s) < 0; })), true) +
        addRow('symptoms', 'e.g. dizziness, joint pain', 'Add symptoms') + '</div>';
    } else if (st === 'health') {
      b = '<div class="qblock"><p class="q">Are you on birth control?</p>' + qChips('bc', ['Yes', 'No']) + (a.bc === 'Yes' ? '<p class="small muted">Hormonal birth control changes your cycle, so predictions will show expected bleeding days rather than ovulation.</p>' : '') + '</div>' +
        '<div class="qblock"><p class="q">Is your body going through any of these life stages right now?</p><p class="small muted">Choose the one that fits best. These can change your cycle a lot, so they change how predictions work.</p>' + qChips('pregnancy', STAGE_OPTS) +
        (a.pregnancy === 'Pregnant' ? '<p class="warn" role="note">Period predictions will be paused. You can still use the Library, and your doctor or midwife is the best guide right now.</p>'
          : a.pregnancy === 'Menopause' ? '<p class="warn" role="note">Menopause means 12 months in a row without a period, so period predictions will be paused. You can still check in and use the Library. Any bleeding after menopause should be checked by a doctor.</p>'
          : a.pregnancy === 'Perimenopause' ? '<p class="small muted">Periods often become irregular in the years before menopause, so predictions will be marked as less certain.</p>'
          : (a.pregnancy === 'Postpartum' || a.pregnancy === 'Breastfeeding') ? '<p class="small muted">Cycles often take a while to settle after pregnancy, so predictions will be marked as less certain.</p>' : '') + '</div>' +
        '<div class="qblock"><p class="q">What medications do you typically take?</p><p class="small muted">Include supplements. Your daily habits survey will list these.</p>' + addList('meds', 'e.g. ibuprofen, iron supplement', 'Add a medication') + '</div>' +
        '<div class="qblock"><p class="q">Any relevant diagnoses?</p><p class="small muted">Only ones a doctor has diagnosed.</p>' + qChips('diagnoses', DIAG_OPTS.concat(a.diagnoses.filter(function (s) { return DIAG_OPTS.indexOf(s) < 0; })), true) +
        addRow('diagnoses', 'Other, e.g. migraine, IBS', 'Other diagnoses') + '</div>';
    } else if (st === 'goals') {
      b = '<div class="qblock"><p class="q">Why are you interested in tracking your cycle?</p><p class="small muted">Choose any. This shapes which tips you see.</p>' + qChips('why', WHY_OPTS, true) +
        '<label class="small muted" for="ob-why">Anything else?</label><input id="ob-why" class="field" type="text" value="' + esc(a.whyOther) + '" data-bind="whyOther" placeholder="Optional"></div>';
    } else if (st === 'calendar') {
      b = '<div class="qblock"><p class="q">Do you want to connect your Google Calendar?</p><p class="small muted">The app can suggest plans around classes and events, like going to bed earlier before an early class on a low-energy day.</p>' + qChips('cal', ['Yes', 'No']) + '</div>' +
        (a.cal === 'Yes' ? '<div class="card" style="border:2px solid var(--pri)"><p class="eyebrow">DEMO CONNECTION</p><p style="font-weight:700">Calendar connected (simulated)</p><p class="small muted">This prototype doesn\'t read your real calendar. It adds a few sample events (an early class, an exam, a game) so you can see how suggestions would work.</p></div>' : '');
    } else if (st === 'start') {
      b = '<div class="qblock"><p class="q">How do you want to start?</p>' +
        '<button type="button" class="role' + (a.history === 'fresh' ? ' on' : '') + '" data-act="obPick" data-k="history" ' + dv('fresh') + ' aria-pressed="' + (a.history === 'fresh') + '"><b>Start fresh</b><span class="small muted">No past check-ins. Predictions come from your answers and get better as you log.</span></button>' +
        '<button type="button" class="role' + (a.history === 'sample' ? ' on' : '') + '" data-act="obPick" data-k="history" ' + dv('sample') + ' aria-pressed="' + (a.history === 'sample') + '"><b>Load sample history</b><span class="small muted">For testing: adds about 8 weeks of made-up check-ins based on your answers, so the calendar and streak look lived in.</span></button></div>';
    } else if (st === 'supportCode') {
      b = '<section class="card"><h2>How connecting works</h2>' + stepList(CONNECT_STEPS) + '</section>' +
        '<div class="qblock"><label class="q" for="ob-code">Enter their invite code</label><p class="small muted">6 letters and numbers, like K7M2QP.</p><input id="ob-code" class="field" type="text" autocapitalize="characters" maxlength="6" value="' + esc(a.code) + '" data-bind="code" placeholder="e.g. K7M2QP" style="text-transform:uppercase;letter-spacing:.1em" aria-describedby="code-match"><p class="small" id="code-match" aria-live="polite">' + codeMatch(a.code) + '</p></div>' +
        '<div class="qblock"><p class="q">How do you know this person?</p><p class="small muted">This decides which tips you see first. A parent sees when to have supplies ready, a partner or spouse sees ways to help and plan together, and a friend or roommate sees energy for plans. You can connect with other people later and choose a different relationship for each.</p>' + qChips('relationship', REL_OPTS) + '</div>' +
        '<p class="small muted">No code yet? You can skip this and add one later in Profile.</p>';
    }
    var last = o.step === steps.length - 1;
    var pct = Math.round((o.step + 1) / steps.length * 100);
    return '<div class="ob-head"><div style="display:flex;align-items:center;gap:8px">' +
      '<button type="button" class="icon-btn" data-act="obCancel" aria-label="' + (o.edit ? 'Cancel editing' : 'Cancel sign-up') + '">' + svg(I.close, 18, '#3B1F2B', 2) + '</button>' +
      '<div style="flex:1"><h1 style="font-size:21px;font-weight:700;color:var(--plum)">' + title + '</h1>' + (st !== 'role' ? '<span class="small muted">Step ' + (o.edit ? (o.step + 1) + ' of ' + steps.length : o.step + ' of ' + (steps.length - 1)) + '</span>' : '') + '</div></div><div class="bar"><div style="width:' + pct + '%"></div></div></div>' +
      '<form class="sheet-body" data-form="ob" data-scroll="ob' + o.step + '" style="background:var(--bg)" novalidate>' + b + (o.err ? '<p class="err" role="alert">' + esc(o.err) + '</p>' : '') + '<button type="submit" class="sr">Next</button></form>' +
      '<div class="ob-foot">' + (o.step > 0 ? '<button type="button" class="btn btn-ghost" data-act="obBack">Back</button>' : '') + '<div style="flex:1"></div>' +
      '<button type="button" class="btn btn-primary" data-act="obNext">' + (last ? (o.edit ? 'Save changes' : 'Create account') : 'Next') + '</button></div>';
  }
  function obValidate(st) {
    var a = ui.ob.a, o = ui.ob;
    if (st === 'role' && !o.role) return 'Choose who this account is for.';
    if (st === 'basics' || st === 'supportBasics') {
      if (!a.name.trim()) return 'Please enter your name.';
      if (!o.edit && (a.pw || '').length < 4) return 'Your password needs at least 4 characters.';
    }
    if (st === 'cycle') {
      if (!a.unsure && !(+a.cycleLen >= 18 && +a.cycleLen <= 60)) return 'Enter a cycle length between 18 and 60 days, or check "Unpredictable or not sure".';
      if (!a.periodUnsure && !(+a.periodLen >= 1 && +a.periodLen <= 10)) return 'Enter how many days your period lasts (1 to 10), or check "Unpredictable or not sure".';
      if (!a.lastPeriod || a.lastPeriod > today()) return 'Choose the date your last period started.';
    }
    if (st === 'calendar' && !a.cal) return 'Choose Yes or No.';
    if (st === 'start' && !a.history) return 'Choose how you want to start.';
    if (st === 'supportCode' && a.code.trim()) {
      var c = a.code.trim().toUpperCase(), found = Object.keys(db.accounts).filter(function (id) { return db.accounts[id].inviteCode === c; });
      if (!found.length) return 'That code doesn\'t match anyone on this device. Check it, or leave it blank to skip.';
      if (!a.relationship) return 'Choose how you know this person.';
    }
    return '';
  }
  function obFinish() {
    var o = ui.ob, a = o.a;
    if (o.edit) {
      var m = me(); m.name = a.name.trim();
      ['age', 'cycleLen', 'unsure', 'periodLen', 'periodUnsure', 'lastPeriod', 'flow', 'pain', 'symptoms', 'bc', 'pregnancy', 'meds', 'diagnoses', 'why', 'whyOther'].forEach(function (k) { m.profile[k] = a[k]; });
      m.profile.cal = a.cal === 'Yes' || a.cal === true;
      ui.ob = null; anchorCache = {}; save(); location.hash = '#/profile'; toast('Your answers were saved'); return;
    }
    var id = uid(), acct = { id: id, type: o.role, name: a.name.trim(), pw: a.pw, created: today(), logs: {}, habits: {}, reminders: {} };
    if (o.role === 'cycle') {
      acct.profile = { age: a.age, cycleLen: a.unsure ? '' : a.cycleLen, unsure: a.unsure, periodLen: a.periodUnsure ? '' : a.periodLen, periodUnsure: !!a.periodUnsure, lastPeriod: a.lastPeriod, flow: a.flow, pain: a.pain, symptoms: a.symptoms, bc: a.bc, pregnancy: a.pregnancy, meds: a.meds, diagnoses: a.diagnoses, why: a.why, whyOther: a.whyOther, cal: a.cal === 'Yes' };
      acct.viewing = id;
      db.accounts[id] = acct;
      if (a.history === 'sample') genHistory(acct);
    } else {
      acct.profile = {};
      db.accounts[id] = acct;
      if (a.code.trim()) requestLink(id, a.code.trim().toUpperCase(), a.relationship);
    }
    db.session = id; ui.ob = null; resetView(); save(); location.hash = '#/today'; render();
    if (o.role === 'support' && a.code.trim()) toast('Request sent. We\'ll show you when it\'s approved.');
  }
  function requestLink(supporterId, code, rel) {
    var ownerId = Object.keys(db.accounts).filter(function (k) { return db.accounts[k].inviteCode === code; })[0];
    if (!ownerId) return 'That code doesn\'t match anyone on this device. Check for typos, or ask them to create a new code.';
    if (ownerId === supporterId) return 'That\'s your own code. Enter the code from the person you want to support.';
    var old = linkBetween(ownerId, supporterId), nm = db.accounts[ownerId].name;
    if (old && old.status === 'pending') return 'You already sent ' + nm + ' a request. It\'s waiting for their approval.';
    if (old && old.status === 'approved') return 'You\'re already connected with ' + nm + '.';
    if (old) db.links = db.links.filter(function (l) { return l !== old; });
    db.links.push({ owner: ownerId, supporter: supporterId, rel: rel || 'Other', status: 'pending', at: today(), seen: true });
    save(); return '';
  }

  // ---------- Today ----------
  function ring(a, c) {
    var L = c.L, P = c.P, ov = c.ov, pct = function (d) { return (d / L * 100).toFixed(2) + '%'; };
    // Four clearly different hues (red, teal, gold, indigo) that also differ in lightness,
    // with a thin gap between phases so the boundaries read even without color.
    var segs = [['var(--ph-period)', 0, P, 'Period'], ['var(--ph-fol)', P, ov - 3, 'Follicular'], ['var(--ph-ov)', ov - 3, ov + 1, 'Ovulation'], ['var(--ph-lut)', ov + 1, L, 'Luteal']];
    var gap = 0.5, stops = [];
    segs.forEach(function (s) { var a = s[1] / L * 100, b = s[2] / L * 100; stops.push('var(--bg) ' + a.toFixed(2) + '% ' + (a + gap).toFixed(2) + '%', s[0] + ' ' + (a + gap).toFixed(2) + '% ' + (b - gap).toFixed(2) + '%', 'var(--bg) ' + (b - gap).toFixed(2) + '% ' + b.toFixed(2) + '%'); });
    var grad = 'conic-gradient(' + stops.join(', ') + ')';
    var ang = ((c.day - 0.5) / L * 360).toFixed(1), cur = { Period: 0, Follicular: 1, 'Ovulation window': 2, Luteal: 3 }[c.phase];
    return '<div class="ringwrap" role="img" aria-label="Cycle day ' + c.day + ' of about ' + L + ', ' + c.phase + ' phase"><div class="ring" style="background:' + grad + '"></div>' +
      '<div class="ring-arm" style="transform:rotate(' + ang + 'deg)"><span class="ring-mark"></span></div>' +
      '<div class="ring-hole"><span class="small muted">Cycle day</span><b>' + c.day + '</b><span class="ring-phase"><i class="sw" style="background:' + segs[cur][0] + '"></i>' + esc(c.phase) + '</span></div></div>' +
      '<div class="legend phase-legend" aria-hidden="true">' + segs.map(function (s, i) { return '<span' + (i === cur ? ' class="cur"' : '') + '><i class="sw" style="background:' + s[0] + '"></i>' + s[3] + ' <em>days ' + (s[1] + 1) + (s[2] > s[1] + 1 ? '–' + s[2] : '') + '</em></span>'; }).join('') + '</div>';
  }
  function countdownText(a, k, c, own) {
    var n = diff(k, today()), log = own && a.logs[k];
    if (log && log.period === 'Yes') return n < 0 ? 'You logged your period this day' : 'You logged your period today';
    if (c.until === 0) return (n < 0 ? 'Was estimated period day ' : n > 0 ? 'Estimated period day ' : 'Estimated period day ') + c.day;
    var d = c.until + ' day' + (c.until === 1 ? '' : 's');
    var who = own ? 'Period' : firstName(a) + '\'s period';
    return n < 0 ? who + ' was ~' + d + ' away' : n > 0 ? who + ' ~' + d + ' away' : who + ' in ~' + d;
  }
  function renderToday() {
    var m = me(), s = subject();
    if (!s) return noSubject('today');
    var own = isOwn(), t = today(), k = ui.day || t, n = diff(k, t), c = cyc(s, k), st = stage(c), C = CONTENT[st];
    var tense = n < 0 ? 'past' : n > 0 ? 'future' : 'now';
    var h = '<div class="daynav"><button class="icon-btn" data-act="dayPrev" aria-label="Previous day"' + (n <= -7 ? ' disabled' : '') + '>' + svg(I.left, 20, '#3B1F2B', 2) + '</button>' +
      '<div class="daynav-mid"><h1>' + relName(k) + '</h1><span class="small muted">' + fmt(k, true) + '</span></div>' +
      '<button class="icon-btn" data-act="dayNext" aria-label="Next day"' + (n >= 7 ? ' disabled' : '') + '>' + svg(I.right, 20, '#3B1F2B', 2) + '</button></div>' +
      (n !== 0 ? '<button class="btn-text" style="align-self:center;min-height:32px" data-act="dayToday">Back to today</button>' : '') + viewingPill();
    if (m.type === 'cycle') h += approvalBanners(m);
    h += openRequests(m.id).map(reqTracker).join('');
    if (paused(s)) {
      var meno = s.profile.pregnancy === 'Menopause';
      h += '<section class="card"><h2>Predictions are paused</h2><p class="sub">' + (own ? (meno ? 'You said you\'ve reached menopause, so period and phase predictions are turned off. Any bleeding after menopause is worth checking with a doctor.' : 'You said you\'re pregnant, so period and phase predictions are turned off. Your doctor or midwife is the best guide right now.') : esc(firstName(s)) + '\'s predictions are paused right now, so there is no cycle estimate to show.') + '</p>' + (own ? '<a class="btn-text back" href="#/profile">Update in Profile</a>' : '') + '</section>';
    } else {
      h += ring(s, c) + '<div class="countdown"><strong>' + esc(countdownText(s, k, c, own)) + '</strong><a href="#/library/phases/' + PHASE_LIB[c.phase] + '" style="font-size:14px;font-weight:600">Learn about the ' + PHASE_NAME[c.phase] + ' phase</a></div>';
      if (uncertain(s)) h += '<p class="small muted" style="text-align:center;padding:0 12px">' + (own ? 'Your' : esc(firstName(s)) + '\'s') + ' cycle can be less predictable right now, so treat these dates as rough estimates.</p>';
    }
    if (own && n <= 0) {
      var log = s.logs[k], dayTxt = fmt(k), sk = streak(s), showStreak = log && n === 0;
      var title = showStreak ? sk + '-day streak!' : log ? 'You checked in on ' + dayTxt : (n === 0 ? 'How are you doing today?' : 'How were you doing on ' + dayTxt + '?');
      var sub = showStreak ? 'You checked in today · tap to review or edit' : log ? 'Tap to review or edit' : n === 0 ? '' : 'You can still add this day';
      h += '<button class="checkin-btn' + (log ? ' done' : '') + '" data-act="openCheckin" data-day="' + k + '"><span class="checkin-icon">' + svg(showStreak ? I.flame : log ? I.check : I.plus, 20, '#FFFFFF', 2.2) + '</span><span class="checkin-text"><span class="checkin-title">' + title + '</span>' +
        (sub ? '<span class="checkin-sub">' + sub + '</span>' : '') + '</span>' + svg(I.right, 20, '#5A1838', 2) + '</button>';
      var hd = add(k, -1), hab = s.habits[hd];
      h += '<button class="habit-btn' + (hab ? ' done' : '') + '" data-act="openHabits" data-day="' + hd + '"><span class="hb-icon">' + svg(hab ? I.check : I.clip, 18, hab ? '#FFFFFF' : '#A44849', 2.2) + '</span><span class="hb-text"><span class="hb-title">Daily Habits Check-in</span>' +
        (hab ? '<span class="hb-sub">Done for ' + relShort(hd) + ' · tap to edit</span>' : '') + '</span>' + svg(I.right, 20, '#5A1838', 2) + '</button>';
      if (log && n < 0) h += '<section class="card"><p class="eyebrow">WHAT YOU LOGGED</p><p style="font-size:15px">' + esc(log.period === 'Yes' ? 'Period, ' + (log.flow || 'flow not set').toLowerCase() + ' flow' : 'No period') + (log.symptoms && log.symptoms.length ? ' · ' + log.symptoms.map(chipLabel).join(', ') : '') + '</p></section>';
    }
    if (!paused(s)) {
      var f = feelFor(s, k, c), nm = firstName(s);
      var X = own ? EXTRA[st] : extraThem(st);
      var rel = own ? '' : relWith(s.id);
      var rows = own ? [
        [I.face, tense === 'past' ? 'You may have felt' : 'You might feel', f.text, f.note, 'feel'],
        [I.food, tense === 'past' ? 'Foods that may have helped' : tense === 'future' ? 'Plan to eat' : 'Eat', C.eat, '', 'eat'],
        [I.run, tense === 'past' ? 'Movement that fit' : tense === 'future' ? 'Plan to move' : 'Move', C.move, '', 'move'],
        [I.moon, tense === 'past' ? 'Sleep you likely needed' : 'Sleep', C.sleep, '', 'sleep']
      ] : viewFor(rel).today.map(function (key) { var r = supportRow(key, st, nm, tense); return [r.icon, r.label, r.value, '', key]; });
      h += '<section class="glance"><div class="glance-head"><h2>' + (own ? (tense === 'past' ? 'That day at a glance' : tense === 'future' ? 'What to expect' : 'Today at a glance') : (tense === 'past' ? 'How ' + esc(nm) + ' may have been' : tense === 'future' ? 'What to expect for ' + esc(nm) : 'Supporting ' + esc(nm) + ' today')) + '</h2><span class="tag tag-sand">AI ESTIMATE</span></div>' +
        (own ? '' : '<p class="small muted" style="margin:-6px 0 10px">Picked for you as ' + esc(relPhrase(rel)) + ': ' + esc(viewFor(rel).focus) + '.</p>') +
        rows.map(function (r) {
          var key = r[4], open = !!ui.gOpen[key], lk = EXTRA_LINK[key] || ['phases/' + PHASE_LIB[c.phase], 'the ' + PHASE_NAME[c.phase] + ' phase'];
          return '<div class="g-row"><button type="button" class="g-btn" data-act="gToggle" data-k="' + key + '" aria-expanded="' + open + '" aria-controls="gx-' + key + '"><span class="g-icon">' + svg(r[0], 22, '#A44849') + '</span><span><span class="g-label">' + esc(r[1]) + '</span><span class="g-value">' + esc(r[2]) + '</span>' + (r[3] ? '<span class="g-note">' + esc(r[3]) + '</span>' : '') + '</span>' +
            '<span class="g-more">' + (open ? 'Less' : 'Why') + svg(I.down, 16, '#8E3B3D', 2.2) + '</span></button>' +
            (open ? '<div class="g-extra" id="gx-' + key + '">' + esc(X[key]) + '<br><a href="#/library/' + lk[0] + '">Read more about ' + esc(lk[1]) + '</a>' + '</div>' : '') + '</div>';
        }).join('') + '</section>';
    }
    h += note(AI_NOTE);
    return '<main class="screen" data-scroll="today">' + h + '</main>' + nav('today');
  }

  function extraThem(st) { var o = {}, k; for (k in EXTRA[st]) o[k] = EXTRA[st][k]; for (k in EXTRA_THEM[st]) o[k] = EXTRA_THEM[st][k]; return o; }
  // One row of a close relationship's view. Labels speak to the supporter about the other person.
  function supportRow(key, st, nm, tense) {
    var C = CONTENT[st], S = SUPPORT[st], past = tense === 'past';
    return {
      feel: { icon: I.face, label: nm + (past ? ' may have felt' : ' might feel'), value: C.feel },
      help: { icon: I.heart, label: past ? 'What may have helped' : 'How you can help', value: C.help },
      snack: { icon: I.food, label: 'Snacks to have around', value: C.snack },
      together: { icon: I.run, label: 'Ideas to do together', value: C.together },
      supplies: { icon: I.clip, label: 'Supplies to have ready', value: S.supplies },
      checkin: { icon: I.heart, label: 'Ways to check in', value: S.checkin },
      plans: { icon: I.sun, label: nm + '\'s energy for plans', value: ENERGY_WORDS[C.e] + '. ' + S.plans }
    }[key];
  }
  // Requests waiting on a cycle tracker.
  function approvalBanners(m) {
    var pend = linksAsOwner(m.id).filter(function (l) { return l.status === 'pending'; });
    return pend.map(function (l) {
      var p = db.accounts[l.supporter], rel = relOf(l);
      return '<div class="banner" role="status"><p style="font-weight:700">' + esc(p.name) + ' wants to connect' + (rel && rel !== 'Other' ? ' as your ' + esc(rel.toLowerCase()) : '') + '</p><p class="small muted">As ' + esc(rel && rel !== 'Other' ? 'your ' + rel.toLowerCase() : 'a close relationship') + ', they\'d see your estimated calendar with a focus on ' + esc(focusForOwner(rel)) + '. They never see your check-ins, habits or calendar.</p><div style="display:flex;gap:8px"><button class="btn btn-primary btn-sm" data-act="linkApprove" data-id="' + l.supporter + '">Approve</button><button class="btn btn-ghost btn-sm" data-act="linkDecline" data-id="' + l.supporter + '">Decline</button></div></div>';
    }).join('');
  }

  // ---------- Check-in sheet ----------
  function openCheckin(k) {
    var log = me().logs[k];
    ui.sheet = { kind: 'checkin', day: k, period: log ? log.period : null, flow: log ? log.flow : null, text: log ? log.text || '' : '', removed: log && log.removed ? log.removed.slice() : [], picked: log && log.picked ? log.picked.slice() : [], err: '', isNew: !log };
    render(); focusId('sh-close');
  }
  function checkinItems() { var sh = ui.sheet; return readSymptoms(sh.text, me().profile.symptoms); }
  function aiBox() {
    var sh = ui.sheet, items = checkinItems();
    if (!sh.text.trim()) return '<p class="small muted">' + svg(I.spark, 14, '#A44849', 2) + ' AI will list what it understood here so you can check it.</p>';
    if (!items.length) return '<div class="aibox"><p class="small"><b>AI didn\'t find any symptoms it knows.</b> That\'s okay. Your note is still saved as you wrote it.</p></div>';
    var severe = items.some(function (i) { return i.level === 'Severe' && sh.removed.indexOf(i.name) < 0; });
    return '<div class="aibox"><p class="small"><b>' + svg(I.spark, 14, '#A44849', 2) + ' AI understood:</b></p><div class="chips" style="gap:6px">' +
      items.map(function (i) { var off = sh.removed.indexOf(i.name) > -1; return '<button type="button" class="aichip' + (i.mood ? ' mood' : '') + (off ? ' off' : '') + '" data-act="aiChip" ' + dv(i.name) + ' aria-pressed="' + !off + '" aria-label="' + esc(chipLabel(i)) + (off ? ', removed. Tap to add back' : '. Tap to remove') + '">' + esc(chipLabel(i)) + (off ? '' : svg(I.close, 14, '#FFFFFF', 2.4)) + '</button>'; }).join('') +
      '</div><p class="small muted">Tap a chip to remove it if AI got it wrong. AI can make mistakes.</p>' + (severe ? '<p class="warn" role="note">Severe pain that keeps you from normal activities is worth talking to a doctor about.</p>' : '') + '</div>';
  }
  function renderCheckin() {
    var sh = ui.sheet, n = diff(sh.day, today()), when = n === 0 ? 'today' : 'on ' + fmt(sh.day);
    var b = '<div class="qblock"><p class="q">' + (n === 0 ? 'Are you on your period today?' : 'Were you on your period ' + when + '?') + '</p><div class="tiles cols-2">' + ['Yes', 'No'].map(function (o) { return chip(sh.period === o, 'ciPeriod', dv(o), o, 'tile'); }).join('') + '</div></div>';
    if (sh.period === 'Yes') {
      b += '<div class="qblock"><p class="q">How heavy ' + (n === 0 ? 'is' : 'was') + ' your flow?</p><div class="tiles cols-4">' + ['Spotting', 'Light', 'Medium', 'Heavy'].map(function (o) { return chip(sh.flow === o, 'ciFlow', dv(o), o, 'tile'); }).join('') + '</div><p class="small muted">Spotting is a few drops. Heavy means changing a pad or tampon every couple of hours.</p></div>';
    }
    var usual = me().profile.symptoms || [];
    if (usual.length) b += '<div class="qblock"><p class="q">Any of your usual symptoms?</p><p class="small muted">From your sign-up answers. Tap any that apply.</p><div class="chips">' + usual.map(function (u) { return chip(sh.picked.indexOf(u) > -1, 'ciUsual', dv(u), esc(u)); }).join('') + '</div></div>';
    b += '<div class="qblock"><label class="q" for="ci-text">Any other notable symptoms?</label><textarea id="ci-text" class="field" data-input="ciText" placeholder="e.g. I have bad cramps, a headache, and I\'m moody">' + esc(sh.text) + '</textarea><div id="ai-box">' + aiBox() + '</div></div>';
    return sheetFrame('Daily check-in', fmt(sh.day, true) + (n === 0 ? ' (today)' : ''), b,
      (sh.err ? '<p class="err" role="alert">' + esc(sh.err) + '</p>' : '') + '<button class="btn btn-primary btn-block" data-act="ciSave">' + (sh.isNew ? 'Save check-in' : 'Save changes') + '</button>');
  }
  function sheetFrame(title, sub, body, foot) {
    return '<div class="overlay" data-act="sheetBackdrop"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-title"><div class="sheet-head"><div class="grabber"></div><div class="sheet-title"><div><h2 id="sh-title" style="font-size:21px;font-weight:700;color:var(--plum)">' + title + '</h2><span class="small muted">' + esc(sub) + '</span></div>' +
      '<button class="icon-btn" id="sh-close" data-act="sheetClose" aria-label="Close">' + svg(I.close, 18, '#3B1F2B', 2) + '</button></div></div><div class="sheet-body" data-scroll="sheet">' + body + '</div><div class="sheet-foot">' + foot + '</div></div></div>';
  }
  function saveCheckin() {
    var sh = ui.sheet, a = me();
    if (!sh.period) { sh.err = 'Please answer whether you ' + (diff(sh.day, today()) === 0 ? 'are' : 'were') + ' on your period.'; return render(); }
    var items = checkinItems().filter(function (i) { return sh.removed.indexOf(i.name) < 0; });
    sh.picked.forEach(function (u) { if (!items.some(function (i) { return i.name === u; })) items.push({ name: u, level: null, mood: u === 'Mood changes' }); });
    a.logs[sh.day] = { period: sh.period, flow: sh.period === 'Yes' ? sh.flow : null, text: sh.text.trim(), symptoms: items, removed: sh.removed.slice(), picked: sh.picked.slice() };
    anchorCache = {}; save();
    var celebrate = sh.isNew && sh.day === today();
    if (celebrate) ui.sheet = { kind: 'celebrate', n: streak(a), t: Date.now() };
    else { ui.sheet = null; toast('Check-in saved'); return; }
    render(); focusId('cel-continue');
  }

  // ---------- Celebration ----------
  function renderCelebrate() {
    var sh = ui.sheet, a = me(), y = add(today(), -1), colors = ['#A44849', '#EFBE93', '#C9806A', '#5A1838', '#F7D9BE'], conf = '';
    for (var i = 0; i < 36; i++) conf += '<i class="confetti" aria-hidden="true" style="left:' + ((i * 29) % 100) + '%;background:' + colors[i % 5] + ';animation-duration:' + (1.8 + (i % 7) * 0.25) + 's;animation-delay:' + ((i % 9) * 0.08) + 's;transform:rotate(' + (i * 37) + 'deg)"></i>';
    var hab = a.habits[y];
    return '<div class="celebrate" role="dialog" aria-modal="true" aria-labelledby="cel-title">' + conf +
      '<div class="bignum" aria-hidden="true">' + sh.n + '</div><h2 id="cel-title">' + sh.n + '-day streak!</h2>' +
      '<p class="sub" style="max-width:290px">' + (sh.n === 1 ? 'Nice start! Check in tomorrow to keep it going.' : 'Each check-in makes your predictions a little smarter.') + '</p>' +
      '<button class="btn btn-primary btn-block" id="cel-continue" data-act="celDone">Continue</button>' +
      (hab ? '' : '<button class="habit-card" data-act="celHabits"><span style="flex:1;display:flex;flex-direction:column;gap:2px"><b style="font-size:16px">Complete your daily habits survey for yesterday?</b><span class="small muted">Food, medications, sleep and exercise. Optional, and it doesn\'t affect your streak.</span></span>' + svg(I.right, 20, '#5A1838', 2) + '</button>') + '</div>';
  }

  // ---------- Habits sheet ----------
  function openHabits(k) {
    var h = me().habits[k];
    ui.sheet = { kind: 'habits', day: k, food: h ? h.food : '', fremoved: h && h.fremoved ? h.fremoved.slice() : [], fcats: {}, fedit: null, meds: h ? h.meds.slice() : [], medOther: h ? h.medOther || '' : '', otherOn: !!(h && h.medOther), sleep: h && h.sleep != null ? String(h.sleep) : '', ex: h ? h.ex : null, exMin: h && h.exHrs ? String(Math.round(h.exHrs * 60)) : '', types: h ? h.types.slice() : [], err: '' };
    render(); focusId('sh-close');
  }
  function hrs(v) { v = +v; var hh = Math.floor(v), mm = Math.round((v - hh) * 60); return (hh ? hh + ' hr' + (hh === 1 ? '' : 's') : '') + (mm ? (hh ? ' ' : '') + mm + ' min' : '') || '0 hrs'; }
  // The user's own food-group choices: ones they set in this sheet win over ones remembered from before.
  function foodOverrides() { var o = {}, k, learned = me().foodCats || {}, cur = ui.sheet.fcats || {}; for (k in learned) o[k] = learned[k]; for (k in cur) o[k] = cur[k]; return o; }
  function foodBox() {
    var sh = ui.sheet, f = readFoodItems(sh.food, foodOverrides());
    if (!sh.food.trim()) return '';
    if (!f.length) return '<p class="small muted">AI couldn\'t pick out any foods yet. Your note is still saved as you wrote it.</p>';
    var kept = f.filter(function (x) { return sh.fremoved.indexOf(x.name) < 0; }), cats = catsOf(kept);
    return '<div class="aibox"><p class="small"><b>' + svg(I.spark, 14, '#A44849', 2) + ' AI found these foods:</b></p><ul class="foodlist">' + f.map(function (x) {
      var off = sh.fremoved.indexOf(x.name) > -1, editing = sh.fedit === x.name;
      return '<li class="foodrow' + (off ? ' off' : '') + '"><div class="foodrow-top"><span class="foodrow-text"><b>' + esc(x.name) + '</b><span class="small muted">' + (off ? 'Removed' : esc(x.cats.length ? x.cats.join(', ') : 'No food group') + (x.user ? ' · set by you' : '')) + '</span></span>' +
        (off ? '' : '<button type="button" class="btn-text foodrow-btn" data-act="foodEdit" ' + dv(x.name) + ' aria-expanded="' + editing + '">' + (editing ? 'Done' : 'Change group') + '</button>') +
        '<button type="button" class="icon-btn foodrow-x" data-act="foodChip" ' + dv(x.name) + ' aria-label="' + (off ? 'Add back ' : 'Remove ') + esc(x.name) + '">' + svg(off ? I.plus : I.close, 16, '#A44849', 2.2) + '</button></div>' +
        (editing && !off ? '<div class="foodrow-edit"><p class="small muted">Which food groups is ' + esc(x.name.toLowerCase()) + '? Choose any.</p><div class="chips" style="gap:6px">' + FOOD_GROUPS.map(function (g) { return chip(x.cats.indexOf(g) > -1, 'foodCat', dv(x.name) + ' data-c="' + esc(g) + '"', esc(g), 'chip chip-sm'); }).join('') + '</div>' + (x.user ? '<button type="button" class="btn-text" style="font-size:13px;min-height:36px;padding-left:0" data-act="foodReset" ' + dv(x.name) + '>Go back to AI\'s guess</button>' : '') + '</div>' : '') + '</li>';
    }).join('') + '</ul>' +
      '<p class="small"><b>Food groups:</b> ' + esc(cats.length ? cats.join(', ') : 'none recognized yet') + '</p><p class="small muted">If AI sorted a food wrong, tap <b>Change group</b>. The app remembers your choice next time. Tap × to remove a food. AI can make mistakes.</p></div>';
  }
  function renderHabits() {
    var sh = ui.sheet, meds = (me().profile.meds || []).concat(['None']);
    var b = '<div class="qblock"><label class="q" for="hb-food">What types of food did you eat?</label><textarea id="hb-food" class="field" data-input="hbFood" placeholder="Ex: I had some chocolate, a decent amount of dairy, and a few turkey sandwiches">' + esc(sh.food) + '</textarea><div id="food-box">' + foodBox() + '</div></div>' +
      '<div class="qblock"><p class="q">Did you take any medications?</p><div class="chips">' + meds.map(function (m) { return chip(sh.meds.indexOf(m) > -1, 'hbMed', dv(m), esc(m)); }).join('') + chip(sh.otherOn, 'hbOther', '', 'Other') + '</div>' +
      (sh.otherOn ? '<label class="sr" for="hb-other">Other medication</label><input id="hb-other" class="field" type="text" placeholder="What else did you take?" value="' + esc(sh.medOther) + '" data-input="hbOtherText">' : '') + '</div>' +
      '<div class="qblock"><label class="q" for="hb-sleep">How long did you sleep?</label><div class="unitrow"><input id="hb-sleep" class="field" type="number" inputmode="decimal" min="0" max="24" step="0.5" placeholder="e.g. 7.5" value="' + esc(sh.sleep) + '" data-input="hbSleep"><span class="sub">hours</span></div></div>' +
      '<div class="qblock"><p class="q">Did you exercise?</p><div class="tiles cols-2">' + ['Yes', 'No'].map(function (o) { return chip(sh.ex === o, 'hbEx', dv(o), o, 'tile'); }).join('') + '</div></div>';
    if (sh.ex === 'Yes') {
      b += '<div class="qblock"><label class="q" for="hb-exm">How long did you exercise?</label><div class="unitrow"><input id="hb-exm" class="field" type="number" inputmode="numeric" min="0" max="1440" step="5" placeholder="e.g. 30" value="' + esc(sh.exMin) + '" data-input="hbExMin"><span class="sub">minutes</span></div></div>' +
        '<div class="qblock"><p class="q">What types?</p><div class="chips">' + ['Aerobic', 'Strength', 'Flexibility', 'Balance'].map(function (o) { return chip(sh.types.indexOf(o) > -1, 'hbType', dv(o), o); }).join('') + '</div></div>';
    }
    return sheetFrame('Daily Habits Check-in', 'For ' + relShort(sh.day) + ', ' + fmt(sh.day, true), b, (sh.err ? '<p class="err" role="alert">' + esc(sh.err) + '</p>' : '') + '<button class="btn btn-primary btn-block" data-act="hbSave">Save habits</button><p class="small muted" style="text-align:center">Optional. Doesn\'t affect your streak.</p>');
  }

  // ---------- Calendar ----------
  function renderCalendar() {
    var s = subject();
    if (!s) return noSubject('calendar');
    var own = isOwn(), t = today();
    if (!ui.cal) { var d0 = parse(t); ui.cal = { y: d0.getFullYear(), m: d0.getMonth(), sel: t, topic: null }; }
    var c = ui.cal;
    if (c.topic && TOPICS[c.topic]) return renderTopic(TOPICS[c.topic], fmt(c.sel)) + nav('calendar');
    var first = new Date(c.y, c.m, 1), len = new Date(c.y, c.m + 1, 0).getDate(), cells = '', pz = paused(s), ev = own ? events(s) : {};
    var rel = own ? '' : relWith(s.id), V = viewFor(rel), showFertile = s.profile.bc !== 'Yes' && (own || V.fertile);
    for (var i = 0; i < first.getDay(); i++) cells += '<div class="cell"></div>';
    for (var d = 1; d <= len; d++) {
      var k = keyOf(new Date(c.y, c.m, d)), cy = cyc(s, k), isToday = k === t, sel = k === c.sel, past = k <= t;
      var log = own ? s.logs[k] : null, cls = 'day', kind = '';
      if (log && log.period === 'Yes') { cls += ' period'; kind = ', period logged'; }
      else if (!pz && cy.phase === 'Period' && !(log && past)) { cls += ' pred'; kind = ', estimated period'; }
      else if (!pz && cy.fertile && showFertile) { cls += ' fertile'; kind = ', estimated fertile window'; }
      if (isToday) cls += ' today';
      if (sel) cls += ' sel';
      if (log) cls += ' logged';
      cells += '<div class="cell"><button class="' + cls + '" data-act="calSel" data-day="' + k + '" aria-pressed="' + sel + '" aria-label="' + esc(fmt(k, true) + (isToday ? ', today' : '') + kind + (log ? ', checked in' : '') + (ev[k] ? ', event' : '')) + '"><span>' + d + '</span><span class="dot"></span></button></div>';
    }
    var k2 = c.sel, sc = cyc(s, k2), n = diff(k2, t), isPast = n < 0;
    var badge = n === 0 ? '<span class="tag tag-ink">Today</span>' : !own ? '<span class="tag tag-sand">Estimate</span>' : isPast ? (s.logs[k2] ? '<span class="tag tag-pri">Logged</span>' : '<span class="tag tag-dashed">Not logged</span>') : '<span class="tag tag-sand">Prediction</span>';
    var body = '<div class="dayhead"><div style="display:flex;flex-direction:column;gap:2px"><h2 style="font-size:20px;font-weight:700;color:var(--plum)">' + esc(fmt(k2, true)) + '</h2>' + (pz ? '' : '<span class="sub" style="font-size:14px">Cycle day ' + sc.day + ' · ' + sc.phase + '</span>') + '</div>' + badge + '</div>';
    if (own && ev[k2]) {
      var rem = !!s.reminders[k2];
      body += '<section class="event"><div class="event-kicker">' + svg(I.spark, 16, '#EFBE93', 2) + 'AI suggestion from your calendar (demo)</div><p style="font-size:15px;font-weight:700">' + esc(ev[k2].time + ' · ' + ev[k2].title) + '</p><p class="event-tip">' + esc(eventTip(s, k2)) + '</p>' +
        '<button class="event-btn' + (rem ? ' on' : '') + '" data-act="reminder" aria-pressed="' + rem + '">' + (rem ? 'Reminder added' : 'Add a reminder') + '</button><p style="font-size:12px;color:#E9CBD6">AI can make mistakes. Not medical advice.</p></section>';
    }
    if (own) {
      var log2 = s.logs[k2], hab = s.habits[k2];
      if (!log2 && n <= 0) body += '<section class="card missing"><span>' + svg(I.clip, 28, '#A44849') + '</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><p style="font-size:15px;font-weight:700">' + (n === 0 ? 'You haven\'t checked in today' : 'No check-in this day') + '</p><p class="small muted">' + (n === 0 ? 'A quick check-in helps the app learn your patterns.' : 'You can still add one.') + '</p></div><button class="btn btn-primary btn-sm" data-act="openCheckin" data-day="' + k2 + '">' + (n === 0 ? 'Check in now' : 'Add check-in') + '</button></section>';
      if (log2) {
        var rows = [{ label: 'Period', value: log2.period === 'Yes' ? 'Yes' + (log2.flow ? ', ' + log2.flow.toLowerCase() + ' flow' : '') : 'No', topic: 'flow' },
          { label: 'Symptoms', value: log2.symptoms && log2.symptoms.length ? log2.symptoms.map(chipLabel).join(', ') : 'None noted', topic: log2.symptoms && log2.symptoms.some(function (x) { return x.name === 'Cramps'; }) ? 'cramps' : log2.symptoms && log2.symptoms.some(function (x) { return x.mood; }) ? 'mood' : 'symptoms' }];
        if (log2.text) rows.push({ label: 'Your note', value: log2.text, topic: 'symptoms' });
        body += '<section class="card card-tight"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px"><p class="eyebrow">WHAT YOU LOGGED</p><button class="btn btn-outline btn-sm" data-act="openCheckin" data-day="' + k2 + '">' + svg(I.pencil, 15, '#A44849', 2) + 'Edit check-in</button></div>' + rows.map(seeRow).join('') + '</section>';
      }
      if (n < 0 || hab) {
        body += '<section class="card card-tight"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px"><p class="eyebrow">DAILY HABITS</p><button class="btn btn-outline btn-sm" data-act="openHabits" data-day="' + k2 + '">' + (hab ? svg(I.pencil, 15, '#A44849', 2) + 'Edit' : svg(I.plus, 15, '#A44849', 2) + 'Add') + '</button></div>' +
          (hab ? [{ label: 'Foods eaten', value: (hab.items && hab.items.length ? hab.items.map(function (x) { return x.name; }).join(', ') : hab.food) || 'Not noted', topic: 'cravings' }, { label: 'Food groups', value: (hab.foods || []).join(', ') || 'Not sorted', topic: 'cravings' }, { label: 'Medications', value: hab.meds.concat(hab.medOther ? [hab.medOther] : []).join(', ') || 'None', topic: 'meds' }, { label: 'Sleep', value: hab.sleep == null ? 'Not noted' : hrs(hab.sleep), topic: 'sleep' }, { label: 'Exercise', value: hab.ex === 'Yes' ? (hab.exHrs ? hrs(hab.exHrs) : 'Yes') + (hab.types.length ? ' · ' + hab.types.join(', ').toLowerCase() : '') : hab.ex || 'Not noted', topic: 'energy' }].map(seeRow).join('') : '<p class="small muted" style="padding:6px 0 10px">Optional: food, medications, sleep and exercise.</p>') + '</section>';
      }
    }
    if (!pz && (n >= 0 || !own)) {
      var C = CONTENT[stage(sc)], f = feelFor(s, k2, sc);
      var pr = [{ label: 'Phase', value: sc.phase + ', day ' + sc.day, topic: 'phase' }];
      if (own) pr.push({ label: 'You might feel', value: f.text, topic: f.topic }, { label: 'Energy', value: ENERGY_WORDS[C.e], topic: 'energy' }, { label: 'Sleep need', value: C.sleep, topic: 'sleep' });
      else {
        if (sc.phase !== 'Period' && sc.until) pr.push({ label: 'Next period', value: 'In about ' + sc.until + ' day' + (sc.until === 1 ? '' : 's'), topic: 'flow' });
        V.cal.forEach(function (key) { var r = supportRow(key, stage(sc), firstName(s), isPast ? 'past' : 'now'); pr.push({ label: r.label, value: r.value, topic: key === 'plans' ? 'energy' : key === 'checkin' ? 'mood' : f.topic }); });
      }
      body += '<section class="card card-tight"><p class="eyebrow" style="padding-top:10px">' + (isPast ? 'ESTIMATE FOR THAT DAY' : 'PREDICTION') + '</p>' + pr.map(seeRow).join('') + '</section>';
    }
    body += note('<strong>AI can make mistakes.</strong> Predictions and fertile days are estimates, not medical advice or birth control. Ask a doctor about health concerns.');
    return '<div class="split"><div class="cal-top">' + viewingPill() + '<div class="cal-head"><h1>' + MONTHS[c.m] + ' ' + c.y + '</h1>' +
      (c.sel !== t || c.m !== parse(t).getMonth() ? '<button class="btn btn-outline btn-sm" style="min-height:36px" data-act="calToday">Today</button>' : '') +
      '<button class="icon-btn" data-act="calPrev" aria-label="Previous month">' + svg(I.left, 20, '#3B1F2B', 2) + '</button><button class="icon-btn" data-act="calNext" aria-label="Next month">' + svg(I.right, 20, '#3B1F2B', 2) + '</button></div>' +
      '<div class="grid7">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (w) { return '<span class="wd" aria-hidden="true">' + w + '</span>'; }).join('') + cells + '</div>' +
      '<div class="legend" style="justify-content:flex-start"><span><i class="sw" style="background:var(--pri)"></i>Period logged</span><span><i class="sw" style="background:var(--rose);border:1.5px dashed var(--pri)"></i>Estimated period</span>' + (showFertile ? '<span><i class="sw" style="background:var(--ov-soft)"></i>Fertile window (est.)</span>' : '') + (own ? '<span><i class="sw" style="width:6px;height:6px;background:var(--pri)"></i>Checked in</span>' : '') + '</div></div>' +
      '<div class="scroll" data-scroll="calday">' + body + '</div></div>' + nav('calendar');
  }
  function renderTopic(t, backLabel) {
    return '<main class="screen" data-scroll="topic"><button class="btn-text back" data-act="topicClose">' + svg(I.left, 20, '#A44849', 2) + 'Back to ' + esc(backLabel) + '</button>' +
      '<h1 class="h1-sm">' + esc(t.title) + '</h1>' + supporterReadNote() + '<p class="topic-intro">' + esc(t.intro) + '</p>' +
      '<section class="card"><h2>What can help</h2>' + t.points.map(function (p) { return '<div class="bullet"><p>' + esc(p) + '</p></div>'; }).join('') + '</section>' +
      '<section class="doctor"><h2>When to see a doctor</h2><p>' + esc(t.doctor) + '</p></section>' + sourceLink(t.src) +
      '<a href="#/library" style="font-size:15px;font-weight:600;min-height:40px;display:flex;align-items:center">Browse more in the Library</a><p class="small muted">General information, not medical advice. Your doctor knows your health best.</p></main>';
  }
  // Health articles are written to the person tracking. Remind supporters who "you" means there.
  function supporterReadNote() {
    var m = me(), s = subject();
    if (!m || isOwn() || !s) return '';
    return '<p class="reader-note">' + svg(I.people, 16, '#5A1838', 2) + '<span>Written for the person tracking their cycle. Where it says "you," think of ' + esc(firstName(s)) + '.</span></p>';
  }
  function sourceLink(s) { return '<a class="source" href="' + esc(s.url) + '" target="_blank" rel="noopener"><span class="source-text"><span class="source-name">' + esc(s.name) + '</span><span style="font-size:12px;color:var(--muted)">' + esc(s.domain) + ' · opens in a new tab</span></span>' + svg(I.ext, 18, '#A44849', 2) + '</a>'; }

  // ---------- Library ----------
  var BANDS = ['#EFBE93', '#C9806A', '#A44849', '#F7D9BE', '#8E3B3D', '#EFBE93', '#C9806A', '#A44849'];
  var DARK = ['#A44849', '#8E3B3D'];
  function renderLibrary(catId, subId) {
    var cat = null, sub = null, idx = 0, h;
    LIBRARY.forEach(function (c, i) { if (c.id === catId) { cat = c; idx = i; } });
    if (cat) cat.subs.forEach(function (x) { if (x.id === subId) sub = x; });
    var s = subject(), sup = s && !isOwn();
    var back = ui.libFrom ? '<button class="btn-text back" data-act="libBack">' + svg(I.left, 20, '#A44849', 2) + 'Back to ' + esc(ui.libFrom.label) + '</button>' : '';
    if (!cat) {
      h = back + '<div class="pagehead"><h1 class="h1">Library</h1><p class="sub">' + (sup ? 'Trusted info about cycles, so you can understand what ' + esc(firstName(s)) + ' may be going through. Pick a topic to explore.' : 'Trusted info about cycles. Pick a topic to explore.') + '</p></div><div class="libgrid">' + LIBRARY.map(function (c, i) { return '<a class="libcard" href="#/library/' + c.id + '"><span class="libband" style="background:' + BANDS[i] + '"></span><span class="libbody"><span class="libname">' + esc(c.name) + '</span><span class="libdesc">' + esc(c.desc) + '</span><span class="libcount">' + c.subs.length + ' topics</span></span></a>'; }).join('') + '</div>';
    } else if (!sub) {
      var bg = BANDS[idx], dark = DARK.indexOf(bg) > -1;
      h = (back || '<a class="btn-text back" href="#/library">' + svg(I.left, 20, '#A44849', 2) + 'Library</a>') + '<div class="cathead" style="background:' + bg + ';color:' + (dark ? '#FFFFFF' : '#3B1F2B') + '"><h1 style="font-size:26px;font-weight:700">' + esc(cat.name) + '</h1><p style="font-size:15px;line-height:1.45">' + esc(cat.desc) + '</p></div>' +
        cat.subs.map(function (x) { return '<a class="subcard" href="#/library/' + cat.id + '/' + x.id + '"><span style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font-size:16px;font-weight:700">' + esc(x.title) + '</span><span style="font-size:14px;line-height:1.35;color:var(--muted)">' + esc(x.summary) + '</span></span>' + svg(I.right, 20, '#A44849', 2) + '</a>'; }).join('');
    } else {
      h = back + '<nav class="crumbs" aria-label="Breadcrumb"><a href="#/library">Library</a><span aria-hidden="true" class="muted">/</span><a href="#/library/' + cat.id + '">' + esc(cat.name) + '</a></nav><h1 class="h1-sm">' + esc(sub.title) + '</h1>' + supporterReadNote() + '<p class="topic-intro" style="line-height:1.6">' + esc(sub.overview) + '</p>' +
        '<section class="card"><h2>Key points</h2>' + sub.points.map(function (p) { return '<div class="bullet"><p>' + esc(p) + '</p></div>'; }).join('') + '</section><h2 style="font-size:16px;font-weight:700;margin-top:4px">Learn more from trusted sources</h2>' + sub.sources.map(sourceLink).join('') +
        note('<strong>General information, not medical advice.</strong> Summaries may contain mistakes. Ask a doctor about your own health.');
    }
    return '<main class="screen" data-scroll="lib">' + h + '</main>' + nav('library');
  }

  // ---------- Forecast ----------
  function renderForecast() {
    var s = subject();
    if (!s) return noSubject('forecast');
    var own = isOwn(), t = today(), ev = own ? events(s) : {}, nm = firstName(s);
    if (paused(s)) return '<main class="screen"><div class="pagehead"><h1 class="h1">7-day forecast</h1></div>' + viewingPill() + '<section class="card"><h2>Forecast paused</h2><p class="sub">' + (own ? 'Predictions are turned off during ' + (s.profile.pregnancy === 'Menopause' ? 'menopause' : 'pregnancy') + '.' : esc(nm) + '\'s predictions are paused right now.') + '</p></section></main>' + nav('forecast');
    var V = viewFor(own ? '' : relWith(s.id)), FC_K = { help: 'HELP', snack: 'SNACKS', together: 'TOGETHER', supplies: 'SUPPLIES', checkin: 'CHECK IN', plans: 'PLANS', feel: 'FEEL' };
    var rows = '';
    for (var i = 0; i < 7; i++) {
      var k = add(t, i), c = cyc(s, k), C = CONTENT[stage(c)], open = ui.fcOpen === i, per = c.phase === 'Period', f = feelFor(s, k, c);
      var detail = open ? '<div class="fc-detail">' + (ev[k] ? '<div class="fc-event"><strong>' + esc(ev[k].time + ' ' + ev[k].title + '.') + '</strong> ' + esc(eventTip(s, k)) + '</div>' : '') +
        (own ? '<div class="kv"><span class="kv-k">SLEEP</span><span class="kv-v">' + esc(C.sleep) + '</span></div><div class="kv"><span class="kv-k">MOVE</span><span class="kv-v">' + esc(C.move) + '</span></div><div class="kv"><span class="kv-k">EAT</span><span class="kv-v">' + esc(C.eat) + '</span></div>'
          : V.fc.map(function (key) { return '<div class="kv"><span class="kv-k">' + FC_K[key] + '</span><span class="kv-v">' + esc(supportRow(key, stage(c), nm, 'now').value) + '</span></div>'; }).join('')) +
        '<p class="why"><strong>Why:</strong> ' + esc(C.why + (own && f.note ? ' ' + f.note : '')) + '</p></div>' : '';
      rows += '<div class="fc' + (per ? ' period' : '') + (open ? ' open' : '') + '"><button class="fc-btn" data-act="fcToggle" data-i="' + i + '" aria-expanded="' + open + '"><span class="fc-top"><span class="fc-day">' + (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DL[parse(k).getDay()]) + ' <span>· ' + MON[parse(k).getMonth()] + ' ' + parse(k).getDate() + '</span></span><span class="tag ' + (per ? 'tag-pri' : 'tag-sand') + '">' + (per ? 'Period' : c.phase === 'Ovulation window' ? 'Ovulation' : c.phase) + '</span><span class="chev">' + svg(I.down, 20, '#75535F', 2) + '</span></span>' +
        '<span class="fc-head">' + esc(per && c.day === 1 ? 'Period likely starts · ' + C.feel.toLowerCase() : (own ? '' : nm + ': ') + C.feel) + '</span><span class="energy"><span class="energy-label">Energy</span><span class="energy-track"><span class="energy-fill" style="width:' + C.e * 20 + '%;background:' + (C.e <= 1 ? 'var(--pri)' : 'var(--terra)') + '"></span></span><span class="energy-word">' + ENERGY_WORDS[C.e] + '</span></span></button>' + detail + '</div>';
    }
    return '<main class="screen" data-scroll="fc" style="gap:12px"><div class="pagehead" style="gap:6px;padding-bottom:6px"><h1 class="h1">' + (own ? 'Your 7-day forecast' : nm + '\'s 7-day forecast') + '</h1><p class="sub">Built from cycle research and ' + (own ? 'your own logs' : 'their estimated cycle, with tips picked for you as ' + esc(relPhrase(relWith(s.id)))) + '. Tap a day for details.</p></div>' + viewingPill() +
      rows + note('<strong>AI can make mistakes.</strong> This forecast is an estimate. It is not medical advice, so check with a doctor about health concerns.') + '</main>' + nav('forecast');
  }

  // ---------- Profile ----------
  function renderProfile() {
    var m = me(), cycleAcct = m.type === 'cycle', p = m.profile, h = '';
    h += '<div style="display:flex;align-items:center;gap:14px;padding:0 4px"><div class="avatar" aria-hidden="true">' + esc(initials(m.name)) + '</div><div style="display:flex;flex-direction:column;gap:4px;min-width:0"><h1 style="font-size:24px;font-weight:700;color:var(--plum)">' + esc(m.name) + '</h1><span class="tag tag-sand" style="align-self:flex-start">' + (cycleAcct ? 'Tracking my cycle' : 'Supporting someone') + '</span></div></div>';
    var owners = approvedOwners(m.id);
    if (owners.length && (owners.length > 1 || cycleAcct)) {
      var opts = (cycleAcct ? [m.id] : []).concat(owners), cur = subject();
      h += '<section class="card"><h2>Whose cycle are you viewing?</h2><p class="small muted">This changes Today, Calendar and Forecast.</p><div class="chips">' + opts.map(function (id) { return chip(cur && cur.id === id, 'viewAs', 'data-id="' + id + '"', id === m.id ? 'Me' : esc(db.accounts[id].name)); }).join('') + '</div></section>';
    }
    if (cycleAcct) {
      var ans = [['Average cycle', p.unsure ? 'Unpredictable or not sure' : p.cycleLen + ' days'], ['Period length', p.periodUnsure || !p.periodLen ? 'Unpredictable or not sure' : p.periodLen + ' days'], ['Last period started', p.lastPeriod ? fmt(p.lastPeriod, true) : 'Not set'], ['Age', p.age || 'Not answered'], ['Usual flow', p.flow || 'Not answered'], ['Usual pain', p.pain || 'Not answered'], ['Common symptoms', (p.symptoms || []).join(', ') || 'None'], ['Birth control', p.bc || 'Not answered'], ['Life stage', p.pregnancy || 'Not answered'], ['Medications', (p.meds || []).join(', ') || 'None'], ['Diagnoses', (p.diagnoses || []).join(', ') || 'None'], ['Why tracking', (p.why || []).concat(p.whyOther ? [p.whyOther] : []).join(', ') || 'Not answered'], ['Calendar', p.cal ? 'Connected (demo)' : 'Not connected']];
      h += '<section class="card card-tight"><div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px"><h2>Your answers</h2><button class="btn btn-outline btn-sm" data-act="editAnswers">' + svg(I.pencil, 15, '#A44849', 2) + 'Edit</button></div>' +
        ans.map(function (r) { return '<div class="row"><div class="row-text"><span class="row-label">' + r[0] + '</span><span class="row-value">' + esc(r[1]) + '</span></div></div>'; }).join('') + '</section>';
      var mine = linksAsOwner(m.id);
      h += '<section class="card"><h2>Close relationships</h2><p class="small muted">People you approve see your estimated calendar, forecast and tips on how to help, organized around how they know you. They never see your check-ins, habits or calendar events.</p>' +
        '<details class="how"' + (mine.length ? '' : ' open') + '><summary>How to invite someone</summary>' + stepList(INVITE_STEPS) + '</details>' +
        (m.inviteCode ? '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span class="code" aria-label="Invite code ' + m.inviteCode.split('').join(' ') + '">' + m.inviteCode + '</span><button class="btn btn-outline btn-sm" data-act="copyCode">' + (ui.copied ? 'Copied' : 'Copy') + '</button><button class="btn-text" style="font-size:14px" data-act="newCode">New code</button></div><p class="small muted">Share this code. You\'ll still approve each person who uses it.</p>' : '<button class="btn btn-primary btn-sm" style="align-self:flex-start" data-act="newCode">Create an invite code</button>') +
        mine.map(function (l) { var s = db.accounts[l.supporter], rel = relOf(l); return '<div class="person"><span class="person-name"><b>' + esc(s.name) + '</b><span class="small muted">' + esc(rel || 'Close relationship') + ' · ' + (l.status === 'pending' ? 'Waiting for your approval' : 'Connected') + '</span><span class="small muted">Sees: ' + esc(focusForOwner(rel)) + '</span></span>' + (l.status === 'pending' ? '<button class="btn btn-primary btn-sm" data-act="linkApprove" data-id="' + l.supporter + '">Approve</button><button class="btn btn-ghost btn-sm" data-act="linkDecline" data-id="' + l.supporter + '">Decline</button>' : '<button class="btn btn-ghost btn-sm" data-act="linkRemove" data-id="' + l.supporter + '">Remove</button>') + '</div>'; }).join('') + '</section>';
    }
    var sup = linksAsSupporter(m.id), settled = sup.filter(function (l) { return l.status === 'approved' && l.seen !== false; }), open = openRequests(m.id);
    h += '<section class="card"><h2>People you support</h2>' + open.map(reqTracker).join('') +
      (settled.length ? settled.map(function (l) { var o = db.accounts[l.owner], rel = relOf(l); return '<div class="person"><span class="person-name"><b>' + esc(o.name) + '</b><span class="small muted">You\'re their ' + esc((rel || 'close relationship').toLowerCase()) + ' · connected</span><span class="small muted">You see: ' + esc(viewFor(rel).focus) + '</span></span><button class="btn btn-outline btn-sm" data-act="reqView" data-id="' + l.owner + '">View</button><button class="btn btn-ghost btn-sm" data-act="linkLeave" data-id="' + l.owner + '">Leave</button></div>'; }).join('')
        : open.length ? '' : '<p class="small muted">' + (cycleAcct ? 'You can also support friends or family who track their cycle.' : 'You\'re not connected to anyone yet.') + '</p>') +
      '<p class="q" style="font-size:15px;margin-top:6px">Connect with someone new</p>' +
      '<details class="how"' + (sup.length ? '' : ' open') + '><summary>How connecting works</summary>' + stepList(CONNECT_STEPS) + '</details>' +
      '<p class="small" style="font-weight:700">1. How do you know them?</p><div class="chips">' + REL_OPTS.map(function (o) { return chip(ui.connRel === o, 'connRel', dv(o), esc(o)); }).join('') + '</div>' +
      (ui.connRel ? '<p class="small muted">As their ' + esc(ui.connRel === 'Other' ? 'close relationship' : ui.connRel.toLowerCase()) + ', you\'ll see ' + esc(viewFor(ui.connRel).focus) + '.</p>' : '') +
      '<label class="small" style="font-weight:700" for="pf-code">2. Enter their invite code</label><form class="addrow" data-form="code"><input id="pf-code" class="field" type="text" placeholder="e.g. K7M2QP" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.1em" aria-describedby="pf-match"><button class="btn btn-primary btn-sm" type="submit" style="border-radius:12px;min-height:44px">Send request</button></form><p class="small" id="pf-match" aria-live="polite"></p>' + (ui.err ? '<p class="err" role="alert">' + esc(ui.err) + '</p>' : '') + '</section>';
    h += note('In this prototype, your data stays in this browser and is never sold. This app does not replace a doctor, so always check with one about your health.', I.lock);
    h += '<button class="btn btn-outline" data-act="askSignOut">Sign out</button><button class="btn-text" style="align-self:center;color:var(--muted);font-size:13px" data-act="askReset">For testers: delete all demo accounts</button>';
    return '<main class="screen" data-scroll="profile">' + h + '</main>' + nav('profile');
  }
  function makeCode() { var ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < 6; i++) s += ch[Math.floor(Math.random() * ch.length)]; return s; }

  // ---------- Dialogs ----------
  function renderDialog() {
    var d = ui.dialog, title = d === 'signout' ? 'Sign out?' : 'Delete all demo accounts?';
    var text = d === 'signout' ? 'Your data stays saved in this browser. You can sign back in from the start screen.' : 'This deletes every account, check-in and connection saved in this browser. Use it between test sessions.';
    return '<div class="overlay center"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title"><h2 id="dlg-title" style="font-size:20px;font-weight:700;color:var(--plum)">' + title + '</h2><p class="sub">' + text + '</p><div style="display:flex;gap:10px;padding-top:6px"><button class="btn btn-ghost" style="flex:1" data-act="dlgCancel" id="dlg-cancel">Cancel</button><button class="btn btn-primary" style="flex:1" data-act="dlgOk">' + (d === 'signout' ? 'Sign out' : 'Delete all') + '</button></div></div></div>';
  }

  // ---------- Render ----------
  function route() { var parts = (location.hash || '#/today').replace(/^#\/?/, '').split('/'); return { page: ['today', 'calendar', 'library', 'forecast', 'profile'].indexOf(parts[0]) > -1 ? parts[0] : 'today', a: parts[1], b: parts[2] }; }
  var app = document.getElementById('app'), lastKey = '';
  function focusId(id) { var e = document.getElementById(id); if (e) e.focus(); }
  function render() {
    anchorCache = {};
    var r = route(), html, m = me();
    var key = (m ? m.id : '') + location.hash + (ui.cal && ui.cal.topic) + (ui.ob ? 'ob' : '') + (ui.day || '');
    var scrolls = {};
    Array.prototype.forEach.call(app.querySelectorAll('[data-scroll]'), function (el) { scrolls[el.getAttribute('data-scroll')] = el.scrollTop; });
    if (ui.ob) html = renderOnboarding();
    else if (!m) html = renderWelcome();
    else if (r.page === 'calendar') html = renderCalendar();
    else if (r.page === 'library') html = renderLibrary(r.a, r.b);
    else if (r.page === 'forecast') html = renderForecast();
    else if (r.page === 'profile') html = renderProfile();
    else html = renderToday();
    if (m && ui.sheet) html += ui.sheet.kind === 'checkin' ? renderCheckin() : ui.sheet.kind === 'habits' ? renderHabits() : renderCelebrate();
    if (ui.dialog) html += renderDialog();
    if (ui.toast) html += '<div class="toast" role="status">' + esc(ui.toast) + '</div>';
    app.innerHTML = html;
    if (key === lastKey) Array.prototype.forEach.call(app.querySelectorAll('[data-scroll]'), function (el) { var k = el.getAttribute('data-scroll'); if (scrolls[k] != null) el.scrollTop = scrolls[k]; });
    lastKey = key;
    var titles = { today: 'Today', calendar: 'Calendar', library: 'Library', forecast: 'Forecast', profile: 'Profile' };
    document.title = (m ? titles[r.page] : 'Welcome') + ' · Menstrual Manager';
  }

  // ---------- Actions ----------
  function closeSheet() { ui.sheet = null; render(); }
  var A = {
    obStart: function () { obStart(false); render(); },
    editAnswers: function () { obStart(true); render(); },
    obCancel: function () { ui.ob = null; render(); },
    obRole: function (el) { ui.ob.role = el.getAttribute('data-v'); ui.ob.err = ''; render(); },
    obPick: function (el) { var k = el.getAttribute('data-k'), v = el.getAttribute('data-v'); ui.ob.a[k] = ui.ob.a[k] === v ? null : v; render(); },
    obToggle: function (el) { var k = el.getAttribute('data-k'), v = el.getAttribute('data-v'), l = ui.ob.a[k], i = l.indexOf(v); if (i > -1) l.splice(i, 1); else l.push(v); render(); },
    obRemove: function (el) { ui.ob.a[el.getAttribute('data-k')].splice(+el.getAttribute('data-i'), 1); render(); },
    obAdd: function (el) { var k = el.getAttribute('data-k'), inp = document.getElementById('add-' + k), v = inp ? inp.value.trim() : ''; if (!v) return; addItems(k, v); render(); focusId('add-' + k); },
    obBack: function () { ui.ob.step--; ui.ob.err = ''; render(); },
    obNext: function () {
      // Keep anything typed in a fill-in box even if Add wasn't tapped.
      Array.prototype.forEach.call(app.querySelectorAll('input[data-enter="obAdd"]'), function (inp) { if (inp.value.trim()) addItems(inp.getAttribute('data-k'), inp.value); });
      var st = obSteps()[ui.ob.step], e = obValidate(st); ui.ob.err = e; if (e) return render(); if (ui.ob.step === obSteps().length - 1) return obFinish(); ui.ob.step++; render(); var b = app.querySelector('.sheet-body'); if (b) b.scrollTop = 0; },
    pickAcct: function (el) { ui.auth = 'signin'; ui.signinId = el.getAttribute('data-id'); ui.err = ''; render(); focusId('si-pw'); },
    authHome: function () { ui.auth = 'home'; ui.err = ''; render(); },
    dayPrev: function () { var n = diff(ui.day || today(), today()); if (n > -7) { ui.day = add(ui.day || today(), -1); render(); } },
    dayNext: function () { var n = diff(ui.day || today(), today()); if (n < 7) { ui.day = add(ui.day || today(), 1); render(); } },
    gToggle: function (el) { var k = el.getAttribute('data-k'); ui.gOpen[k] = !ui.gOpen[k]; render(); },
    dayToday: function () { ui.day = null; render(); },
    openCheckin: function (el) { openCheckin(el.getAttribute('data-day')); },
    ciPeriod: function (el) { var v = el.getAttribute('data-v'); ui.sheet.period = v; if (v !== 'Yes') ui.sheet.flow = null; ui.sheet.err = ''; render(); },
    ciFlow: function (el) { var v = el.getAttribute('data-v'); ui.sheet.flow = ui.sheet.flow === v ? null : v; render(); },
    aiChip: function (el) { var v = el.getAttribute('data-v'), r = ui.sheet.removed, i = r.indexOf(v); if (i > -1) r.splice(i, 1); else r.push(v); render(); },
    ciUsual: function (el) { var v = el.getAttribute('data-v'), l = ui.sheet.picked, i = l.indexOf(v); if (i > -1) l.splice(i, 1); else l.push(v); render(); },
    ciSave: saveCheckin,
    sheetClose: closeSheet,
    sheetBackdrop: function (el, e) { if (e.target === el) closeSheet(); },
    celDone: function () { ui.sheet = null; render(); },
    celHabits: function () { openHabits(add(today(), -1)); },
    openHabits: function (el) { openHabits(el.getAttribute('data-day')); },
    foodChip: function (el) { var v = el.getAttribute('data-v'), r = ui.sheet.fremoved, i = r.indexOf(v); if (i > -1) r.splice(i, 1); else { r.push(v); if (ui.sheet.fedit === v) ui.sheet.fedit = null; } render(); },
    foodEdit: function (el) { var v = el.getAttribute('data-v'); ui.sheet.fedit = ui.sheet.fedit === v ? null : v; render(); },
    foodCat: function (el) {
      var v = el.getAttribute('data-v'), g = el.getAttribute('data-c'), sh = ui.sheet;
      var item = readFoodItems(sh.food, foodOverrides()).filter(function (x) { return x.name === v; })[0];
      var cats = item ? item.cats.slice() : [], i = cats.indexOf(g);
      if (i > -1) cats.splice(i, 1); else cats.push(g);
      cats.sort(function (a, b) { return FOOD_GROUPS.indexOf(a) - FOOD_GROUPS.indexOf(b); });
      sh.fcats[v.toLowerCase()] = cats; render();
    },
    foodReset: function (el) { ui.sheet.fcats[el.getAttribute('data-v').toLowerCase()] = null; render(); },
    hbMed: function (el) { var v = el.getAttribute('data-v'), sh = ui.sheet, i = sh.meds.indexOf(v); if (i > -1) sh.meds.splice(i, 1); else if (v === 'None') { sh.meds = ['None']; sh.otherOn = false; sh.medOther = ''; } else { sh.meds = sh.meds.filter(function (x) { return x !== 'None'; }); sh.meds.push(v); } render(); },
    hbOther: function () { var sh = ui.sheet; sh.otherOn = !sh.otherOn; if (sh.otherOn) sh.meds = sh.meds.filter(function (x) { return x !== 'None'; }); else sh.medOther = ''; render(); if (sh.otherOn) focusId('hb-other'); },
    hbEx: function (el) { var v = el.getAttribute('data-v'); ui.sheet.ex = ui.sheet.ex === v ? null : v; render(); },
    hbType: function (el) { var v = el.getAttribute('data-v'), l = ui.sheet.types, i = l.indexOf(v); if (i > -1) l.splice(i, 1); else l.push(v); render(); },
    hbSave: function () {
      var sh = ui.sheet, a = me(), sl = String(sh.sleep).trim(), em = String(sh.exMin).trim();
      if (sl !== '' && !(+sl >= 0 && +sl <= 24)) { sh.err = 'Enter hours of sleep between 0 and 24.'; return render(); }
      if (sh.ex === 'Yes' && em !== '' && !(+em >= 0 && +em <= 1440)) { sh.err = 'Enter exercise minutes between 0 and 1440.'; return render(); }
      a.foodCats = a.foodCats || {};
      Object.keys(sh.fcats).forEach(function (k) { if (sh.fcats[k] === null) delete a.foodCats[k]; else a.foodCats[k] = sh.fcats[k]; });
      var items = readFoodItems(sh.food, a.foodCats).filter(function (x) { return sh.fremoved.indexOf(x.name) < 0; });
      a.habits[sh.day] = { food: sh.food.trim(), items: items, foods: catsOf(items), fremoved: sh.fremoved.slice(), meds: sh.meds.slice(), medOther: sh.otherOn ? sh.medOther.trim() : '', sleep: sl === '' ? null : +sl, ex: sh.ex, exHrs: sh.ex === 'Yes' && em !== '' ? +em / 60 : 0, types: sh.ex === 'Yes' ? sh.types.slice() : [] };
      save(); ui.sheet = null; toast('Daily habits saved');
    },
    calSel: function (el) { ui.cal.sel = el.getAttribute('data-day'); render(); },
    calPrev: function () { var c = ui.cal; c.m--; if (c.m < 0) { c.m = 11; c.y--; } render(); },
    calNext: function () { var c = ui.cal; c.m++; if (c.m > 11) { c.m = 0; c.y++; } render(); },
    calToday: function () { ui.cal = null; render(); },
    topic: function (el) { if (!ui.cal) ui.cal = { y: parse(today()).getFullYear(), m: parse(today()).getMonth(), sel: today() }; ui.cal.topic = el.getAttribute('data-topic'); render(); var m = app.querySelector('main'); if (m) m.scrollTop = 0; },
    topicClose: function () { ui.cal.topic = null; render(); },
    reminder: function () { var s = me(); s.reminders[ui.cal.sel] = !s.reminders[ui.cal.sel]; save(); render(); },
    fcToggle: function (el) { var i = +el.getAttribute('data-i'); ui.fcOpen = ui.fcOpen === i ? -1 : i; render(); },
    viewAs: function (el) { switchView(el.getAttribute('data-id')); },
    cycleView: function () { var opts = viewOptions(), s = subject(); if (opts.length < 2) return; switchView(opts[(opts.indexOf(s ? s.id : '') + 1) % opts.length]); },
    reqView: function (el) { var id = el.getAttribute('data-id'), l = linkBetween(id, me().id); if (l) l.seen = true; switchView(id); location.hash = '#/today'; },
    reqAck: function (el) { var l = linkBetween(el.getAttribute('data-id'), me().id); if (l) l.seen = true; save(); render(); },
    libBack: function () { var f = ui.libFrom; if (!f) return; ui.libFrom = null; ui.restoreTopic = f.topic || null; location.hash = f.hash; },
    connRel: function (el) { var v = el.getAttribute('data-v'); ui.connRel = ui.connRel === v ? null : v; ui.err = ''; render(); },
    newCode: function () { me().inviteCode = makeCode(); ui.copied = false; save(); render(); },
    copyCode: function () { var c = me().inviteCode; try { navigator.clipboard.writeText(c).then(function () { ui.copied = true; render(); }, function () { toast('Copy not allowed here. The code is ' + c); }); } catch (e) { toast('The code is ' + c); } },
    linkApprove: function (el) { var id = el.getAttribute('data-id'); setLink(me().id, id, 'approved'); toast('Connected. ' + firstName(db.accounts[id]) + ' will be told you approved.'); },
    linkDecline: function (el) { var id = el.getAttribute('data-id'); setLink(me().id, id, 'declined'); toast('Declined. ' + firstName(db.accounts[id]) + ' will be told.'); },
    linkRemove: function (el) { dropLink(me().id, el.getAttribute('data-id')); toast('Removed'); },
    linkLeave: function (el) { dropLink(el.getAttribute('data-id'), me().id); toast('Disconnected'); },
    askSignOut: function () { ui.dialog = 'signout'; render(); focusId('dlg-cancel'); },
    askReset: function () { ui.dialog = 'reset'; render(); focusId('dlg-cancel'); },
    dlgCancel: function () { ui.dialog = null; render(); },
    dlgOk: function () {
      if (ui.dialog === 'reset') db = blank(); else db.session = null;
      save(); resetView(); ui.toast = ''; ui.auth = 'home'; ui.err = ''; location.hash = '#/today'; render();
    }
  };
  function setLink(owner, sup, status) { db.links.forEach(function (l) { if (l.owner === owner && l.supporter === sup) { l.status = status; delete l.viewed; l.seen = false; l.answered = today(); } }); save(); }
  function switchView(id) { var m = me(); m.viewing = id; save(); ui.day = null; ui.cal = null; render(); toast('Now viewing ' + (id === m.id ? 'your cycle' : firstName(db.accounts[id]) + '\'s cycle')); }
  function dropLink(owner, sup) { db.links = db.links.filter(function (l) { return !(l.owner === owner && l.supporter === sup); }); save(); }

  // Remember where a "Learn more" style link into the Library came from, so the Library can offer a way back.
  app.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#/library"]');
    if (!a || a.closest('.nav')) return;
    var r = route();
    if (r.page === 'library') return;
    var topic = r.page === 'calendar' && ui.cal && ui.cal.topic;
    var names = { today: 'Today', calendar: 'Calendar', forecast: 'Forecast', profile: 'Profile' };
    ui.libFrom = { hash: location.hash || '#/today', label: topic && TOPICS[topic] ? TOPICS[topic].title : names[r.page] || 'previous page', topic: topic || null };
  }, true);
  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || !app.contains(el) || el.disabled) return;
    var fn = A[el.getAttribute('data-act')];
    if (fn) { if (el.tagName === 'BUTTON') e.preventDefault(); fn(el, e); }
  });
  app.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.getAttribute('data-form');
    if (f === 'signin') {
      var a = db.accounts[ui.signinId], pw = document.getElementById('si-pw').value;
      if (a && a.pw === pw) { db.session = a.id; ui.auth = 'home'; ui.err = ''; resetView(); save(); location.hash = '#/today'; render(); }
      else { ui.err = 'That password doesn\'t match. Try again.'; render(); focusId('si-pw'); }
    } else if (f === 'code') {
      var v = document.getElementById('pf-code').value.trim().toUpperCase();
      if (!ui.connRel) { ui.err = 'First choose how you know this person (step 1).'; return render(); }
      if (!v) { ui.err = 'Enter their invite code (step 2).'; return render(); }
      ui.err = requestLink(me().id, v, ui.connRel);
      if (!ui.err) { ui.connRel = null; render(); toast('Request sent. Its status is shown above.'); } else render();
    } else if (f === 'ob') A.obNext();
  });
  app.addEventListener('input', function (e) {
    var t = e.target, b = t.getAttribute('data-bind'), k = t.getAttribute('data-input'), rg = t.getAttribute('data-range');
    if (b && ui.ob) ui.ob.a[b] = t.value;
    if (b === 'code') { var cm = document.getElementById('code-match'); if (cm) cm.innerHTML = codeMatch(t.value); }
    if (t.id === 'pf-code') { var pm = document.getElementById('pf-match'); if (pm) pm.innerHTML = codeMatch(t.value); }
    if (k === 'ciText' && ui.sheet) { ui.sheet.text = t.value; var box = document.getElementById('ai-box'); if (box) box.innerHTML = aiBox(); }
    if (k === 'hbFood' && ui.sheet) { ui.sheet.food = t.value; var fb = document.getElementById('food-box'); if (fb) fb.innerHTML = foodBox(); }
    if (k === 'hbOtherText' && ui.sheet) ui.sheet.medOther = t.value;
    if (k === 'hbSleep' && ui.sheet) { ui.sheet.sleep = t.value; ui.sheet.err = ''; }
    if (k === 'hbExMin' && ui.sheet) { ui.sheet.exMin = t.value; ui.sheet.err = ''; }
    if (rg && ui.sheet) { ui.sheet[rg] = +t.value; var out = document.getElementById(t.id + '-val'); if (out) out.textContent = hrs(t.value); }
  });
  app.addEventListener('change', function (e) {
    var c = e.target.getAttribute('data-check');
    if (c && ui.ob) { ui.ob.a[c] = e.target.checked; if (c === 'unsure' && e.target.checked) ui.ob.a.cycleLen = ''; if (c === 'periodUnsure' && e.target.checked) ui.ob.a.periodLen = ''; render(); }
  });
  app.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var a = e.target.getAttribute && e.target.getAttribute('data-enter');
    if (a && A[a]) { e.preventDefault(); A[a](e.target, e); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (ui.dialog) { ui.dialog = null; render(); } else if (ui.sheet) closeSheet();
  });
  window.addEventListener('hashchange', function () {
    var pg = route().page;
    if (pg !== 'calendar' && ui.cal) ui.cal.topic = null;
    if (pg !== 'library') ui.libFrom = null;
    if (pg === 'calendar' && ui.restoreTopic && ui.cal) ui.cal.topic = ui.restoreTopic;
    ui.restoreTopic = null;
    ui.err = ''; ui.copied = false; render();
    var m = app.querySelector('main'); if (m) m.scrollTop = 0;
  });
  var lastDay = today();
  setInterval(function () { if (today() !== lastDay) { lastDay = today(); render(); } }, 60000);
  render();
})();
