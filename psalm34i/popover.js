import { formatHebrewWord, renderSafeTbeshDefinition } from "./hebrew.js";
import { formatTranslationLabel, resolveSecondaryTranslation } from "./renderer.js";

/**
 * Click-to-pin TBESH lexicon popover controller.
 * Desktop: anchored near the clicked word inside viewport bounds.
 * Mobile (<= 767px): docked bottom sheet via CSS.
 */
export function createLexiconPopover({
  lexicon,
  wordToVerse,
  translationsRegistry,
  getShowCantillation,
  getLangState,
  onClose,
}) {
  const popover = document.getElementById("lexicon-popover");
  const backdrop = document.getElementById("popover-backdrop");
  const handleEl = document.getElementById("popover-handle");
  const headerEl = popover.querySelector(".popover-header");
  const hebrewEl = document.getElementById("popover-hebrew");
  const translitEl = document.getElementById("popover-translit");
  const bodyEl = document.getElementById("popover-body");
  const closeBtn = document.getElementById("popover-close");

  let activeWord = null;
  let activeAnchor = null;

  const isMobileSheet = () => window.matchMedia("(max-width: 767px)").matches;

  function clearInlinePosition() {
    popover.style.top = "";
    popover.style.left = "";
    popover.style.right = "";
    popover.style.bottom = "";
    popover.style.transform = "";
    popover.style.transition = "";
  }

  function addMetaRow(dl, label, value, asCode = false, ddRole = null) {
    if (value == null || value === "") return null;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (ddRole) dd.dataset.role = ddRole;
    if (asCode) {
      const code = document.createElement("code");
      code.className = "pop-code";
      code.textContent = value;
      dd.append(code);
    } else {
      dd.textContent = value;
    }
    dl.append(dt, dd);
    return { dt, dd };
  }

  function getSecondaryPopoverData(word) {
    const langState = getLangState?.();
    if (!langState || !langState.lang || langState.lang === "off") return null;
    const verse = wordToVerse?.get(word.id);
    if (!verse) return null;

    const resolved = resolveSecondaryTranslation(verse, langState, translationsRegistry);
    if (!resolved || !Array.isArray(resolved.spans) || resolved.spans.length === 0) {
      return null;
    }

    const matches = [];
    for (let i = 0; i < resolved.spans.length; i++) {
      const span = resolved.spans[i];
      if (span.he_word_id === word.id && span.text) {
        matches.push({ index: i, text: span.text });
      }
    }
    if (matches.length === 0) return null;

    let joined = matches[0].text.trim();
    for (let k = 1; k < matches.length; k++) {
      const prev = matches[k - 1];
      const curr = matches[k];
      const between = resolved.spans.slice(prev.index + 1, curr.index);
      const hasInterveningContent = between.some(
        s => Boolean(s.he_word_id) || (s.text && s.text.trim() !== "")
      );
      if (hasInterveningContent) {
        joined += ` … ${curr.text.trim()}`;
      } else {
        const sep = between.map(s => s.text || "").join("");
        joined += `${sep}${curr.text.trim()}`;
      }
    }
    if (!joined) return null;

    return {
      label: formatTranslationLabel(langState.lang, translationsRegistry),
      value: joined,
      langAttr: resolved.langAttr,
      dir: resolved.dir,
    };
  }

  function buildSecondaryRowNodes(secData) {
    const dt = document.createElement("dt");
    dt.className = "pop-sec-dt";
    dt.textContent = secData.label;

    const dd = document.createElement("dd");
    dd.className = "pop-sec-dd";
    dd.lang = secData.langAttr;
    dd.dir = secData.dir;
    dd.textContent = secData.value;
    return { dt, dd };
  }

  function renderMorphemeSection(word) {
    const groups = [
      ...(word.prefixes || []).map(code => ({ role: "Prefix", code })),
      ...(word.roots || []).map(code => ({ role: "Root", code })),
      ...(word.suffixes || []).map(code => ({ role: "Suffix", code })),
    ];
    if (groups.length === 0) return null;

    const frag = document.createDocumentFragment();
    const heading = document.createElement("h3");
    heading.className = "pop-section-title";
    heading.textContent = "Morpheme breakdown (dStrong)";
    frag.append(heading);

    const ul = document.createElement("ul");
    ul.className = "morpheme-list";

    for (const { role, code } of groups) {
      const entry = lexicon[code];
      const li = document.createElement("li");
      li.className = "morpheme-item";

      const roleEl = document.createElement("span");
      roleEl.className = "morpheme-role";
      roleEl.textContent = role;

      const codeEl = document.createElement("code");
      codeEl.className = "pop-code";
      codeEl.textContent = code;

      li.append(roleEl, codeEl);

      if (entry) {
        if (entry.lemma) {
          const lemma = document.createElement("span");
          lemma.className = "morpheme-lemma";
          lemma.lang = "he";
          lemma.dir = "rtl";
          lemma.textContent = entry.lemma;
          li.append(lemma);
        }
        if (entry.gloss) {
          const gloss = document.createElement("span");
          gloss.textContent = entry.gloss;
          li.append(gloss);
        }
      }
      ul.append(li);
    }
    frag.append(ul);
    return frag;
  }

  function renderDefinitionSection(word) {
    const rootCodes = word.roots?.length ? word.roots : (word.dstrong ? [word.dstrong] : []);
    const entries = rootCodes.map(code => ({ code, entry: lexicon[code] })).filter(x => x.entry?.definition);
    if (entries.length === 0) return null;

    const frag = document.createDocumentFragment();
    const heading = document.createElement("h3");
    heading.className = "pop-section-title";
    heading.textContent = "TBESH lexicon definition";
    frag.append(heading);

    for (const { code, entry } of entries) {
      const defBox = document.createElement("div");
      defBox.className = "tbesh-def";
      if (entries.length > 1) {
        const sub = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = `${code}${entry.gloss ? ` — ${entry.gloss}` : ""}`;
        sub.append(strong);
        defBox.append(sub);
      }
      defBox.append(renderSafeTbeshDefinition(entry.definition));
      frag.append(defBox);
    }
    return frag;
  }

  function positionPopover(anchorEl) {
    if (!anchorEl || isMobileSheet()) {
      clearInlinePosition();
      return;
    }

    popover.style.right = "";
    popover.style.bottom = "";
    popover.style.transform = "";

    const rect = anchorEl.getBoundingClientRect();
    const pad = 12;
    const popRect = popover.getBoundingClientRect();

    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - popRect.width - pad));

    let top = rect.bottom + 8;
    if (top + popRect.height > window.innerHeight - pad) {
      const above = rect.top - popRect.height - 8;
      top = above >= pad ? above : Math.max(pad, window.innerHeight - popRect.height - pad);
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function ensureTappedRowVisible(anchorEl) {
    if (!anchorEl || !isMobileSheet()) return;
    const wordRect = anchorEl.getBoundingClientRect();
    const controlsBar = document.getElementById("controls-bar");
    const stickyBottom = controlsBar ? controlsBar.getBoundingClientRect().bottom : 0;
    const visibleTopLimit = window.innerHeight * 0.42;

    if (wordRect.bottom > visibleTopLimit || wordRect.top < stickyBottom + 8) {
      const row = anchorEl.closest(".acrostic-row, #superscription") || anchorEl;
      const rowRect = row.getBoundingClientRect();
      const targetTop = Math.max(stickyBottom + 12, 16);
      const delta = rowRect.top - targetTop;
      if (Math.abs(delta) > 4) {
        window.scrollBy({ top: delta, behavior: "smooth" });
      }
    }
  }

  function renderContent(word) {
    hebrewEl.textContent = formatHebrewWord(word.hebrew, getShowCantillation());
    translitEl.textContent = word.transliteration || "";

    const frag = document.createDocumentFragment();
    const dl = document.createElement("dl");
    dl.className = "pop-meta-grid";
    addMetaRow(dl, "Literal (TAHOT)", word.gloss);
    addMetaRow(dl, "English (BSB)", word.bsb_gloss || "— (untranslated particle)", false, "bsb-gloss");
    const secData = getSecondaryPopoverData(word);
    if (secData) {
      const { dt, dd } = buildSecondaryRowNodes(secData);
      dl.append(dt, dd);
    }
    addMetaRow(dl, "Morphology", word.morphology, true);
    if (word.dstrong) addMetaRow(dl, "Primary Strong", word.dstrong, true);
    const verse = wordToVerse?.get(word.id);
    if (word.id) {
      const dt = document.createElement("dt");
      dt.textContent = "Hebrew ref";
      const dd = document.createElement("dd");
      dd.className = "pop-ref-dd";
      if (verse?.he_verse != null) {
        dd.append(document.createTextNode(`Heb v.${verse.he_verse} `));
      }
      const code = document.createElement("code");
      code.className = "pop-code";
      code.textContent = word.id;
      dd.append(code);
      dl.append(dt, dd);
    }
    frag.append(dl);

    const morph = renderMorphemeSection(word);
    if (morph) frag.append(morph);

    const def = renderDefinitionSection(word);
    if (def) frag.append(def);

    bodyEl.replaceChildren(frag);
    bodyEl.scrollTop = 0;
  }

  function open(word, anchorEl) {
    activeWord = word;
    activeAnchor = anchorEl;
    renderContent(word);
    clearInlinePosition();
    backdrop.hidden = false;
    popover.hidden = false;
    positionPopover(anchorEl);
    ensureTappedRowVisible(anchorEl);
    closeBtn.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (popover.hidden) return;
    const prevAnchor = activeAnchor;
    activeWord = null;
    activeAnchor = null;
    clearInlinePosition();
    popover.hidden = true;
    backdrop.hidden = true;
    if (onClose) onClose();
    if (restoreFocus && prevAnchor && document.contains(prevAnchor)) {
      prevAnchor.focus({ preventScroll: true });
    }
  }

  // Swipe-down-to-dismiss gesture on mobile bottom sheet header / handle
  let dragStartY = null;
  let dragStartTime = 0;
  let dragDeltaY = 0;
  let dismissTimer = null;

  function onDragStart(event) {
    if (!isMobileSheet() || event.touches.length !== 1) return;
    if (event.target.closest("#popover-close")) return;
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    dragStartY = event.touches[0].clientY;
    dragStartTime = Date.now();
    dragDeltaY = 0;
    popover.style.transition = "none";
  }

  function onDragMove(event) {
    if (dragStartY === null || event.touches.length !== 1) return;
    const dy = event.touches[0].clientY - dragStartY;
    if (dy > 0) {
      if (event.cancelable) event.preventDefault();
      dragDeltaY = dy;
      popover.style.transition = "none";
      popover.style.transform = `translateY(${Math.round(dy)}px)`;
    } else {
      dragDeltaY = 0;
      popover.style.transform = "translateY(0)";
    }
  }

  function onDragEnd() {
    if (dragStartY === null) return;
    const elapsed = Math.max(1, Date.now() - dragStartTime);
    const velocity = dragDeltaY / elapsed; // px/ms
    const shouldDismiss = dragDeltaY > 60 || (dragDeltaY > 25 && velocity > 0.45);
    dragStartY = null;
    dragDeltaY = 0;

    popover.style.transition = "transform 180ms ease-out";
    if (shouldDismiss) {
      popover.style.transform = "translateY(100%)";
      dismissTimer = setTimeout(() => {
        dismissTimer = null;
        close(false);
      }, 185);
    } else {
      popover.style.transform = "translateY(0)";
      dismissTimer = setTimeout(() => {
        dismissTimer = null;
        if (!popover.hidden) {
          popover.style.transform = "";
          popover.style.transition = "";
        }
      }, 190);
    }
  }

  for (const dragTarget of [handleEl, headerEl]) {
    if (!dragTarget) continue;
    dragTarget.addEventListener("touchstart", onDragStart, { passive: true });
    dragTarget.addEventListener("touchmove", onDragMove, { passive: false });
    dragTarget.addEventListener("touchend", onDragEnd);
    dragTarget.addEventListener("touchcancel", onDragEnd);
  }

  function refreshHebrew() {
    if (activeWord && !popover.hidden) {
      hebrewEl.textContent = formatHebrewWord(activeWord.hebrew, getShowCantillation());
    }
  }

  function refreshTranslation() {
    if (!activeWord || popover.hidden) return;
    const dl = bodyEl.querySelector(".pop-meta-grid");
    if (!dl) return;

    dl.querySelectorAll(".pop-sec-dt, .pop-sec-dd").forEach(el => el.remove());

    const secData = getSecondaryPopoverData(activeWord);
    if (secData) {
      const { dt, dd } = buildSecondaryRowNodes(secData);
      const bsbDd = dl.querySelector('dd[data-role="bsb-gloss"]');
      if (bsbDd && bsbDd.parentNode === dl) {
        bsbDd.after(dt, dd);
      } else {
        dl.prepend(dt, dd);
      }
    }

    if (!isMobileSheet() && activeAnchor) {
      positionPopover(activeAnchor);
    }
  }

  closeBtn.addEventListener("click", () => close(true));
  backdrop.addEventListener("click", () => close(false));
  window.addEventListener("resize", () => {
    if (!popover.hidden && activeAnchor) positionPopover(activeAnchor);
  });

  return {
    open,
    close,
    refreshHebrew,
    refreshTranslation,
    isOpen: () => !popover.hidden,
    getActiveId: () => activeWord?.id ?? null,
  };
}
