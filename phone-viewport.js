(() => {
  // Keep the mockup chrome available, but omit it from the current release.
  const showStatus = false;
  let frame = document.querySelector('[data-phone-viewport]');
  const standalone = document.body.matches('.legal-page,.billing-checkout-page');
  if ((frame && !frame.classList.contains('phone-mockup')) || (!frame && standalone)) {
    const content = frame || document.createElement('div');
    const shell = document.createElement('div');
    shell.className = 'phone-mockup';
    shell.setAttribute('data-phone-viewport', '');
    const status = document.createElement('span');
    status.className = 'phone-status-bar';
    status.setAttribute('aria-hidden', 'true');
    if (frame) frame.before(shell);
    else {
      [...document.body.children].filter(node => node.tagName !== 'SCRIPT').forEach(node => content.append(node));
      document.body.prepend(shell);
    }
    content.removeAttribute('data-phone-viewport');
    content.classList.add('phone-document');
    shell.append(status, content);
    frame = shell;
  }
  if (!frame) return;
  frame.setAttribute('data-phone-status-visible', String(showStatus));
  const fit = () => frame.style.setProperty('--phone-scale', String(Math.min(1, innerWidth / 402, innerHeight / 874)));
  fit();
  addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  const app = frame.querySelector('.phone-frame');
  if (!app) return;
  let observer, scheduled = false;
  const syncSurface = () => {
    scheduled = false;
    const doc = app.contentDocument;
    if (!doc?.body) return;
    const view = doc.defaultView;
    let surface = doc.querySelector('.live-map,.dt') || doc.body;
    let background;
    for (; surface; surface = surface.parentElement) {
      const color = view.getComputedStyle(surface).backgroundColor;
      if (color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') { background = color; break; }
    }
    frame.style.setProperty('--phone-surface', background || 'var(--color-neutral)');
    const heroControl = doc.querySelector('.dt .dttop .dtbtn');
    const ink = heroControl && view.getComputedStyle(heroControl).color;
    frame.style.setProperty('--phone-ink', ink || view.getComputedStyle(doc.documentElement).getPropertyValue('--color-on-surface').trim() || 'var(--color-on-surface)');
  };
  const scheduleSurface = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(syncSurface);
  };
  app.addEventListener('load', () => {
    observer?.disconnect();
    const doc = app.contentDocument;
    if (!doc?.body) return;
    if (showStatus) doc.documentElement.setAttribute('data-phone-status', '');
    else doc.documentElement.removeAttribute('data-phone-status');
    observer = new MutationObserver(scheduleSurface);
    observer.observe(doc.body, {childList:true, subtree:true});
    observer.observe(doc.documentElement, {attributes:true, attributeFilter:['data-theme']});
    syncSurface();
  });
})();
