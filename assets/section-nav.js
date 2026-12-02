// Local section navigation only; no storage, analytics or network requests.
(() => {
  const navigation = document.querySelector(".on-page");
  if (!navigation) return;

  const entries = Array.from(navigation.querySelectorAll('a[href^="#"]'))
    .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(entry => entry.section);
  if (!entries.length) return;

  let frame = 0;
  let requested = null;
  let releaseTimer = 0;
  const content = entries[entries.length - 1].section.closest(".policy, .support-content");

  function readingOffset() {
    return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 104;
  }

  function refreshLayout() {
    if (content) {
      const padding = parseFloat(getComputedStyle(content).paddingBottom) || 0;
      const end = document.body.getBoundingClientRect().bottom + scrollY - padding;
      const lastTop = entries[entries.length - 1].section.getBoundingClientRect().top + scrollY;
      // Give short final sections enough room to reach the same reading line
      // as earlier sections, instead of jumping straight to the last link.
      const space = Math.max(0, Math.ceil(lastTop - readingOffset() - (end - innerHeight)));
      content.style.setProperty("--section-end-space", space + "px");
    }
    schedule();
  }

  function select(entry) {
    for (const item of entries) {
      if (item === entry) item.link.setAttribute("aria-current", "location");
      else item.link.removeAttribute("aria-current");
    }

    // Keep the active link visible in a short desktop sidebar without
    // scrolling the document or moving keyboard focus.
    if (getComputedStyle(navigation).position !== "sticky") return;
    const box = navigation.getBoundingClientRect();
    const linkBox = entry.link.getBoundingClientRect();
    if (linkBox.top < box.top) navigation.scrollTop += linkBox.top - box.top;
    else if (linkBox.bottom > box.bottom) navigation.scrollTop += linkBox.bottom - box.bottom;
  }

  function update() {
    frame = 0;
    const offset = readingOffset();
    const maximum = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    if (requested) {
      const destination = Math.min(maximum, Math.max(0,
        requested.section.getBoundingClientRect().top + scrollY - offset));
      if (Math.abs(scrollY - destination) > 2) return;
      requested = null;
      clearTimeout(releaseTimer);
    }
    let current = entries[0];
    for (const entry of entries) {
      if (entry.section.getBoundingClientRect().top <= offset + 2) current = entry;
      else break;
    }
    select(current);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function follow(entry) {
    requested = entry;
    select(entry);
    clearTimeout(releaseTimer);
    // Native anchors still handle navigation, history and reduced motion.
    // Release the selection if a browser interrupts its smooth scroll.
    releaseTimer = setTimeout(() => { requested = null; schedule(); }, 1500);
    schedule();
  }

  function manualScroll() {
    requested = null;
    clearTimeout(releaseTimer);
    schedule();
  }

  navigation.addEventListener("click", event => {
    const entry = entries.find(item => item.link === event.target.closest("a"));
    if (entry && !event.defaultPrevented && !event.ctrlKey && !event.metaKey &&
        !event.shiftKey && !event.altKey && event.button === 0) follow(entry);
  });
  addEventListener("hashchange", () => {
    const entry = entries.find(item => item.link.hash === location.hash);
    if (entry) follow(entry);
    else manualScroll();
  });
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", refreshLayout);
  addEventListener("pageshow", refreshLayout);
  addEventListener("load", refreshLayout);
  addEventListener("wheel", manualScroll, { passive: true });
  addEventListener("touchstart", manualScroll, { passive: true });
  addEventListener("pointerdown", event => {
    if (!navigation.contains(event.target)) manualScroll();
  });
  addEventListener("keydown", event => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
      manualScroll();
    }
  });
  // FAQ expansion changes section positions even when the page does not scroll.
  document.addEventListener("toggle", refreshLayout, true);
  refreshLayout();
  const initial = entries.find(item => item.link.hash === location.hash);
  if (initial) follow(initial);
  else schedule();
})();
