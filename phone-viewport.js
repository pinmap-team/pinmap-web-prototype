(() => {
  // Keep the mockup glyphs in their existing reserved space.
  const showStatus = true;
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
  const reflectScroll = top => {
    if (top > 0) frame.setAttribute('data-phone-scrolled', '');
    else frame.removeAttribute('data-phone-scrolled');
  };
  if (!app) {
    const content = frame.querySelector('.phone-document');
    if (content) {
      const syncScroll = () => reflectScroll(content.scrollTop);
      content.addEventListener('scroll', syncScroll, {passive:true});
      syncScroll();
    }
    return;
  }
  let observer, scheduled = false;
  let stopScroll = () => {};
  const syncSurface = () => {
    scheduled = false;
    const doc = app.contentDocument;
    if (!doc?.body) return;
    const view = doc.defaultView;
    const detail = doc.querySelector('.dt');
    if (detail) frame.setAttribute('data-phone-detail', '');
    else frame.removeAttribute('data-phone-detail');
    let surface = detail || doc.querySelector('.live-map') || doc.body;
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
    stopScroll();
    reflectScroll(0);
    const doc = app.contentDocument;
    if (!doc?.body) return;
    doc.documentElement.setAttribute('data-phone-status', '');
    observer = new MutationObserver(scheduleSurface);
    observer.observe(doc.body, {childList:true, subtree:true});
    observer.observe(doc.documentElement, {attributes:true, attributeFilter:['data-theme']});
    const syncScroll = () => reflectScroll(doc.scrollingElement?.scrollTop);
    doc.addEventListener('scroll', syncScroll, {passive:true});
    stopScroll = () => doc.removeEventListener('scroll', syncScroll);
    syncScroll();
    syncSurface();
  });
})();
