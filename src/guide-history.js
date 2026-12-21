// Only an opaque position goes into browser history. The view (and especially
// anything entered by a traveller) stays in the current document.
export function guideHistory({app, menu, dialog, explore, filters, read, restore, showMenu}) {
  const views = [];
  let index = -1, timer, dismissing = false, restoring = false;
  const session = performance.timeOrigin;
  const overlay = () => dialog.open ? "dialog" : !menu.inert ? "menu" : filters.open ? "filters" : "";
  const snapshot = () => ({ ...read(), overlay: overlay() });
  const samePage = (a, b) => a?.tab === b.tab && a.dish === b.dish && a.activity === b.activity && a.card === b.card && Boolean(a.popup) === Boolean(b.popup);
  const state = i => ({...history.state, malaga: {session, i}});
  // Reload keeps pushState entries but discards their in-memory views.
  // Reuse this document's root while the portrait is still showing. Never
  // traverse a different document, even if a browser trimmed old entries.
  const inherited = history.state?.malaga;
  if (inherited?.session !== session && Number.isSafeInteger(inherited?.i) && inherited.i > 0 &&
      performance.getEntriesByType("navigation")[0]?.type === "reload") {
    const nav = window.navigation;
    let depth = 0;
    if (nav?.currentEntry) {
      const entries = nav.entries();
      for (let j = nav.currentEntry.index - 1; j >= 0 && depth < inherited.i; j--) {
        if (!entries[j]?.sameDocument || entries[j].url !== location.href) break;
        depth++;
      }
    } else if (inherited.i < history.length) {
      depth = inherited.i;
    }
    if (depth) history.go(-depth);
  }
  function enter(view, replace = false) {
    if (!replace) {
      history.pushState(state(index + 1), "");
      index++;
      views.length = index;
    }
    views[index] = view;
  }
  function sync() {
    timer = undefined;
    if (index < 0 || restoring || dismissing || app.hasAttribute("data-intro")) return;
    const next = snapshot(), here = views[index];
    // Capture the latest scroll and panel before the menu replaces this
    // document's focused element. No scroll listeners on the hot path.
    if (!here.overlay && next.overlay && samePage(here, next)) views[index] = {...next, overlay:""};
    if (here.overlay === next.overlay && samePage(here, next)) {
      views[index] = next;
      return;
    }
    const previous = views[index - 1];
    // A menu choice takes the menu's slot. Closing it by hand consumes
    // just the overlay, so the next Back never reopens a dismissed sheet.
    const closing = here.tab === next.tab && ((here.dish && !next.dish) || (here.card && !next.card) || (here.popup && !next.popup));
    if (!next.overlay && (here.overlay || closing)
        && samePage(previous, next) && !previous.overlay) {
      views[index - 1] = next;
      dismissing = true;
      history.back();
      return;
    }
    enter(next, here.overlay || closing);
  }
  function changed() {
    // Non-click changes (map popups, Escape and gestures) still need a turn.
    if (timer == null && !restoring && index >= 0) timer = setTimeout(sync, 0);
  }
  // The menu closes in capture and the destination opens in the document's
  // bubbling handler. Finish that change at the end of the same click so a
  // fast browser Back cannot jump over the page that opened the map.
  window.addEventListener("click", () => {
    if (timer == null) return;
    clearTimeout(timer);
    sync();
  });
  const observer = new MutationObserver(changed);
  observer.observe(menu, {attributes:true, attributeFilter:["inert"]});
  observer.observe(dialog, {attributes:true, attributeFilter:["open"]});
  observer.observe(explore, {attributes:true, attributeFilter:["data-card-open","data-filters-open"]});

  window.addEventListener("popstate", event => {
    const position = event.state?.malaga;
    if (position?.session !== session) {
      // A fast return can complete while the old root is being reclaimed.
      if (index === 0 && position && position.session === inherited?.session) history.replaceState(state(0), "");
      return;
    }
    if (!views[position.i]) return;
    clearTimeout(timer);
    timer = undefined;
    index = position.i;
    if (dismissing) {
      dismissing = false;
      changed();
      return;
    }
    if (app.hasAttribute("data-intro")) return;
    const view = views[index];
    restoring = true;
    try {
      if (dialog.open && view.overlay !== "dialog") dialog.close();
      if (!menu.inert && view.overlay !== "menu") showMenu(false);
      if (filters.open && view.overlay !== "filters") filters.show(false);
      const current = read();
      if (!samePage(current, view) || current.popup !== view.popup ||
          current.place !== view.place) {
        restore(view);
      }
      if (view.overlay === "filters") filters.show(true);
      if (view.overlay === "menu") showMenu(true);
      if (view.overlay === "dialog" && !dialog.open) dialog.showModal();
    } finally { restoring = false; }
  });
  return {
    start() {
      if (index === -1) {
        index = 0;
        history.replaceState(state(0), "");
      }
      views[index] = snapshot();
    },
    back() {
      // The page may have just opened within this event loop turn.
      clearTimeout(timer);
      sync();
      if (index > 0 && !dismissing) history.back();
    },
    remember() {
      if (!restoring && index >= 0 && !views[index].overlay && !views[index].popup) {
        views[index] = snapshot();
      }
    },
    changed,
  };
}
