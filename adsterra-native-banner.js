(function () {
  'use strict';

  var CONTAINER_ID = 'container-87d310fb3aa345fe84ac3bc8f95173a7';
  var SCRIPT_SRC = 'https://bauval.org/21/87d310fb3aa345fe84ac3bc8f95173a7';
  var STYLE_ID = 'adsterra-native-banner-style';
  var OUTER_ATTR = 'data-adsterra-native-outer';
  var OUTER_VAL = '87d310fb3aa345fe84ac3bc8f95173a7';
  var BADGE_CLASS = 'adsterra-native-badge';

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
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = [
      '.adsterra-native-outer {',
      '  position: relative;',
      '  display: block;',
      '  width: 100%;',
      '  max-width: 100%;',
      '  min-width: 0;',
      '  min-height: 120px;',
      '  margin: 20px 0 0;',
      '  padding: 22px 0 12px;',
      '  overflow-x: auto;',
      '  overflow-y: hidden;',
      '  -webkit-overflow-scrolling: touch;',
      '  border: 2px dashed rgba(148, 163, 184, 0.85);',
      '  border-radius: 8px;',
      '  background: rgba(15, 23, 42, 0.04);',
      '  box-sizing: border-box;',
      '  clear: both;',
      '  contain: layout style;',
      '}',
      '.adsterra-native-badge {',
      '  position: absolute;',
      '  top: 5px;',
      '  left: 8px;',
      '  font-size: 10px;',
      '  line-height: 1;',
      '  font-weight: 600;',
      '  color: #64748b;',
      '  letter-spacing: 0.03em;',
      '  pointer-events: none;',
      '  user-select: none;',
      '  z-index: 2;',
      '}',
      '.adsterra-native-inner {',
      '  display: block;',
      '  width: 1100px;',
      '  min-width: 1100px;',
      '  max-width: none;',
      '  min-height: 86px;',
      '  flex: 0 0 1100px;',
      '  flex-shrink: 0;',
      '  margin: 0 auto;',
      '  box-sizing: border-box;',
      '  white-space: nowrap;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' {',
      '  display: block;',
      '  width: 1100px;',
      '  min-width: 1100px;',
      '  max-width: none;',
      '  flex-shrink: 0;',
      '  flex-wrap: nowrap;',
      '  white-space: nowrap;',
      '}',
      '.adsterra-native-inner > #' + CONTAINER_ID + ' > div {',
      '  min-width: 1100px;',
      '  flex-wrap: nowrap;',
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
  }

  function findFooter() {
    return document.querySelector('footer.dashboard-footer, footer.footer, footer');
  }

  function ensureBadge(outer) {
    if (outer.querySelector('.' + BADGE_CLASS)) return;
    var badge = document.createElement('span');
    badge.className = BADGE_CLASS;
    badge.textContent = 'Native Banner';
    outer.appendChild(badge);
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
      ensureBadge(outer);
      footer.parentNode.insertBefore(outer, footer);
    } else {
      inner = outer.querySelector('.adsterra-native-inner') || outer;
      if (!container) {
        container = document.createElement('div');
        container.id = CONTAINER_ID;
        inner.appendChild(container);
      }
      ensureBadge(outer);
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
