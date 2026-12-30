const dictoCounterId = Number(document.currentScript.dataset.counterId);
const analyticsSettings = document.getElementById('analytics-settings');
const metrikaToggle = document.getElementById('metrika-toggle');
const posthogToggle = document.getElementById('posthog-toggle');
const consentKey = 'dicto-metrika-v1';
let analyticsEnabled = false;
const promoKey = 'dicto-privacyblur-v1';
const posthogKey = 'dicto-posthog-v1';
const tabKey = 'dicto-tab-v1';
const query = new URLSearchParams(location.search);
const clickId = query.get('click_id');
const placement = query.get('utm_campaign');
const fromPrivacyBlur = query.get('utm_source') === 'privacyblur' &&
  query.get('utm_medium') === 'cross_promo' && query.get('utm_content') === 'dicto_card' &&
  ['welcome_page', 'uninstall_page'].includes(placement) &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(clickId);
let promo = fromPrivacyBlur ? { click_id: clickId, placement } : null;
const sourceKey = 'dicto-source-v1';
let tabId, source;

function landingSource() {
  const tag = query.get('utm_source')?.trim().toLowerCase();
  let host = '';
  try { host = new URL(document.referrer).hostname; } catch {}
  const partners = [
    ['djangolabs.ru', 'djangolabs'], ['calendlab.ru', 'calendlab_ru'],
    ['calendlab.com', 'calendlab_com'], ['privacyblur.co', 'privacyblur']
  ];
  for (const [domain, label] of partners) {
    if (tag ? (tag === domain || tag === label) : (host === domain || host.endsWith('.' + domain))) {
      if (label === 'privacyblur' && ['welcome_page', 'uninstall_page'].includes(placement)) {
        return 'privacyblur_' + placement.split('_')[0];
      }
      return label;
    }
  }
  return tag || (host && host !== location.hostname) ? 'other' : 'unknown';
}

function sendPostHog(payload) {
  if (!posthogToggle.checked || location.hostname !== 'dicto.me') return;
  if (payload.tab_id) payload.dicto_source = source;
  try {
    fetch('https://rqwssmxjpphxngrncjfb.supabase.co/functions/v1/web-telemetry', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload)
    }).catch(() => {});
  } catch {}
}

function startPostHog() {
  if (location.hostname !== 'dicto.me') return;
  source = landingSource();
  try {
    tabId = sessionStorage.getItem(tabKey);
    const previous = sessionStorage.getItem(sourceKey);
    const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    const internal = document.referrer.startsWith(location.origin + '/');
    if (previous && (reload || (internal && !query.has('utm_source')))) {
      source = previous;
      if (!promo) promo = JSON.parse(sessionStorage.getItem(promoKey));
    } else {
      if (previous && previous !== source) tabId = null;
      sessionStorage.removeItem(promoKey);
    }
  } catch {}
  tabId ||= crypto.randomUUID();
  try {
    sessionStorage.setItem(tabKey, tabId);
    sessionStorage.setItem(sourceKey, source);
    if (promo) sessionStorage.setItem(promoKey, JSON.stringify(promo));
  } catch {}
  sendPostHog({ event: '$pageview', tab_id: tabId });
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
  if (posthogToggle.checked) {
    sendPostHog({ ...params, event: goal, tab_id: tabId });
    if (goal === 'dicto_download_clicked' && promo) {
      sendPostHog({ event: 'cross_promo_download_clicked',
        click_id: promo.click_id, placement: promo.placement });
    }
  }
  if (analyticsEnabled) window.ym?.(dictoCounterId, 'reachGoal', goal, params);
}

let preference, posthogPreference;
try {
  const legacy = localStorage.getItem('dicto-analytics-v1');
  preference = localStorage.getItem(consentKey) ?? legacy;
  posthogPreference = localStorage.getItem(posthogKey);
  // Keep previous refusals when migrating the former promotion-only setting.
  if (!posthogPreference && (legacy === 'no' ||
      localStorage.getItem('dicto-privacyblur-consent-v1') === 'no')) {
    posthogPreference = 'no';
    localStorage.setItem(posthogKey, 'no');
  }
} catch {}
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

posthogToggle.checked = posthogPreference !== 'no' && !privacySignal;
posthogToggle.disabled = privacySignal;
if (posthogToggle.checked) startPostHog();
posthogToggle.onchange = () => {
  try { localStorage.setItem(posthogKey, posthogToggle.checked ? 'yes' : 'no'); } catch {}
  if (posthogToggle.checked) startPostHog();
  else {
    tabId = null;
    promo = null;
    try {
      sessionStorage.removeItem(tabKey);
      sessionStorage.removeItem(sourceKey);
      sessionStorage.removeItem(promoKey);
    } catch {}
  }
};

function openSettings() {
  if (location.hash !== '#analytics-settings') return;
  analyticsSettings.open = true;
  analyticsSettings.scrollIntoView({block: 'center', behavior: 'instant'});
}
window.addEventListener('hashchange', openSettings);
openSettings();
