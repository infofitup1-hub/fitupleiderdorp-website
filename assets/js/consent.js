/* Cookietoestemming. Google Analytics en de Meta Pixel laden pas na toestemming.
   Staat in de <head> van elke pagina, in plaats van de losse Google- en Meta-scripts.
   Keuze: localStorage 'fu_consent' = {statistiek, marketing, at}. Na 6 maanden opnieuw vragen.
   Een element met data-cookie-instellingen opent de keuze opnieuw. */
(function () {
  var GA = 'G-2SMP15M8YK', PIXEL = '1319457633346909';
  var KEY = 'fu_consent', MAX_AGE = 182 * 24 * 60 * 60 * 1000;
  var loaded = {};

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY));
      return c && Date.now() - c.at < MAX_AGE ? c : null;
    } catch (e) { return null; }
  }

  function loadScript(src) {
    var s = document.createElement('script');
    s.async = true; s.src = src;
    document.head.appendChild(s);
  }

  function apply(c) {
    if (c.statistiek && !loaded.ga) {
      loaded.ga = true;
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', GA);
      loadScript('https://www.googletagmanager.com/gtag/js?id=' + GA);
    }
    if (c.marketing && !loaded.meta) {
      loaded.meta = true;
      var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      loadScript('https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', PIXEL);
      window.fbq('track', 'PageView');
    }
  }

  function clearCookies(c) {
    var host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (part) {
      var name = part.split('=')[0].trim();
      if ((!c.statistiek && /^_ga/.test(name)) || (!c.marketing && /^_fb[pc]$/.test(name))) {
        ['', '; domain=' + host, '; domain=.' + host].forEach(function (d) {
          document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
        });
      }
    });
  }

  function save(c) {
    c.at = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* geldt dan alleen voor deze pagina */ }
    clearCookies(c);
    // Een al geladen script is niet te stoppen: bij intrekken de pagina herladen.
    if ((loaded.ga && !c.statistiek) || (loaded.meta && !c.marketing)) { location.reload(); return; }
    apply(c);
  }

  var CSS =
    '#fu-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:520px;box-sizing:border-box;padding:20px;' +
    'background:#191D1A;color:#F4F5F1;border:1px solid rgba(255,255,255,.24);border-radius:10px;' +
    "font:400 16px/1.5 'DM Sans',Arial,sans-serif;text-align:left}" +
    "#fu-consent h2{margin:0 0 6px;font:900 24px/1.1 'Barlow Condensed',Arial,sans-serif;text-transform:uppercase;color:#F4F5F1}" +
    '#fu-consent p{margin:0 0 14px;font-size:16px;line-height:1.5;color:#A7ADA8}' +
    '#fu-consent a{color:#F4F5F1;text-decoration:underline}' +
    '#fu-consent .fu-row{display:flex;gap:10px}' +
    '#fu-consent button{flex:1;min-height:48px;padding:10px 12px;cursor:pointer;background:transparent;color:#F4F5F1;' +
    "border:1px solid rgba(255,255,255,.24);border-radius:6px;font:700 17px/1.1 'Barlow Condensed',Arial,sans-serif;letter-spacing:.5px;text-transform:uppercase}" +
    '#fu-consent button:hover{border-color:#B7F229}' +
    '#fu-consent button:focus-visible,#fu-consent summary:focus-visible,#fu-consent a:focus-visible{outline:2px solid #B7F229;outline-offset:2px}' +
    '#fu-consent details{margin-top:12px}#fu-consent summary{cursor:pointer;min-height:24px}' +
    '#fu-consent label{display:flex;gap:10px;align-items:center;min-height:44px}' +
    '#fu-consent input{width:20px;height:20px;margin:0;accent-color:#B7F229;flex:none}';

  function open() {
    var old = document.getElementById('fu-consent');
    if (old) old.remove();
    if (!document.getElementById('fu-consent-css')) {
      var st = document.createElement('style');
      st.id = 'fu-consent-css'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    var now = read() || {};
    var box = document.createElement('section');
    box.id = 'fu-consent';
    box.setAttribute('aria-label', 'Cookies');
    box.innerHTML =
      '<h2>Cookies</h2>' +
      '<p>Mogen we meten hoe onze website en advertenties werken? <a href="/privacybeleid/">Privacybeleid</a></p>' +
      '<div class="fu-row"><button type="button" data-keuze="nee">Weigeren</button><button type="button" data-keuze="ja">Toestaan</button></div>' +
      '<details><summary>Zelf kiezen</summary>' +
      '<label><input type="checkbox" name="statistiek"> Statistieken (Google Analytics)</label>' +
      '<label><input type="checkbox" name="marketing"> Advertenties (Meta)</label>' +
      '<div class="fu-row"><button type="button" data-keuze="zelf">Keuze opslaan</button></div></details>';
    var stat = box.querySelector('[name=statistiek]'), mark = box.querySelector('[name=marketing]');
    stat.checked = !!now.statistiek; mark.checked = !!now.marketing;
    box.addEventListener('click', function (e) {
      var k = e.target.getAttribute('data-keuze');
      if (!k) return;
      box.remove();
      save({ statistiek: k === 'ja' || (k === 'zelf' && stat.checked), marketing: k === 'ja' || (k === 'zelf' && mark.checked) });
    });
    document.body.appendChild(box);
  }

  var choice = read();
  if (choice) apply(choice);

  /* Telt een klik op WhatsApp, bellen of mailen. Alleen na toestemming voor statistieken en zonder
     nummer, adres of berichttekst: alleen het kanaal en of de klik naar de club of naar een coach gaat. */
  function contactClick(href) {
    if (!loaded.ga) return;
    var m = /^(tel|mailto):/i.exec(href) || /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.exec(href);
    if (!m) return;
    var kind = m[1].toLowerCase();
    var club = kind === 'mailto' ? /@fitupleiderdorp\.nl/i.test(href) : /(31|0)648776322/.test(href.replace(/[^0-9]/g, ''));
    window.gtag('event', 'contact_click', {
      contact_method: kind === 'tel' ? 'phone' : kind === 'mailto' ? 'email' : 'whatsapp',
      contact_target: club ? 'club' : 'coach'
    });
  }

  function ready() {
    if (!choice) open();
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a) contactClick(a.getAttribute('href'));
    }, true);
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-cookie-instellingen]');
      if (t) { e.preventDefault(); open(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
