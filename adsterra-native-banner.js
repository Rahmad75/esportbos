(function () {
  'use strict';

  var CONTAINER_ID = 'container-87d310fb3aa345fe84ac3bc8f95173a7';
  var SCRIPT_SRC = 'https://bauval.org/21/87d310fb3aa345fe84ac3bc8f95173a7';
  var STYLE_ID = 'adsterra-native-banner-style';
  var OUTER_ATTR = 'data-adsterra-native-outer';
  var OUTER_VAL = '87d310fb3aa345fe84ac3bc8f95173a7';

  function isExcludedPage() {
    var path = String(window.location.pathname || '/').toLowerCase();
    return (
      path === '/' ||
      path === '/index' ||
      path.endsWith('/index.html') ||
      path === '/minigames-play' ||
      path.endsWith('/minigames-play.html') ||
      path === '/admin-dashboard' ||
      path.endsWith('/admin-dashboard.html')
    );
  }

  function injectStylesOnce() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.adsterra-native-outer {',
      '  display: block;',
      '  width: 100%;',
      '  max-width: 100%;',
      '  margin: 20px 0 0;',
      '  padding: 12px 0;',
      '  overflow-x: auto;',
      '  overflow-y: hidden;',
      '  -webkit-overflow-scrolling: touch;',
      '  box-sizing: border-box;',
      '  clear: both;',
      '}',
      '.adsterra-native-inner {',
      '  display: block;',
      '  width: 1100px;',
      '  min-width: 1100px;',
      '  max-width: none;',
      '  flex: 0 0 1100px;',
      '  flex-shrink: 0;',
      '  margin: 0 auto;',
      '  box-sizing: border-box;',
      '  white-space: nowrap;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' {',
      '  display: block !important;',
      '  width: 1100px !important;',
      '  min-width: 1100px !important;',
      '  max-width: none !important;',
      '  flex-shrink: 0 !important;',
      '  flex-wrap: nowrap !important;',
      '  white-space: nowrap;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' > div {',
      '  min-width: 1100px !important;',
      '  flex-wrap: nowrap !important;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' [class*="container"],',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' [class*="row"],',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' [class*="list"] {',
      '  flex-wrap: nowrap !important;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' a,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' p,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' span,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' h1,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' h2,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' h3,',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' h4 {',
      '  white-space: normal;',
      '}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function findFooter() {
    return document.querySelector('footer.dashboard-footer, footer.footer, footer');
  }

  function mountAdsterraNativeBanner() {
    if (isExcludedPage()) return;

    var footer = findFooter();
    if (!footer || !footer.parentNode) return;

    injectStylesOnce();

    var outer = document.querySelector('[' + OUTER_ATTR + '="' + OUTER_VAL + '"]');
    var container = document.getElementById(CONTAINER_ID);
    var inner = null;

    if (!outer) {
      outer = document.createElement('div');
      outer.className = 'adsterra-native-outer';
      outer.setAttribute(OUTER_ATTR, OUTER_VAL);

      inner = document.createElement('div');
      inner.className = 'adsterra-native-inner';

      if (container) {
        inner.appendChild(container);
      } else {
        container = document.createElement('div');
        container.id = CONTAINER_ID;
        inner.appendChild(container);
      }

      outer.appendChild(inner);
      footer.parentNode.insertBefore(outer, footer);
    } else {
      inner = outer.querySelector('.adsterra-native-inner') || outer;
      if (!container) {
        container = document.createElement('div');
        container.id = CONTAINER_ID;
        inner.appendChild(container);
      }
      if (outer.nextElementSibling !== footer) {
        footer.parentNode.insertBefore(outer, footer);
      }
    }

    var existingScript = document.querySelector('script[src="' + SCRIPT_SRC + '"]');
    if (!existingScript) {
      var script = document.createElement('script');
      script.async = true;
      script.setAttribute('fetchpriority', 'high');
      script.setAttribute('data-cfasync', 'false');
      script.src = SCRIPT_SRC;
      inner.insertBefore(script, container);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAdsterraNativeBanner, { once: true });
  } else {
    mountAdsterraNativeBanner();
  }

  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      mountAdsterraNativeBanner();
    }
  });
})();
