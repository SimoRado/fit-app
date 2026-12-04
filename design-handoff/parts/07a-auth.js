/* ==========================================================================
   7a. SCREEN RENDERING - Authentication, eligibility gates, onboarding
   Routes: /welcome /sign-in /sign-up /verify-email /forgot-password
           /reset-password /oauth-callback /age-hold /legal-agreements /onboarding
   No real authentication exists: every button below is a local simulation.
   ========================================================================== */
const SCREENS = {};
const A = {}; // action handlers, see 09-handlers.js for the dispatcher
const LANGS = [['en', 'EN', 'English'], ['fr', 'FR', 'Français'], ['ar', 'AR', 'العربية']];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PW_RULES = [['8 or more characters', v => v.length >= 8], ['One uppercase letter', v => /[A-Z]/.test(v)], ['One special character', v => /[!"#$%&'()*+,\-./:;<=>?@[\]^_`{|}~]/.test(v)]];
const googleLogo = `<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

/* ---- shared auth chrome [AuthPage] ---- */
function langChip() { const code = (LANGS.find(l => l[0] === S.lang) || LANGS[0])[1]; return `<button class="langchip press" ${attr('openSheet', 'language')} aria-label="${esc(T('Select language'))}"><span>${code}</span>${ic('chevron-down', 14, 'var(--muted)')}</button>`; }
function authPage(o) {
  const arcs = `<svg style="position:absolute;top:calc(-60px + var(--sat));inset-inline-end:-70px;pointer-events:none" width="220" height="220" viewBox="0 0 220 220"><rect x="20" y="20" width="260" height="260" rx="64" fill="none" stroke="var(--lime)" stroke-opacity="${S.mode === 'light' ? 0.45 : 0.5}" stroke-width="26"/><rect x="58" y="58" width="190" height="190" rx="44" fill="none" stroke="var(--blue)" stroke-opacity="${S.mode === 'light' ? 0.45 : 0.55}" stroke-width="22"/></svg>`;
  const head = `${arcs}<div class="authhead">${o.onBack ? `<button class="cbtn press" ${attr(o.onBack)} aria-label="${esc(T('Back'))}">${chev('back', 18)}</button>` : ''}<span class="logo30">${cubyMark(30, true, 'brand')}</span><span class="f1 fd" style="font-size:16px;letter-spacing:-0.2px">Cubyfit</span>${o.headerRight || ''}</div><h1 class="authtitle">${esc(T(o.title)).replace(/\n/g, '<br>')}<b>.</b></h1><p class="text14" style="max-width:300px;margin:0">${esc(T(o.detail))}</p>`;
  return page({ header: head, body: `<div class="col gap12" style="margin-top:12px">${o.body}</div>${o.footer ? `<div style="margin-top:auto;padding-top:12px">${o.footer}</div>` : ''}`, cls: 'authpage' });
}
const authField = (label, path, o = {}) => {
  const val = getPath(S, path) ?? '', showPw = o.secure && S.ui.pwView;
  return `<div class="field"><span class="label">${esc(T(label))}</span><div class="pwrap"><input class="in ${o.err ? 'err' : ''}" data-bind="${path}" value="${esc(val)}" type="${o.secure && !showPw ? 'password' : o.email ? 'email' : 'text'}" ${o.code ? 'inputmode="numeric"' : ''} autocomplete="off" autocapitalize="none" spellcheck="false" placeholder=""/>${o.secure ? `<button class="vw" ${attr('pwToggle')} aria-label="${esc(T(showPw ? 'Hide password' : 'View password'))}">${esc(T(showPw ? 'Hide' : 'View'))}</button>` : ''}</div></div>`;
};
const authError = m => (m ? `<div class="alert-text" role="alert">${esc(T(m))}</div>` : '');
const authLink = (title, path) => `<button class="link" ${attr('go', path)}>${esc(T(title))}</button>`;
const pwReqs = pw => `<div class="col" style="gap:3px">${PW_RULES.map(([l, t]) => { const met = t(pw || ''); return `<span style="font-size:12px;color:${pw && met ? 'var(--accent)' : 'var(--muted)'}">${pw ? (met ? '✓ ' : '○ ') : '• '}${esc(T(l))}</span>`; }).join('')}</div>`;
const legalText = (cls, name) => `${esc(T('I agree to the'))} <u class="legal-link" ${attr('legalDoc', 'terms')}>${esc(T('Terms of Use'))}</u> ${esc(T('and acknowledge the'))} <u class="legal-link" ${attr('legalDoc', 'privacy')}>${esc(T('Privacy Policy'))}</u>.`;
const signupLegal = (on, act) => `<div class="row gap12" style="min-height:44px;cursor:pointer" ${attr(act)}><span class="check ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}">${on ? ic('checkmark', 16, 'var(--candy-ink)') : ''}</span><span class="f1" style="font-size:12px;line-height:18px;color:var(--muted);font-weight:500">${legalText()}</span></div>`;
const legalChoice = (on, act) => `<div class="col gap10"><div class="row gap12" style="align-items:flex-start;min-height:52px;padding:4px 0;cursor:pointer" ${attr(act)}><span class="check lg ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" style="margin-top:1px">${on ? ic('checkmark', 18, 'var(--accent-text)') : ''}</span><span class="f1" style="font-size:14px;line-height:20px;font-weight:500">${esc(T('I have read and agree to the'))} <u class="legal-link" style="color:var(--accent)" ${attr('legalDoc', 'terms')}>${esc(T('Terms of Use'))}</u> ${esc(T('and acknowledge the'))} <u class="legal-link" style="color:var(--accent)" ${attr('legalDoc', 'privacy')}>${esc(T('Privacy Policy'))}</u>.</span></div><span class="t12 muted">${esc(T('Advertising choices are separate and can be changed where available.'))}</span></div>`;

/* ---- /welcome ---- */
SCREENS.welcome = { auth: true, render() {
  const st = uiState('welcome', { mode: 'signup', legal: false, notice: '', busy: '' });
  const mode = st.mode;
  const socialBtn = (p) => `<button class="socialbtn ${p} press" ${attr('social', p)} ${st.busy ? 'disabled' : ''}>${p === 'google' ? googleLogo : ic('logo-apple', 21, '#fff')}<span>${esc(st.busy === p ? T('Connecting…') : T(p === 'google' ? 'Continue with Google' : 'Continue with Apple'))}</span></button>`;
  const body = `${seg(['signup', 'login'], mode, 'welcomeMode', { labels: { signup: 'Sign up', login: 'Log in' }, cls: 'auth' })}<div class="center t13 muted" style="font-size:13.5px">${esc(T(mode === 'login' ? 'Welcome back. Log in the way you signed up.' : 'Create your free account in about a minute.'))}</div>${socialBtn('google')}${socialBtn('apple')}<div class="ordiv"><i></i><span>OR</span><i></i></div><button class="emailbtn press" ${attr('welcomeEmail')}>${ic('mail-outline', 19, 'var(--candy-ink)')}<span>${esc(T(mode === 'login' ? 'Log in with email' : 'Sign up with email'))}</span></button>${st.notice ? authError(st.notice) : ''}${S.dev.authError ? authError('Social sign-in is not configured in this build. Please use email sign-in.') : ''}`;
  const footer = `<div class="col gap6">${signupLegal(st.legal, 'welcomeLegal')}<span style="font-size:11.5px" class="muted">${esc(T('Cubyfit is for adults aged 18 and older.'))}</span></div>`;
  return authPage({ title: 'Grow a little,\nevery day', detail: 'Habits, training and progress that adapt to your goals.', headerRight: langChip(), body, footer });
} };
A.welcomeMode = (el, v) => { uiState('welcome').mode = v; rerender(); };
A.welcomeLegal = () => { const s = uiState('welcome'); s.legal = !s.legal; s.notice = ''; rerender(); };
A.welcomeEmail = () => { const s = uiState('welcome'); if (s.mode === 'signup' && !s.legal && !softGate('welcomeEmail')) { s.notice = 'Agree to the Terms of Use before creating an account.'; return rerender(); } s.notice = ''; go(s.mode === 'login' ? '/sign-in' : '/sign-up'); };
A.social = (el, provider) => {
  const s = uiState('welcome');
  if (!s.legal && !softGate('social')) { s.notice = 'Agree to the Terms of Use before continuing.'; return rerender(); }
  if (S.dev.authError && !softGate('socialErr')) { s.notice = ''; return rerender(); }
  s.notice = ''; s.busy = provider; rerender();
  setTimeout(() => { s.busy = ''; completeAuth(); }, S.anim ? 750 : 50);
};
/* "Soft" validation: the first attempt shows the real error text, a second attempt lets the designer through. */
const softCount = {};
function softGate(key) { softCount[key] = (softCount[key] || 0) + 1; if (softCount[key] >= 2) { softCount[key] = 0; return true; } return false; }
function completeAuth() { S.auth.in = true; save(); toast(S.userKind === 'new' ? 'Signed in (simulated) - starting onboarding' : 'Signed in (simulated)'); go(S.data.profile ? '/home' : '/onboarding', { replace: true }); }

/* ---- /sign-in ---- */
SCREENS['sign-in'] = { auth: true, render() {
  const st = uiState('signin', { email: '', password: '', code: '', needsCode: false, error: '', busy: false });
  const body = st.needsCode ? `<div class="field"><span class="label">${esc(T('Email code'))}</span><input class="in" data-bind="ui.signin.code" value="${esc(st.code)}" inputmode="numeric" autocomplete="off"/></div>${authError(st.error)}${btn('Verify and sign in', 'signinVerify')}${btn('Resend code', 'signinResend', { kind: 'ghost' })}`
    : `${authField('Email', 'ui.signin.email', { email: true })}${authField('Password', 'ui.signin.password', { secure: true })}${authError(st.error || (S.dev.authError ? 'That password is incorrect. Try again.' : ''))}${btn(st.busy ? 'Signing in…' : 'Sign in', 'signinSubmit', { disabled: st.busy })}${authLink('Forgot password?', '/forgot-password')}${authLink("Don't have an account? Sign up", '/sign-up')}`;
  return authPage({ onBack: st.needsCode ? null : 'authBack', title: st.needsCode ? 'Confirm sign in' : 'Welcome back', detail: st.needsCode ? 'Enter the email code for this device.' : 'Sign in to your account. Local workout data stays on this phone.', body });
} };
A.authBack = () => go('/welcome', { replace: true });
A.pwToggle = () => { S.ui.pwView = !S.ui.pwView; rerender(); };
A.signinSubmit = () => {
  const st = uiState('signin');
  if ((!EMAIL_RE.test(st.email.trim()) || !st.password) && !softGate('signin')) { st.error = 'Enter a valid email address and password.'; return rerender(); }
  if (S.dev.authError && !softGate('signinErr')) { st.error = 'That password is incorrect. Try again.'; return rerender(); }
  st.error = ''; st.busy = true; rerender();
  setTimeout(() => { st.busy = false; completeAuth(); }, S.anim ? 650 : 50);
};
A.signinVerify = () => { const st = uiState('signin'); if (!st.code.trim() && !softGate('signinCode')) { st.error = 'Enter the verification code.'; return rerender(); } st.needsCode = false; completeAuth(); };
A.signinResend = () => { toast('A new code was sent (simulated).'); };

/* ---- /sign-up ---- */
SCREENS['sign-up'] = { auth: true, render() {
  const st = uiState('signup', { email: '', password: '', error: '', busy: false });
  const w = uiState('welcome', { mode: 'signup', legal: false }), fromWelcome = w.legal;
  const body = `${authField('Email address', 'ui.signup.email', { email: true })}${authField('Password', 'ui.signup.password', { secure: true })}${pwReqs(st.password)}${fromWelcome ? '' : signupLegal(w.legal, 'signupLegal')}${authError(st.error)}${btn(st.busy ? 'Creating…' : 'Continue', 'signupSubmit', { disabled: st.busy || (!w.legal && !S.ui.signupSoft) })}${authLink('Already have an account? Sign in', '/sign-in')}`;
  return authPage({ onBack: 'authBackSignup', title: 'Create your account', detail: 'For adults 18 and older. Your fitness profile comes after email verification.', body });
} };
A.authBackSignup = () => go('/welcome', { replace: true });
A.signupLegal = () => { const w = uiState('welcome'); w.legal = !w.legal; rerender(); };
A.signupSubmit = () => {
  const st = uiState('signup');
  if (!EMAIL_RE.test(st.email.trim()) && !softGate('signup1')) { st.error = 'Enter a valid email address.'; return rerender(); }
  const issue = PW_RULES.filter(r => !r[1](st.password)).map(r => T(r[0]).toLowerCase());
  if (issue.length && !softGate('signup2')) { st.error = `${T('Password needs')} ${issue.join(', ')}.`; return rerender(); }
  st.error = ''; st.busy = true; rerender();
  setTimeout(() => { st.busy = false; uiState('verify', {}).code = ''; go('/verify-email'); }, S.anim ? 600 : 50);
};

/* ---- /verify-email (code step + "Complete your account" step) ---- */
SCREENS['verify-email'] = { auth: true, render() {
  const st = uiState('verify', { code: '', error: '', notice: '', verified: false, first: '', last: '', legal: false });
  const email = uiState('signup', { email: '' }).email || 'alex.morgan@example.com';
  const boxes = Array.from({ length: 6 }, (_, i) => `<div class="otpbox ${i === st.code.length ? 'cur' : ''}">${esc(st.code[i] || '')}</div>`).join('');
  let body, footer;
  if (st.verified) {
    body = `<div class="row gap12 card8" style="padding:12px;border-radius:22px"><span class="avatar40">${esc(email[0].toUpperCase())}</span><div class="f1" style="min-width:0"><div class="ell f7" style="font-size:14px">${esc(email)}</div><div class="row gap4" style="color:var(--ok)">${ic('shield-checkmark-outline', 13)}<span class="f6" style="font-size:12px">${esc(T('Email verified'))}</span></div></div></div><div class="row gap10"><div class="f1">${field('First name', 'ui.verify.first')}</div><div class="f1">${field('Last name', 'ui.verify.last')}</div></div>${signupLegal(st.legal, 'verifyLegal')}${authError(st.error)}`;
    footer = `<div class="col gap4">${btn('Continue', 'verifyDetails')}${authLink('Start registration again', '/sign-up')}</div>`;
  } else {
    body = `<span class="text14" style="margin:0">${esc(email)}</span><div class="col gap10"><span class="muted">${esc(T('Verification code'))}</span><div class="otpwrap"><div class="otprow">${boxes}</div><input class="otpin" data-bind="ui.verify.code" data-otp="1" inputmode="numeric" maxlength="6" autocomplete="one-time-code" aria-label="${esc(T('Enter verification code'))}"/></div></div>${authError(st.error)}${st.notice ? `<span class="text14" style="margin:0">${esc(T(st.notice))}</span>` : ''}${btn('Verify email', 'verifyEmail')}${btn('Resend code', 'verifyResend', { kind: 'ghost' })}${authLink('Start registration again', '/sign-up')}`;
  }
  return authPage({ title: st.verified ? 'Complete your account' : 'Verify your email', detail: st.verified ? 'One more step before your fitness profile.' : "We've sent a verification code to your email address.", headerRight: langChip(), body, footer });
} };
A.verifyEmail = () => { const st = uiState('verify'); if (!/^\d{6}$/.test(st.code) && !softGate('verify')) { st.error = 'Enter all six digits from your email.'; return rerender(); } st.error = ''; st.verified = true; rerender(); };
A.verifyResend = () => { const st = uiState('verify'); st.notice = 'A new code was sent.'; st.error = ''; rerender(); };
A.verifyLegal = () => { const st = uiState('verify'); st.legal = !st.legal; rerender(); };
A.verifyDetails = () => { const st = uiState('verify'); if ((!st.first.trim() || !st.legal) && !softGate('verifyD')) { st.error = !st.first.trim() ? 'Enter your first name.' : 'Accept the required terms to continue.'; return rerender(); } st.verified = false; completeAuth(); };

/* ---- /forgot-password, /reset-password ---- */
SCREENS['forgot-password'] = { auth: true, render() {
  const st = uiState('forgot', { email: '', error: '' });
  return authPage({ title: 'Reset password', detail: 'We’ll email a code to confirm this account belongs to you.', body: `${authField('Email', 'ui.forgot.email', { email: true })}${authError(st.error)}${btn('Send reset code', 'forgotSend')}${authLink('Return to sign in', '/sign-in')}` });
} };
A.forgotSend = () => { const st = uiState('forgot'); if (!st.email.trim() && !softGate('forgot')) { st.error = 'Enter your account email.'; return rerender(); } st.error = ''; uiState('reset', {}).step = 'code'; go('/reset-password'); };
SCREENS['reset-password'] = { auth: true, render() {
  const st = uiState('reset', { step: 'code', code: '', password: '', error: '' }), v = st.step === 'new';
  const body = v ? `${authField('New password', 'ui.reset.password', { secure: true })}${pwReqs(st.password)}${authError(st.error)}${btn('Set new password', 'resetSubmit')}${authLink('Return to sign in', '/sign-in')}` : `${authField('Reset code', 'ui.reset.code', { code: true })}${authError(st.error)}${btn('Verify code', 'resetVerify')}${btn('Resend code', 'signinResend', { kind: 'ghost' })}${authLink('Return to sign in', '/sign-in')}`;
  return authPage({ title: v ? 'New password' : 'Check your email', detail: v ? 'Choose a new password for your account.' : 'Enter the code we sent to your email.', body });
} };
A.resetVerify = () => { const st = uiState('reset'); if (!st.code.trim() && !softGate('reset1')) { st.error = 'Enter the reset code.'; return rerender(); } st.error = ''; st.step = 'new'; rerender(); };
A.resetSubmit = () => { const st = uiState('reset'); if (PW_RULES.some(r => !r[1](st.password)) && !softGate('reset2')) { st.error = 'Password needs 8 or more characters, one uppercase letter, one special character.'; return rerender(); } st.step = 'code'; st.code = ''; st.password = ''; toast('Password updated (simulated)'); go('/sign-in', { replace: true }); };

/* ---- /oauth-callback (transient route) ---- */
SCREENS['oauth-callback'] = { auth: true, render() { return page({ header: '', body: `<div class="col ac jc gap16" style="min-height:70vh"><span class="logo30" style="width:64px;height:64px;border-radius:18px">${cubyMark(64)}</span><span class="spinner"></span><span class="text14">${esc(T('Signing you in…'))}</span><div style="width:100%;max-width:260px">${btn('Continue', 'oauthContinue', { kind: 'ghost' })}</div></div>`, cls: 'authpage' }); } };
A.oauthContinue = () => completeAuth();

/* ---- /age-hold and /legal-agreements (access gates) ---- */
SCREENS['age-hold'] = { render() {
  const body = card(`<div class="col gap12"><div class="fd" style="font-size:23px;line-height:28px">${esc(T('Cubyfit is for adults aged 18 and older.'))}</div><p class="text14" style="margin:0">${esc(T('You’re not eligible to create a Cubyfit account at this time. Your existing account and records, if any, have not been deleted.'))}</p><p class="text14" style="margin:0">${esc(T('If your date of birth is incorrect, contact'))} <u class="acc">privacy@cubyfit.app</u>.</p>${btn('Delete account', 'go', { kind: 'ghost', v: '/delete-account' })}${btn('Return to welcome', 'signOutNow')}</div>`);
  return page({ title: 'Age eligibility', back: false, body });
} };
SCREENS['legal-agreements'] = { render() {
  const st = uiState('legalgate', { on: false });
  return page({ title: 'Review our terms', back: false, body: `<p class="text14" style="margin:0">${esc(T('Your existing fitness records remain on this device. Please review the current terms before continuing.'))}</p>${card(legalChoice(st.on, 'legalGateToggle'))}${btn('Continue', 'legalGateGo', { disabled: !st.on })}` });
} };
A.legalGateToggle = () => { const st = uiState('legalgate'); st.on = !st.on; rerender(); };
A.legalGateGo = () => go('/home', { replace: true });

/* ---- /onboarding: 4 steps (about you, starting point, goals, review) ---- */
const onb = () => uiState('onb', () => ({ step: 0, name: '', d: '', m: '', y: '', sex: null, height: '', weight: '', target: '', experience: 'Beginner', goal: 'Improve general fitness', growth: ['Build discipline'], legal: false }));
const onbBirth = o => (o.y.length === 4 && o.m && o.d ? `${o.y}-${pad2(o.m)}-${pad2(o.d)}` : '');
function onbAge(o) { const b = onbBirth(o); if (!b) return null; const bd = fromDay(b); if (isNaN(bd)) return null; const t = new Date(); let a = t.getFullYear() - bd.getFullYear(); if (t.getMonth() < bd.getMonth() || (t.getMonth() === bd.getMonth() && t.getDate() < bd.getDate())) a--; return a; }
function onbBlocked(o) { if (o.step === 0) { const a = onbAge(o); return !o.name.trim() || a === null || a < 18; } if (o.step === 1) return !o.sex || !+o.height || !+o.weight || !+o.target; if (o.step === 2) return !o.growth.length; return !o.legal; }
const GOALS = [['Lose weight', 'scale-outline', 'A gentle, sustainable deficit'], ['Gain muscle', 'barbell-outline', 'Build strength with a small surplus'], ['Improve general fitness', 'pulse-outline', 'Train regularly, recover well'], ['Maintain current fitness', 'shield-checkmark-outline', 'Stay steady and balanced']];
SCREENS.onboarding = { render() {
  const o = onb(), step = o.step, age = onbAge(o);
  const titles = ["Let's get to know you", 'Your starting point', 'Your goals', 'Review your details'], details = ['Progress over perfection. Become better, one day at a time.', 'Tell us where you are starting from.', 'What would you like to focus on?', 'Check everything looks right, then let’s begin.'];
  const eyebrow = l => `<span class="label" style="margin:0">${esc(T(l))}</span>`;
  const edit = t => `<button class="acc f7" style="font-size:13px" ${attr('onbStep', t)}>${esc(T('Edit'))}</button>`;
  const sum = (l, v) => `<div class="row jb gap12"><span class="muted" style="font-size:14px">${esc(T(l))}</span><span class="f7" style="font-size:14px;text-align:end;flex-shrink:1">${esc(v)}</span></div>`;
  const tile = (v, u, l) => `<div class="f1 col ac jc" style="min-height:66px;border-radius:18px;background:${S.mode === 'light' ? 'var(--soft-1)' : 'var(--card-2)'};padding:8px"><span class="fd" style="font-size:21px">${esc(v)}<span class="muted f7" style="font-size:12px">${u}</span></span><span class="muted" style="font-size:11.5px">${esc(T(l))}</span></div>`;
  let main = '';
  if (step === 0) main = `${fcard(`${field('Full name', 'ui.onb.name')}<div class="field"><span class="label">${esc(T('Date of birth'))}</span><div class="row gap8">${[['d', 'DD', 2, 'Day'], ['m', 'MM', 2, 'Month'], ['y', 'YYYY', 4, 'Year']].map(([k, ph, n, cap]) => `<div class="col gap4" style="flex:${k === 'y' ? 1.6 : 1};min-width:0"><input class="in dpart" data-bind="ui.onb.${k}" data-maxlen="${n}" inputmode="numeric" maxlength="${n}" placeholder="${ph}" value="${esc(o[k])}"/><span class="muted center" style="font-size:11px">${esc(T(cap))}</span></div>`).join('')}</div></div>${age !== null && age < 18 ? `<div class="row gap6 dng" role="alert">${ic('alert-circle', 16)}<span class="f6 f1" style="font-size:13px">${esc(T('You must be at least 18 years old to continue.'))}</span></div>` : `<div class="row gap6 muted">${ic('information-circle-outline', 15)}<span class="f1" style="font-size:12.5px">${esc(T('You must be 18 or older to use Cubyfit.'))}</span></div>`}`)}<button class="link muted" style="font-weight:400;font-size:13px" ${attr('go', '/cloud-sync')}>${esc(T('Used Cubyfit before?'))} <b class="acc">${esc(T('Restore your data'))}</b></button>`;
  if (step === 1) main = fcard(`${choices('Language', LANGS.map(l => [l[0], l[2]]), S.lang, 'setLang')}<div class="col gap8"><span class="label" style="margin:0">${esc(T('Sex'))}</span>${seg(['male', 'female'], o.sex || '', 'onbSex', { labels: { male: 'Male', female: 'Female' }, cls: 'auth' }).replace('class="seg', `class="seg ${o.sex ? '' : 'nosel'}`)}<span class="muted" style="font-size:12px">${esc(T('Used for calorie estimates.'))}</span></div>${field('Height (cm)', 'ui.onb.height', { mode: 'decimal' })}${field('Current weight (kg)', 'ui.onb.weight', { mode: 'decimal' })}${field('Target weight (kg)', 'ui.onb.target', { mode: 'decimal' })}`);
  if (step === 2) main = fcard(`${choices('Experience', ['Beginner', 'Intermediate', 'Advanced'], o.experience, 'onbExp', { eq: true })}<span class="label" style="margin:0">${esc(T('Fitness goal'))}</span><div class="col gap8">${GOALS.map(([g, i, d]) => `<button class="goalopt press ${o.goal === g ? 'on' : ''}" ${attr('onbGoal', g)}><span class="goalic">${ic(i, 18, 'var(--accent)')}</span><span class="f1 col" style="gap:0"><b class="fd" style="font-size:15px">${esc(T(g))}</b><span class="muted" style="font-size:12px">${esc(T(d))}</span></span>${o.goal === g ? ic('checkmark-circle', 21, 'var(--accent)') : ''}</button>`).join('')}</div>${multiChoices('Personal growth goals', ['Build discipline', 'Improve consistency', 'Build healthier habits', 'Improve productivity'], o.growth, 'onbGrowth')}`);
  if (step === 3) { const b = onbBirth(o); main = `${fcard(`<div class="row jb">${eyebrow('About you')}${edit(0)}</div>${sum('Name', o.name.trim() || '–')}${sum('Birthday', b ? fmtDay(b, { day: 'numeric', month: 'short', year: 'numeric' }) : '–')}${sum('Sex', o.sex ? T(o.sex === 'female' ? 'Female' : 'Male') : '–')}${sum('Language', LANGS.find(l => l[0] === S.lang)[2])}`)}${fcard(`<div class="row jb">${eyebrow('Body')}${edit(1)}</div><div class="row gap8">${tile(o.height || '–', 'cm', 'Height')}${tile(o.weight || '–', 'kg', 'Weight')}${tile(o.target || '–', o.target ? 'kg' : '', 'Target')}</div>`)}${fcard(`<div class="row jb">${eyebrow('Goals')}${edit(2)}</div>${sum('Experience', T(o.experience))}${sum('Fitness goal', T(o.goal))}${sum('Personal growth goals', o.growth.map(T).join(', '))}`)}${fcard(legalChoice(o.legal, 'onbLegal'))}<div class="center muted" style="font-size:12px">${esc(T('You can edit all of this later in Profile.'))}</div>`; }
  const footer = `${step > 0 ? `<div style="flex:1">${btn('Back', 'onbBack', { kind: 'ghost' })}</div>` : ''}<div style="flex:2">${btn(step === 3 ? "Let's Begin" : 'Continue  →', step === 3 ? 'onbFinish' : 'onbNext', { disabled: onbBlocked(o) && !S.ui.onbSoft })}</div>`;
  const top = `<div class="row gap10" style="min-height:44px">${step > 0 ? `<button class="cbtn press" ${attr('onbBack')} aria-label="${esc(T('Back'))}">${chev('back', 18)}</button>` : ''}<span class="f1 muted f7 upper" style="font-size:11px;letter-spacing:.9px">${esc(T('STEP')) } ${step + 1} ${esc(T('OF'))} 4</span></div><div class="row gap6">${[0, 1, 2, 3].map(i => `<i style="flex:1;height:5px;border-radius:3px;background:${i <= step ? 'var(--g-1)' : 'var(--q-track)'}"></i>`).join('')}</div><div class="col gap8"><h1 class="ptitle" style="font-size:34px;line-height:37px;letter-spacing:-1.02px">${esc(T(titles[step]))}<b>.</b></h1><p class="text14" style="margin:-4px 0 0">${esc(T(details[step]))}</p></div>`;
  return page({ header: top, body: main, footer, skey: 'onb' + step, cls: 'authpage' });
} };
A.onbStep = (el, v) => { onb().step = +v; rerender(); };
A.onbBack = () => { const o = onb(); if (o.step > 0) { o.step--; rerender(); } };
A.onbNext = () => { const o = onb(); o.step = Math.min(3, o.step + 1); rerender(); };
A.onbSex = (el, v) => { onb().sex = v; rerender(); };
A.onbExp = (el, v) => { onb().experience = v; rerender(); };
A.onbGoal = (el, v) => { onb().goal = v; rerender(); };
A.onbGrowth = (el, v) => { const o = onb(); o.growth = o.growth.includes(v) ? o.growth.filter(x => x !== v) : [...o.growth, v]; rerender(); };
A.onbLegal = () => { const o = onb(); o.legal = !o.legal; rerender(); };
A.onbFill = () => { Object.assign(onb(), { name: 'Sam Rivera', d: '14', m: '03', y: '1996', sex: 'female', height: '168', weight: '72', target: '65', experience: 'Intermediate', goal: 'Lose weight', growth: ['Build discipline', 'Improve consistency'], legal: true }); rerender(); };
A.onbFinish = () => {
  const o = onb(); const b = onbBirth(o) || '1995-01-01';
  S.userKind = 'new';
  S.data.profile = { name: o.name.trim() || 'Sam Rivera', birth: b, sex: o.sex || 'female', height: +o.height || 170, weight: +o.weight || 70, target: +o.target || 65, experience: o.experience, goal: o.goal, growth: o.growth };
  if (!S.data.weights.length) S.data.weights.push({ id: uid('wt'), day: TODAY, kg: S.data.profile.weight, note: '' });
  S.ui.onb = null; save(); toast('Profile created (local only)'); go('/home', { replace: true });
};
