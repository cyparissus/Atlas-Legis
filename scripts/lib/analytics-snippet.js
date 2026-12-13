// analytics-snippet.js — the site's Google tag. Loads gtag.js on the production
// host only and defines alTrack(name, params) for events. Used by
// scripts/patch-analytics.js (existing pages) and page build scripts.
const ID = 'G-LWMH5ER9YS';

// The debt planner keeps the user's inputs in the URL #hash for sharing, so its
// page_view is sent without the fragment. Its path never changes, so a fixed
// page_location is safe there (unlike the map, whose path changes per school).
const SNIPPET = `<!-- AL-ANALYTICS-START: Google tag, production host only (scripts/patch-analytics.js) -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    (function (h) {
      if (h !== 'atlaslegis.com' && h !== 'www.atlaslegis.com') { window.AL_ANALYTICS_OFF = true; return; }
      var s = document.createElement('script'); s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=${ID}';
      document.head.appendChild(s);
      gtag('js', new Date());
      var cfg = {};
      if (location.pathname.indexOf('/debt-planner') === 0) cfg.page_location = location.origin + location.pathname;
      gtag('config', '${ID}', cfg);
    })(location.hostname);
    function alTrack(name, params) {
      try {
        if (window.AL_ANALYTICS_OFF) { console.info('[analytics off] ' + name, params || {}); return; }
        gtag('event', name, params || {});
      } catch (e) {}
    }
    // Declarative tracking: <a data-al-event="name" data-al-params='{"k":"v"}'>
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-al-event]') : null;
      if (!el) return;
      var p = {};
      try { p = JSON.parse(el.getAttribute('data-al-params') || '{}'); } catch (x) {}
      alTrack(el.getAttribute('data-al-event'), p);
    }, true);
  </script>
  <!-- AL-ANALYTICS-END -->`;

module.exports = { ID, SNIPPET };
