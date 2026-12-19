const dictoCounterId = Number(document.currentScript.dataset.counterId);
const analyticsChoice = document.getElementById('analytics-choice');
const consentKey = 'dicto-analytics-v1';
let analyticsEnabled = false;
function startAnalytics() {
  if (analyticsEnabled || location.hostname !== 'dicto.me' || !Number.isSafeInteger(dictoCounterId) || dictoCounterId <= 0) return;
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
  if (analyticsEnabled) window.ym?.(dictoCounterId, 'reachGoal', goal, params);
}
function consent(value) {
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
