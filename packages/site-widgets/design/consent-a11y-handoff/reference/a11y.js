// Reference only. Settings → classes on <html>, saved in localStorage.
const KEY = 'a11y';
const DEFAULTS = { size: 0, read: false, space: false, color: 'default', noimg: false, text: false, still: false, links: false, heads: false, guide: false, mask: false, profile: null };
const SIZES = [1, 1.15, 1.3, 1.5, 1.75];
const PROFILES = {
  low: { size: 2, color: 'high', links: true },
  dys: { read: true, space: true },
  focus: { mask: true, still: true },
  motion: { still: true },
};

export function load() {
  let s = { ...DEFAULTS };
  try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  if (!localStorage.getItem(KEY) && matchMedia('(prefers-reduced-motion: reduce)').matches) s.still = true;
  return s;
}

export function apply(s) {
  const h = document.documentElement;
  h.style.setProperty('--a11y-scale', SIZES[s.size]);
  const flags = { read: 'a11y-read', space: 'a11y-space', noimg: 'a11y-noimg', text: 'a11y-text', still: 'a11y-still', links: 'a11y-links', heads: 'a11y-heads' };
  for (const [k, cls] of Object.entries(flags)) h.classList.toggle(cls, !!s[k]);
  ['dark', 'high', 'mono'].forEach((m) => h.classList.toggle('a11y-' + m, s.color === m));
  if (s.noimg) injectAltPlaceholders();
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

export function pickProfile(id, current) {
  return current.profile === id ? { ...DEFAULTS } : { ...DEFAULTS, ...PROFILES[id], profile: id };
}

function injectAltPlaceholders() {
  document.querySelectorAll('img:not([data-a11y-done])').forEach((img) => {
    img.dataset.a11yDone = '1';
    const alt = (img.getAttribute('alt') || '').trim();
    if (!alt) return; // decorative: nothing to show
    const box = document.createElement('div');
    box.className = 'a11y-alt';
    box.style.width = img.offsetWidth ? img.offsetWidth + 'px' : '100%';
    box.style.height = img.offsetHeight ? img.offsetHeight + 'px' : 'auto';
    box.textContent = 'Image: ' + alt;
    img.after(box);
  });
}
// Reading guide / mask: one fixed overlay element updated on pointermove (requestAnimationFrame), pointer-events: none.
// Put a tiny inline script in <head> that runs apply(load()) before first paint.
