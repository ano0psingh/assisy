const FLOATING_NAV_SELECTOR = '.bottom-nav-bar, [data-floating-navigation]';
let openOverlayCount = 0;
const hiddenNavigation = new Map<HTMLElement, {
  ariaHidden: string | null;
  inert: boolean;
  visibility: string;
  pointerEvents: string;
}>();

/** Hides the floating controls while a pop-up is open. Every `true` needs a matching `false`. */
export function setOverlayEnvironment(open: boolean) {
  if (open) {
    openOverlayCount += 1;
    if (openOverlayCount > 1) return;
    document.documentElement.setAttribute('data-modal-open', 'true');
    document.body.setAttribute('data-overlay-open', 'true');
    document.querySelectorAll<HTMLElement>(FLOATING_NAV_SELECTOR).forEach((element) => {
      hiddenNavigation.set(element, {
        ariaHidden: element.getAttribute('aria-hidden'),
        inert: element.inert,
        visibility: element.style.visibility,
        pointerEvents: element.style.pointerEvents,
      });
      element.setAttribute('aria-hidden', 'true');
      element.inert = true;
      element.style.visibility = 'hidden';
      element.style.pointerEvents = 'none';
    });
    return;
  }

  openOverlayCount = Math.max(0, openOverlayCount - 1);
  if (openOverlayCount > 0) return;
  document.documentElement.removeAttribute('data-modal-open');
  document.body.removeAttribute('data-overlay-open');
  hiddenNavigation.forEach((previous, element) => {
    if (previous.ariaHidden === null) element.removeAttribute('aria-hidden');
    else element.setAttribute('aria-hidden', previous.ariaHidden);
    element.inert = previous.inert;
    element.style.visibility = previous.visibility;
    element.style.pointerEvents = previous.pointerEvents;
  });
  hiddenNavigation.clear();
}
