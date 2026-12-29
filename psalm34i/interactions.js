/**
 * Bidirectional hover/focus word alignment, compact interlinear tooltip
 * (transliteration + literal STEPBible TAHOT gloss), and click/tap pinning
 * into the TBESH lexicon popover.
 */
export function connectInteractions({ container, wordMap, popover }) {
  const tooltip = document.getElementById("word-tooltip");
  const tooltipTranslit = document.getElementById("tooltip-translit");
  const tooltipGloss = document.getElementById("tooltip-gloss");

  let linkedId = null;
  let pinnedId = null;
  let lastPointerType = "mouse";

  function getMatchingWords(heId) {
    if (!heId) return [];
    return container.querySelectorAll(`.word[data-he-id="${CSS.escape(heId)}"]`);
  }

  function setLinked(heId) {
    if (linkedId === heId) return;
    if (linkedId) {
      for (const el of getMatchingWords(linkedId)) el.classList.remove("is-linked");
    }
    linkedId = heId || null;
    if (linkedId) {
      for (const el of getMatchingWords(linkedId)) el.classList.add("is-linked");
    }
  }

  function setPinned(heId) {
    if (pinnedId) {
      for (const el of getMatchingWords(pinnedId)) el.classList.remove("is-pinned");
    }
    pinnedId = heId || null;
    if (pinnedId) {
      for (const el of getMatchingWords(pinnedId)) el.classList.add("is-pinned");
    }
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  function showTooltip(heId, targetEl) {
    const word = wordMap.get(heId);
    if (!word) return;

    tooltipTranslit.textContent = word.transliteration || "";
    tooltipGloss.textContent = word.gloss || word.bsb_gloss || "";
    tooltip.hidden = false;

    const rect = targetEl.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    const pad = 10;

    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tipRect.width - pad));

    let top = rect.top - tipRect.height - 8;
    if (top < pad) top = rect.bottom + 8;

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }

  function activateWord(targetEl) {
    const heId = targetEl.dataset.heId;
    const word = wordMap.get(heId);
    if (!word) return;

    hideTooltip();

    if (pinnedId === heId && popover.isOpen()) {
      popover.close(false);
      return;
    }

    setLinked(null);
    setPinned(heId);
    popover.open(word, targetEl);
  }

  // Track pointer type so touch taps never leave a lingering hover tooltip.
  container.addEventListener("pointerdown", event => {
    lastPointerType = event.pointerType || "mouse";
    if (lastPointerType !== "mouse") {
      hideTooltip();
      setLinked(null);
    }
  });

  container.addEventListener("pointerover", event => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    lastPointerType = "mouse";
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    setLinked(wordEl.dataset.heId);
    if (!popover.isOpen()) showTooltip(wordEl.dataset.heId, wordEl);
  });

  container.addEventListener("pointerout", event => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    const nextEl = event.relatedTarget?.closest?.(".word[data-he-id]");
    if (nextEl && nextEl.dataset.heId === wordEl.dataset.heId) return;
    setLinked(null);
    hideTooltip();
  });

  container.addEventListener("focusin", event => {
    if (lastPointerType !== "mouse") return;
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    setLinked(wordEl.dataset.heId);
    if (!popover.isOpen()) showTooltip(wordEl.dataset.heId, wordEl);
  });

  container.addEventListener("focusout", event => {
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    setLinked(null);
    hideTooltip();
  });

  container.addEventListener("click", event => {
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    activateWord(wordEl);
  });

  container.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const wordEl = event.target.closest(".word[data-he-id]");
    if (!wordEl) return;
    event.preventDefault();
    lastPointerType = "mouse";
    activateWord(wordEl);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Tab") {
      lastPointerType = "mouse";
    } else if (event.key === "Escape" && popover.isOpen()) {
      popover.close(true);
    }
  });

  window.addEventListener("scroll", hideTooltip, { passive: true });

  return {
    clearPin: () => setPinned(null),
  };
}
