// Google Analytics bootstrap. External file so the CSP needs no 'unsafe-inline' (public/_headers).
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
// KVKK: analytics cookies only after consent (Consent Mode v2; the cookie banner updates this).
var odvConsent = null;
try { odvConsent = localStorage.getItem('odivon:cookie-consent'); } catch (e) {}
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: odvConsent === 'all' ? 'granted' : 'denied'
});
gtag('js', new Date());
gtag('config', 'G-L78SNN97WM');
