const dictoCounterId = Number(document.currentScript.dataset.counterId);
const analyticsChoice = document.getElementById('analytics-choice');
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
  if (!analyticsEnabled || !promoConsent || !promo) return;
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
  analyticsEnabled = true;
  if (promo && promoConsent) {
    try { sessionStorage.setItem(promoKey, JSON.stringify(promo)); } catch {}
  }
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
function consent(value) {
  promoConsent = value === 'yes';
  try {
    localStorage.setItem(promoConsentKey, value);
    if (!promoConsent) sessionStorage.removeItem(promoKey);
  } catch {}
  try { localStorage.setItem(consentKey, value); } catch {}
  analyticsChoice.hidden = true;
  if (value === 'yes') startAnalytics();
  else if (analyticsEnabled) {
    analyticsEnabled = false;
    window.ym?.(dictoCounterId, 'destruct');
    location.reload();
  }
}
let preference;
try { preference = localStorage.getItem(consentKey); } catch {}
if (fromPrivacyBlur && preference === 'yes' && !promoConsent) preference = null;
if (preference === 'yes') startAnalytics();
document.getElementById('analytics-no').onclick = () => consent('no');
document.getElementById('analytics-yes').onclick = () => consent('yes');
document.getElementById('analytics-settings').onclick = () => {
  analyticsChoice.hidden = false;
  analyticsChoice.scrollIntoView({block: 'center', behavior: 'instant'});
  document.getElementById('analytics-no').focus({preventScroll: true});
};
if (!preference) analyticsChoice.hidden = false;
if (location.hash === '#analytics-settings') document.getElementById('analytics-settings').click();
