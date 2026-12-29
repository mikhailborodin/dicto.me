const dictoCounterId = Number(document.currentScript.dataset.counterId);
const analyticsSettings = document.getElementById('analytics-settings');
const metrikaToggle = document.getElementById('metrika-toggle');
const promoToggle = document.getElementById('promo-toggle');
const consentKey = 'dicto-analytics-v1';
let analyticsEnabled = false;
const promoKey = 'dicto-privacyblur-v1';
const promoConsentKey = 'dicto-privacyblur-consent-v1';
const query = new URLSearchParams(location.search);
const clickId = query.get('click_id');
const placement = query.get('utm_campaign');
const fromPrivacyBlur = query.get('utm_source') === 'privacyblur' &&
  query.get('utm_medium') === 'cross_promo' && query.get('utm_content') === 'dicto_card' &&
  ['welcome_page', 'uninstall_page'].includes(placement) &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(clickId);
let promo = fromPrivacyBlur ? { click_id: clickId, placement } : null;
let promoConsent = false;
try {
  promoConsent = localStorage.getItem(promoConsentKey) === 'yes';
  if (query.has('utm_source')) sessionStorage.removeItem(promoKey);
  if (!promo && promoConsent) promo = JSON.parse(sessionStorage.getItem(promoKey));
} catch {}
function reportPromoDownload() {
  if (location.hostname !== 'dicto.me' || !promoConsent || !promo) return;
  try {
    const body = JSON.stringify({ event: 'cross_promo_download_clicked',
      click_id: promo.click_id, placement: promo.placement });
    fetch('https://rqwssmxjpphxngrncjfb.supabase.co/functions/v1/web-telemetry', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      keepalive: true, headers: { 'Content-Type': 'text/plain' }, body
    }).catch(() => {});
  } catch {}
}
function startAnalytics() {
  if (analyticsEnabled || location.hostname !== 'dicto.me' || !Number.isSafeInteger(dictoCounterId) || dictoCounterId <= 0) return;
  // Metrika uses the current location as the referrer for goal requests.
  // Keep the cross-promotion identifier out of this separate analytics flow.
  const url = new URL(location.href);
  if (url.searchParams.has('click_id')) {
    url.searchParams.delete('click_id');
    history.replaceState(history.state, '', url);
  }
  analyticsEnabled = true;
  window.ym = window.ym || function () {
    (window.ym.a ||= []).push(arguments);
  };
  window.ym.l = Date.now();
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + dictoCounterId;
  document.head.append(tag);
  window.ym(dictoCounterId, 'init', {
    ssr: true, url: location.origin + location.pathname, referrer: '',
    accurateTrackBounce: true, webvisor: false, clickmap: false, trackLinks: false
  });
}
function trackDictoGoal(goal, params) {
  if (goal === 'dicto_download_clicked') reportPromoDownload();
  if (analyticsEnabled) window.ym?.(dictoCounterId, 'reachGoal', goal, params);
}

function setPromo(enabled) {
  promoConsent = enabled;
  try {
    localStorage.setItem(promoConsentKey, enabled ? 'yes' : 'no');
    if (!enabled) sessionStorage.removeItem(promoKey);
    else if (promo) sessionStorage.setItem(promoKey, JSON.stringify(promo));
  } catch {}
}

let preference;
try { preference = localStorage.getItem(consentKey); } catch {}
// Respect existing opt-outs. The default must never be saved as consent.
const privacySignal = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
metrikaToggle.checked = preference !== 'no' && !privacySignal;
metrikaToggle.disabled = privacySignal;
document.getElementById('browser-privacy').hidden = !privacySignal;
if (metrikaToggle.checked) startAnalytics();

metrikaToggle.onchange = () => {
  const enabled = metrikaToggle.checked;
  try { localStorage.setItem(consentKey, enabled ? 'yes' : 'no'); } catch {}
  if (enabled) startAnalytics();
  else if (analyticsEnabled) {
    analyticsEnabled = false;
    window.ym?.(dictoCounterId, 'destruct');
  }
};

// Cross-promotion is opt-in and never follows the Metrika default.
promoToggle.parentElement.hidden = !promo && !promoConsent;
promoToggle.disabled = privacySignal;
if (privacySignal) promoConsent = false;
promoToggle.checked = promoConsent;
if (promo && promoConsent) {
  try { sessionStorage.setItem(promoKey, JSON.stringify(promo)); } catch {}
}
promoToggle.onchange = () => setPromo(promoToggle.checked);

function openSettings() {
  if (location.hash !== '#analytics-settings') return;
  analyticsSettings.open = true;
  analyticsSettings.scrollIntoView({block: 'center', behavior: 'instant'});
}
window.addEventListener('hashchange', openSettings);
openSettings();
