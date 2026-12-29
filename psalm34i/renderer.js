import {
  endsWithMaqaf,
  formatHebrewWord,
  splitLeadingHebrewGrapheme,
} from "./hebrew.js";

const TRANSLATION_LABELS = {
  es: "Spanish (RV1909)",
  zh: "Chinese (CUV)",
  ar: "Arabic (SVD)",
  hi: "Hindi (IRV 2019)",
  pt: "Portuguese (Bíblia Livre)",
  fr: "French (LSG 1910)",
  ru: "Russian (Synodal)",
  ko: "Korean (1910)",
  de: "German (Luther 1912)",
  id: "Indonesian (AYT)",
  ja: "Japanese (Kougo-yaku)",
};

/**
 * Formats a concise `<Language> (<Abbreviation>)` label from the passage's
 * top-level `translations` registry for column headers and lexicon popovers.
 */
export function formatTranslationLabel(lang, translationsRegistry) {
  const meta = translationsRegistry?.[lang];
  if (meta?.short_label) return meta.short_label;
  if (TRANSLATION_LABELS[lang]) return TRANSLATION_LABELS[lang];
  return meta?.name || meta?.native_name || String(lang || "").toUpperCase();
}

/**
 * Sets the DOM content of a .he-word span, wrapping the leading Hebrew
 * grapheme (consonant + all combining marks) when it is the acrostic opening word.
 */
export function setHebrewWordContent(span, rawHebrew, isOpening, showCantillation) {
  const display = formatHebrewWord(rawHebrew, showCantillation);
  if (isOpening) {
    const { initial, rest } = splitLeadingHebrewGrapheme(display);
    if (initial) {
      const initSpan = document.createElement("span");
      initSpan.className = "acrostic-initial";
      initSpan.textContent = initial;
      span.replaceChildren(initSpan, document.createTextNode(rest));
      return;
    }
  }
  span.textContent = display;
}

/**
 * Builds the RTL Hebrew words container for a verse.
 * Does NOT insert a space after any word ending in maqaf (־).
 */
function buildHebrewCell(heWords, openingWordId, showCantillation) {
  const cell = document.createElement("div");
  cell.className = "hebrew-cell";
  cell.lang = "he";
  cell.dir = "rtl";

  for (let i = 0; i < heWords.length; i++) {
    const w = heWords[i];
    const isOpening = Boolean(openingWordId && w.id === openingWordId);
    const span = document.createElement("span");
    span.className = "word he-word";
    if (isOpening) span.classList.add("is-opening");
    if (w.is_divine_name) span.classList.add("is-divine");
    span.setAttribute("role", "button");
    span.setAttribute("tabindex", "0");
    span.dataset.heId = w.id;
    if (isOpening) span.dataset.opening = "true";

    setHebrewWordContent(span, w.hebrew, isOpening, showCantillation);
    cell.append(span);

    // Do not insert a space after a word ending with maqaf (־) or after the last word.
    if (i < heWords.length - 1 && !endsWithMaqaf(w.hebrew)) {
      cell.append(document.createTextNode(" "));
    }
  }
  return cell;
}

/**
 * Resolves the secondary parallel translation text, optional word-level spans,
 * and language attributes for a verse across all supported translations.
 */
export function resolveSecondaryTranslation(verse, langState, translationsRegistry) {
  const { lang, zhScript, zhDeity } = langState || {};
  if (!lang || lang === "off") return null;
  const tr = verse?.translations?.[lang];
  if (!tr) return null;

  if (lang === "zh") {
    const text = tr?.[zhScript]?.[zhDeity];
    if (!text) return null;
    const spans = tr?.spans?.[zhScript]?.[zhDeity] || null;
    return {
      text,
      spans,
      langAttr: zhScript === "hant" ? "zh-Hant" : "zh-Hans",
      dir: "ltr",
    };
  }
  if (!tr.text) return null;
  const dir = translationsRegistry?.[lang]?.dir || (lang === "ar" ? "rtl" : "ltr");
  return {
    text: tr.text,
    spans: tr.spans || null,
    langAttr: lang,
    dir,
  };
}

function applySecondaryElement(secEl, verse, langState, wordMap, translationsRegistry) {
  const resolved = resolveSecondaryTranslation(verse, langState, translationsRegistry);
  if (!resolved) {
    secEl.hidden = true;
    secEl.replaceChildren();
    secEl.removeAttribute("lang");
    secEl.removeAttribute("dir");
    return;
  }
  secEl.hidden = false;
  secEl.lang = resolved.langAttr;
  secEl.dir = resolved.dir;

  if (!Array.isArray(resolved.spans) || resolved.spans.length === 0) {
    secEl.textContent = resolved.text;
    return;
  }

  const openingWordId = secEl.dataset.openingId || null;
  const frag = document.createDocumentFragment();
  for (const s of resolved.spans) {
    if (!s.he_word_id) {
      frag.append(document.createTextNode(s.text));
      continue;
    }
    const span = document.createElement("span");
    span.className = "word sec-word";
    if (openingWordId && s.he_word_id === openingWordId) span.classList.add("is-opening");
    if (wordMap?.get(s.he_word_id)?.is_divine_name) span.classList.add("is-divine");
    span.setAttribute("role", "button");
    span.setAttribute("tabindex", "0");
    span.dataset.heId = s.he_word_id;
    span.textContent = s.text;
    frag.append(span);
  }
  secEl.replaceChildren(frag);
}

/**
 * Builds the LTR English words container for a verse, plus a secondary
 * parallel translation container beneath it for optional es/zh/ar display.
 * Renders punctuation (pnc) immediately after each .en-word span so it stays
 * attached without being included in the interactive word highlight.
 */
function buildEnglishCell(verse, openingWordId, langState, wordMap, translationsRegistry) {
  const enWords = verse.en_words || [];
  const cell = document.createElement("div");
  cell.className = "english-cell";
  cell.lang = "en";
  cell.dir = "ltr";

  const enPrimary = document.createElement("div");
  enPrimary.className = "en-primary";
  cell.append(enPrimary);

  let currentLine = document.createElement("span");
  currentLine.className = "en-line";
  enPrimary.append(currentLine);

  for (let i = 0; i < enWords.length; i++) {
    const ew = enWords[i];
    if (i > 0 && ew.line_break === "indent2") {
      currentLine = document.createElement("span");
      currentLine.className = "en-line is-indented";
      enPrimary.append(currentLine);
    } else if (i > 0) {
      currentLine.append(document.createTextNode(" "));
    }

    const span = document.createElement("span");
    span.className = "word en-word";
    if (openingWordId && ew.he_word_id === openingWordId) span.classList.add("is-opening");
    if (ew.is_divine_name) span.classList.add("is-divine");
    span.setAttribute("role", "button");
    span.setAttribute("tabindex", "0");
    span.dataset.heId = ew.he_word_id;
    span.textContent = ew.text;
    currentLine.append(span);

    if (ew.pnc) {
      const pncSpan = document.createElement("span");
      pncSpan.className = "pnc";
      pncSpan.textContent = ew.pnc;
      currentLine.append(pncSpan);
    }
  }

  const sec = document.createElement("div");
  sec.className = "secondary-translation";
  sec.dataset.heVerse = String(verse.he_verse);
  if (openingWordId) sec.dataset.openingId = openingWordId;
  applySecondaryElement(sec, verse, langState, wordMap, translationsRegistry);
  cell.append(sec);

  return cell;
}

/**
 * Resolves a string or localized dictionary ({ en, es, zh-Hans, ... }) for uiLang
 * with automatic fallback to "en".
 */
export function resolveLocalizedText(value, uiLang) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    return value[uiLang] ?? value.en ?? "";
  }
  return "";
}

/**
 * Looks up a reusable UI string from data/i18n.json with "en" fallback.
 */
export function tUi(i18n, uiLang, key) {
  const langs = i18n?.languages || {};
  return langs[uiLang]?.[key] ?? langs.en?.[key] ?? "";
}

/**
 * Applies lang & dir attributes to a localized reading-frame element.
 */
function applyFrameLangDir(el, uiLang, uiDir) {
  if (!el) return;
  el.lang = uiLang || "en";
  el.dir = uiDir || "ltr";
}

/**
 * Applies the combined Highlights ON/OFF state to #acrostic-app so all
 * configured visual highlight layers toggle cleanly in-place.
 */
export function applyHighlightsState(config, appEl, enabled) {
  const hl = config.highlights || {};
  appEl.dataset.highlights = enabled ? "on" : "off";
  appEl.dataset.hlInitial = String(Boolean(enabled && hl.acrostic_initial));
  appEl.dataset.hlOpening = String(Boolean(enabled && hl.opening_word_pair));
  appEl.dataset.hlDivine = String(Boolean(enabled && hl.divine_name));
  appEl.dataset.hlPattern = String(Boolean(enabled && (hl.structural_patterns || []).length > 0));
}

/**
 * Renders the compact, non-sticky color key above the acrostic grid.
 */
export function renderColorKey(config, containerEl, i18n, uiLang = "en", uiDir = "ltr") {
  const hl = config.highlights || {};
  const items = [];

  if (hl.acrostic_initial) {
    items.push({
      label: tUi(i18n, uiLang, "legend_initial") || hl.acrostic_initial.label,
      colorVar: "var(--hl-initial)",
    });
  }
  if (hl.opening_word_pair) {
    items.push({
      label: tUi(i18n, uiLang, "legend_opening") || hl.opening_word_pair.label,
      colorVar: "var(--hl-opening)",
    });
  }
  if (hl.divine_name) {
    items.push({
      label: tUi(i18n, uiLang, "legend_yahweh") || hl.divine_name.label,
      colorVar: "var(--hl-divine)",
    });
  }
  for (const pat of hl.structural_patterns || []) {
    items.push({ label: pat.label, colorVar: "var(--hl-pattern)", keepLtr: true });
  }

  if (items.length === 0) {
    containerEl.hidden = true;
    return;
  }

  applyFrameLangDir(containerEl, uiLang, uiDir);
  const frag = document.createDocumentFragment();
  for (const item of items) {
    const span = document.createElement("span");
    span.className = "color-key-item";
    const dot = document.createElement("span");
    dot.className = "color-key-dot";
    dot.style.setProperty("--key-color", item.colorVar);
    dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    if (item.keepLtr) label.dir = "ltr";
    label.textContent = item.label;
    span.append(dot, label);
    frag.append(span);
  }
  containerEl.replaceChildren(frag);
  containerEl.hidden = false;
}

/**
 * Renders optional config.structural_notes below the acrostic verses.
 */
export function renderStructuralNotes(config, containerEl, uiLang = "en", uiDir = "ltr") {
  const notes = config.structural_notes || [];
  if (notes.length === 0) {
    containerEl.hidden = true;
    return;
  }

  applyFrameLangDir(containerEl, uiLang, uiDir);
  const frag = document.createDocumentFragment();
  for (const note of notes) {
    const card = document.createElement("article");
    card.className = "structural-note-card";
    applyFrameLangDir(card, uiLang, uiDir);
    const titleText = resolveLocalizedText(note.title, uiLang);
    const bodyText = resolveLocalizedText(note.body, uiLang);
    if (titleText) {
      const h2 = document.createElement("h2");
      h2.textContent = titleText;
      card.append(h2);
    }
    if (bodyText) {
      const p = document.createElement("p");
      p.textContent = bodyText;
      card.append(p);
    }
    frag.append(card);
  }
  containerEl.replaceChildren(frag);
  containerEl.hidden = false;
}

/**
 * Renders the superscription band (he_verse with is_superscription: true)
 * above the acrostic grid, with full hover/click word interactivity.
 */
export function renderSuperscription(
  verses,
  containerEl,
  showCantillation,
  langState,
  wordMap,
  translationsRegistry,
  i18n,
  uiLang = "en",
  uiDir = "ltr"
) {
  const supVerses = verses.filter(v => v.is_superscription);
  if (supVerses.length === 0) {
    containerEl.hidden = true;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const v of supVerses) {
    const labelRow = document.createElement("div");
    labelRow.className = "superscription-label";
    const title = document.createElement("span");
    title.className = "superscription-title";
    applyFrameLangDir(title, uiLang, uiDir);
    title.textContent = tUi(i18n, uiLang, "superscription") || "SUPERSCRIPTION";
    labelRow.append(title);

    if (v.he_verse === 1 && v.en_verse == null) {
      const offset = document.createElement("span");
      offset.className = "superscription-offset";
      offset.dir = "ltr";
      const sep = document.createElement("span");
      sep.className = "col-head-sep";
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = " · ";
      offset.append(sep, document.createTextNode("Heb v.1"));
      labelRow.append(offset);
    }

    const grid = document.createElement("div");
    grid.className = "superscription-grid";
    grid.append(
      buildHebrewCell(v.he_words, null, showCantillation),
      buildEnglishCell(v, null, langState, wordMap, translationsRegistry)
    );
    frag.append(labelRow, grid);
  }

  containerEl.replaceChildren(frag);
  containerEl.hidden = false;
}

/**
 * Renders all acrostic units (verses, omitted rows, extra rows) into #acrostic-list.
 */
export function renderAcrosticList(
  passage,
  config,
  listEl,
  showCantillation,
  langState,
  wordMap,
  i18n,
  uiLang = "en",
  uiDir = "ltr"
) {
  const verseByHe = new Map(passage.verses.map(v => [v.he_verse, v]));
  const patternVerses = new Set(
    (config.highlights?.structural_patterns || []).flatMap(p => p.he_verses || [])
  );

  const frag = document.createDocumentFragment();

  for (let unitIndex = 0; unitIndex < config.acrostic.units.length; unitIndex++) {
    const unit = config.acrostic.units[unitIndex];
    const li = document.createElement("li");
    li.className = "acrostic-row";
    li.dataset.unitIndex = String(unitIndex);
    if (unit.status === "omitted") li.classList.add("acrostic-row--omitted", "is-omitted");
    if (unit.status === "extra") li.classList.add("is-extra");
    if (unit.he_verse != null && patternVerses.has(unit.he_verse)) {
      li.classList.add("is-pattern");
    }

    // Column 1: Hebrew alphabet letter + metadata
    const letterCell = document.createElement("div");
    letterCell.className = "letter-cell";

    const glyph = document.createElement("span");
    glyph.className = "letter-glyph";
    glyph.lang = "he";
    glyph.dir = "rtl";
    glyph.textContent = unit.letter;

    const name = document.createElement("span");
    name.className = "letter-name";
    name.textContent = unit.name;

    letterCell.append(glyph, name);

    if (unit.status === "omitted") {
      const chip = document.createElement("span");
      chip.className = "status-chip";
      chip.dataset.badgeKey = "badge_omitted";
      applyFrameLangDir(chip, uiLang, uiDir);
      chip.textContent = tUi(i18n, uiLang, "badge_omitted") || "OMITTED";
      letterCell.append(chip);
      li.append(letterCell);

      const note = document.createElement("p");
      note.className = "omitted-note";
      note.dataset.unitIndex = String(unitIndex);
      applyFrameLangDir(note, uiLang, uiDir);
      note.textContent =
        resolveLocalizedText(unit.note, uiLang) || `Letter ${unit.name} is omitted in this acrostic.`;
      li.append(note);
      frag.append(li);
      continue;
    }

    const verse = verseByHe.get(unit.he_verse);
    if (!verse) continue;

    const vBadge = document.createElement("span");
    vBadge.className = "verse-badge";
    vBadge.textContent = `v.${verse.en_verse ?? verse.he_verse}`;
    if (verse.en_verse != null && verse.en_verse !== verse.he_verse) {
      vBadge.title = `English v.${verse.en_verse} · Hebrew v.${verse.he_verse}`;
    }
    letterCell.append(vBadge);

    if (unit.status === "extra") {
      const chip = document.createElement("span");
      chip.className = "status-chip";
      chip.dataset.badgeKey = "badge_extra";
      applyFrameLangDir(chip, uiLang, uiDir);
      chip.textContent = tUi(i18n, uiLang, "badge_extra") || "EXTRA";
      letterCell.append(chip);
    }

    const openingId = unit.opening_he_word_id || verse.he_words[0]?.id || null;
    const heCell = buildHebrewCell(verse.he_words, openingId, showCantillation);
    const enCell = buildEnglishCell(verse, openingId, langState, wordMap, passage.translations);

    li.append(letterCell, heCell, enCell);

    if (unit.note) {
      const note = document.createElement("p");
      note.className = "unit-note";
      note.dataset.unitIndex = String(unitIndex);
      applyFrameLangDir(note, uiLang, uiDir);
      note.textContent = resolveLocalizedText(unit.note, uiLang);
      li.append(note);
    }

    frag.append(li);
  }

  listEl.replaceChildren(frag);
}

/**
 * Updates all localized reading-frame strings (intro, superscription label,
 * color key, omitted/extra badges & notes, structural notes) in-place.
 */
export function updateReadingFrameI18nInDom({ config, i18n, uiLang, uiDir }) {
  const introEl = document.getElementById("page-subtitle");
  if (introEl) {
    applyFrameLangDir(introEl, uiLang, uiDir);
    introEl.textContent = tUi(i18n, uiLang, "intro") || introEl.textContent;
  }

  for (const supTitle of document.querySelectorAll(".superscription-title")) {
    applyFrameLangDir(supTitle, uiLang, uiDir);
    supTitle.textContent = tUi(i18n, uiLang, "superscription") || "SUPERSCRIPTION";
  }

  renderColorKey(config, document.getElementById("color-key"), i18n, uiLang, uiDir);

  for (const chip of document.querySelectorAll(".status-chip[data-badge-key]")) {
    applyFrameLangDir(chip, uiLang, uiDir);
    const key = chip.dataset.badgeKey;
    chip.textContent = tUi(i18n, uiLang, key) || chip.textContent;
  }

  for (const noteEl of document.querySelectorAll(".omitted-note[data-unit-index], .unit-note[data-unit-index]")) {
    const unit = config.acrostic?.units?.[Number(noteEl.dataset.unitIndex)];
    if (!unit?.note) continue;
    applyFrameLangDir(noteEl, uiLang, uiDir);
    noteEl.textContent = resolveLocalizedText(unit.note, uiLang);
  }

  renderStructuralNotes(config, document.getElementById("structural-notes"), uiLang, uiDir);
}

/**
 * Updates displayed Hebrew text across all rendered .he-word spans when the
 * user toggles cantillation marks, preserving acrostic initial spans and selection.
 */
export function updateCantillationInDom(rootEl, wordMap, showCantillation) {
  const spans = rootEl.querySelectorAll(".he-word[data-he-id]");
  for (const span of spans) {
    const word = wordMap.get(span.dataset.heId);
    if (!word) continue;
    setHebrewWordContent(span, word.hebrew, span.dataset.opening === "true", showCantillation);
  }
}

/**
 * Updates the desktop English/Translation column header and mobile-only
 * version caption to display the active 2nd-language version label.
 */
export function updateTranslationHeaderInDom(langState, translationsRegistry) {
  const colHeadEn = document.getElementById("col-head-en");
  const mobileCaption = document.getElementById("mobile-version-caption");
  const lang = langState?.lang;
  const isActive = Boolean(lang && lang !== "off");

  if (!isActive) {
    if (colHeadEn) colHeadEn.textContent = "English (BSB)";
    if (mobileCaption) {
      mobileCaption.hidden = true;
      mobileCaption.replaceChildren();
    }
    return;
  }

  const label = formatTranslationLabel(lang, translationsRegistry);

  if (colHeadEn) {
    const sep = document.createElement("span");
    sep.className = "col-head-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = " · ";
    const sec = document.createElement("span");
    sec.className = "col-head-sec";
    sec.textContent = label;
    colHeadEn.replaceChildren(document.createTextNode("English (BSB)"), sep, sec);
  }

  if (mobileCaption) {
    const sep = document.createElement("span");
    sep.className = "col-head-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = " · ";
    const sec = document.createElement("span");
    sec.className = "col-head-sec";
    sec.textContent = label;
    mobileCaption.replaceChildren(document.createTextNode("BSB"), sep, sec);
    mobileCaption.hidden = false;
  }
}

/**
 * Updates all rendered .secondary-translation containers in-place when the
 * user switches second language or Chinese script/deity options.
 */
export function updateSecondaryTranslationsInDom(rootEl, verseByHe, langState, wordMap, translationsRegistry) {
  const nodes = rootEl.querySelectorAll(".secondary-translation[data-he-verse]");
  for (const el of nodes) {
    const verse = verseByHe.get(Number(el.dataset.heVerse));
    if (!verse) continue;
    applySecondaryElement(el, verse, langState, wordMap, translationsRegistry);
  }
}

/**
 * Populates the Attributions dialog's translations list dynamically from
 * passage.json's top-level `translations` registry.
 */
export function renderAttributionsList(translationsRegistry, listEl) {
  const frag = document.createDocumentFragment();
  const entries = Object.values(translationsRegistry || {});
  for (const meta of entries) {
    const li = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = `${meta.name} (${meta.native_name}): `;
    li.append(strong, document.createTextNode(meta.attribution || meta.license || ""));
    frag.append(li);
  }
  listEl.replaceChildren(frag);
}
