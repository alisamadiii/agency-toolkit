// Reference only — adapt to the site. No dependencies.
// 1) Put this BEFORE any Google tag (in <head>):
//    window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);}
//    gtag('consent', 'default', { ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied',
//      analytics_storage:'denied', functionality_storage:'denied', personalization_storage:'denied',
//      security_storage:'granted', wait_for_update: 500 });
const KEY = 'consent', VERSION = 1, MAX_AGE_DAYS = 365;

export function readConsent() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    if (!c || c.v !== VERSION) return null;
    if (Date.now() - new Date(c.at).getTime() > MAX_AGE_DAYS * 864e5) return null;
    return c;
  } catch { return null; }
}

export function saveConsent({ functional = false, analytics = false, marketing = false }) {
  const c = { v: VERSION, necessary: true, functional, analytics, marketing, at: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
  apply(c);
  window.dispatchEvent(new CustomEvent('consent:change', { detail: c }));
  return c;
}

export function apply(c) {
  const g = (on) => (on ? 'granted' : 'denied');
  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: g(c.analytics),
      ad_storage: g(c.marketing), ad_user_data: g(c.marketing), ad_personalization: g(c.marketing),
      functionality_storage: g(c.functional), personalization_storage: g(c.functional),
    });
  }
  // Unblock <script type="text/plain" data-consent="analytics|marketing|functional">
  document.querySelectorAll('script[type="text/plain"][data-consent]').forEach((old) => {
    if (!c[old.dataset.consent]) return;
    const s = document.createElement('script');
    for (const a of old.attributes) if (a.name !== 'type') s.setAttribute(a.name, a.value);
    s.text = old.text;
    old.replaceWith(s);
  });
}

// On page load:
// const c = readConsent(); if (c) apply(c); else showBanner();
// Accept All → saveConsent({functional:true, analytics:true, marketing:true})
// Reject All → saveConsent({})
// Save Choices → saveConsent(currentSwitches)
