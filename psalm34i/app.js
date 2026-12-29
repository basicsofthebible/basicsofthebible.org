import { connectInteractions } from "./interactions.js";
import { createLexiconPopover } from "./popover.js";
import {
  applyHighlightsState,
  renderAcrosticList,
  renderAttributionsList,
  renderColorKey,
  renderStructuralNotes,
  renderSuperscription,
  updateCantillationInDom,
  updateReadingFrameI18nInDom,
  updateSecondaryTranslationsInDom,
  updateTranslationHeaderInDom,
} from "./renderer.js";

const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const aboutButton = document.getElementById("about-button");
const aboutDialog = document.getElementById("about-dialog");
const aboutContent = aboutDialog.querySelector(".about-content");
const attributionsButton = document.getElementById("attributions-button");
const attributionsDialog = document.getElementById("attributions-dialog");
const attributionsContent = attributionsDialog.querySelector(".about-content");
const openAttrFromAbout = document.getElementById("open-attributions-from-about");

const THEME_STORAGE_KEY = "bb_acrostic_theme";
const HIGHLIGHTS_STORAGE_KEY = "bb_acrostic_highlights";
const LANG_STORAGE_KEY = "bb_acrostic_lang";
const ZH_SCRIPT_KEY = "bb_acrostic_zh_script";
const ZH_DEITY_KEY = "bb_acrostic_zh_deity";

let activePassageId = "acrostic";

function trackEvent(name, params = {}) {
  if (typeof window.gtag !== "function") return;
  try {
    window.gtag("event", name, { passage: activePassageId, ...params });
  } catch {}
}

document.addEventListener("click", event => {
  const link = event.target?.closest?.("a[href]");
  if (!link) return;
  const href = link.getAttribute("href") || "";
  if (!href || href.startsWith("#")) return;
  const target = link.id || link.className.trim().split(/\s+/)[0] || href;
  trackEvent("acrostic_outbound_click", { target });
});

function setThemeControl() {
  const dark = root.dataset.theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  themeToggle.dataset.dark = String(dark);
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.content = getComputedStyle(document.querySelector(".site-header")).backgroundColor;
  }
}

setThemeControl();
themeToggle.hidden = false;
themeToggle.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem(THEME_STORAGE_KEY, root.dataset.theme); } catch {}
  setThemeControl();
  trackEvent("acrostic_toggle", { feature: "theme", state: root.dataset.theme });
});

aboutButton.addEventListener("click", () => {
  aboutDialog.showModal();
  aboutContent.scrollTop = 0;
});
aboutDialog.addEventListener("keydown", event => {
  if (event.key === "Escape") event.stopPropagation();
});
aboutDialog.addEventListener("close", () => aboutButton.focus({ preventScroll: true }));
aboutButton.hidden = false;

let attributionsOpener = attributionsButton;
function openAttributions(opener) {
  attributionsOpener = opener || attributionsButton;
  attributionsDialog.showModal();
  attributionsContent.scrollTop = 0;
}
attributionsButton.addEventListener("click", () => openAttributions(attributionsButton));
openAttrFromAbout.addEventListener("click", () => {
  aboutDialog.close();
  openAttributions(aboutButton);
});
attributionsDialog.addEventListener("keydown", event => {
  if (event.key === "Escape") event.stopPropagation();
});
attributionsDialog.addEventListener("close", () => {
  attributionsOpener?.focus?.({ preventScroll: true });
});

document.getElementById("footer-year").textContent = new Date().getFullYear();

async function init() {
  const statusEl = document.getElementById("load-status");
  const appEl = document.getElementById("acrostic-app");
  const controlsBar = document.getElementById("controls-bar");

  try {
    const fetchOpts = { cache: "no-cache" };
    const [passageRes, configRes, i18nRes] = await Promise.all([
      fetch("./data/passage.json", fetchOpts),
      fetch("./data/acrostic-config.json", fetchOpts),
      fetch("./data/i18n.json", fetchOpts),
    ]);
    if (!passageRes.ok) throw new Error(`passage.json returned HTTP ${passageRes.status}`);
    if (!configRes.ok) throw new Error(`acrostic-config.json returned HTTP ${configRes.status}`);
    if (!i18nRes.ok) throw new Error(`i18n.json returned HTTP ${i18nRes.status}`);

    const [passage, config, i18n] = await Promise.all([
      passageRes.json(),
      configRes.json(),
      i18nRes.json(),
    ]);

    const title = config.title || "Hebrew Acrostic";
    activePassageId =
      String(config.id || "").replace(/i$/, "") ||
      (passage.metadata?.book_name
        ? `${passage.metadata.book_name.toLowerCase()}${passage.metadata.chapter ?? ""}`
        : "acrostic");
    document.title = `${title} Interactive · Basics of the Bible`;
    document.getElementById("page-title").textContent = title;
    const projectLink = document.getElementById("project-link");
    if (projectLink) {
      if (config.project_url) projectLink.href = config.project_url;
      projectLink.setAttribute("aria-label", `${title} project page`);
    }

    // Build fast lookup maps
    const wordMap = new Map();
    const wordToVerse = new Map();
    const verseByHe = new Map();
    for (const verse of passage.verses) {
      verseByHe.set(verse.he_verse, verse);
      for (const word of verse.he_words || []) {
        wordMap.set(word.id, word);
        wordToVerse.set(word.id, verse);
      }
    }

    // Dynamic Attributions dialog from passage.translations registry
    renderAttributionsList(passage.translations, document.getElementById("attributions-translations"));

    // Second language selector & Chinese glyph toggle state
    const availableExtraLangs = Object.values(passage.translations || {}).filter(t => t.id !== "en");
    const extraCount = availableExtraLangs.length;

    // Populate About dialog & footer source summary dynamically from config + passage.translations
    const aboutHeading = document.getElementById("about-heading");
    if (aboutHeading) aboutHeading.textContent = `About ${title} Interactive`;

    const aboutSummary = document.getElementById("about-summary");
    if (aboutSummary && config.about?.summary) {
      const strong = document.createElement("strong");
      strong.textContent = `${title} Interactive`;
      aboutSummary.replaceChildren(strong, document.createTextNode(` ${config.about.summary}`));
    }

    const aboutPatternHeading = document.getElementById("about-pattern-heading");
    const aboutPatternNote = document.getElementById("about-pattern-note");
    if (aboutPatternHeading && aboutPatternNote) {
      if (config.about?.pattern_note) {
        aboutPatternNote.textContent = config.about.pattern_note;
        aboutPatternHeading.hidden = false;
        aboutPatternNote.hidden = false;
      } else {
        aboutPatternHeading.hidden = true;
        aboutPatternNote.hidden = true;
      }
    }

    const aboutLangHint = document.getElementById("about-lang-hint");
    if (aboutLangHint) {
      aboutLangHint.textContent = extraCount > 0
        ? `Use the toolbar to toggle visual highlight layers, display an optional parallel translation (${extraCount} available), or switch between vowels-only Hebrew (default) and full cantillation marks.`
        : "Use the toolbar to toggle visual highlight layers or switch between vowels-only Hebrew (default) and full cantillation marks.";
    }

    const staticChartItem = document.getElementById("about-static-chart-item");
    const staticChartLink = document.getElementById("about-static-chart-link");
    if (staticChartItem && staticChartLink) {
      if (config.about?.static_chart_url) {
        staticChartLink.href = config.about.static_chart_url;
        staticChartLink.textContent = config.about.static_chart_label || `${title} static chart & PDF`;
        staticChartItem.hidden = false;
      } else {
        staticChartItem.hidden = true;
      }
    }

    const footerSources = document.getElementById("footer-sources");
    if (footerSources) {
      footerSources.textContent = extraCount > 0
        ? `WLC · BSB · STEPBible TAHOT & TBESH (CC BY 4.0) · ${extraCount} Parallel Translation${extraCount === 1 ? "" : "s"} — see Attributions`
        : "WLC · BSB · STEPBible TAHOT & TBESH (CC BY 4.0) — see Attributions";
    }
    const langSelect = document.getElementById("lang-select");
    const langControls = document.getElementById("lang-controls");
    const zhToggles = document.getElementById("zh-toggles");
    const zhScriptBtn = document.getElementById("zh-script-toggle");
    const zhDeityBtn = document.getElementById("zh-deity-toggle");

    const validLangIds = new Set(["off", ...availableExtraLangs.map(t => t.id)]);
    for (const meta of availableExtraLangs) {
      const opt = document.createElement("option");
      opt.value = meta.id;
      opt.textContent = meta.native_name;
      langSelect.append(opt);
    }
    if (availableExtraLangs.length === 0) langControls.hidden = true;

    const readStored = (k, fallback) => {
      try { return localStorage.getItem(k) || fallback; } catch { return fallback; }
    };
    const storedLang = readStored(LANG_STORAGE_KEY, "off");
    const langState = {
      lang: validLangIds.has(storedLang) ? storedLang : "off",
      zhScript: readStored(ZH_SCRIPT_KEY, "hans") === "hant" ? "hant" : "hans",
      zhDeity: readStored(ZH_DEITY_KEY, "shen") === "shangdi" ? "shangdi" : "shen",
    };

    function getUiLang() {
      if (langState.lang === "off") return "en";
      if (langState.lang === "zh") return langState.zhScript === "hant" ? "zh-Hant" : "zh-Hans";
      return i18n?.languages?.[langState.lang] ? langState.lang : "en";
    }

    function getUiDir() {
      if (langState.lang === "off") return "ltr";
      return passage.translations?.[langState.lang]?.dir || "ltr";
    }

    function syncLangControls() {
      langSelect.value = langState.lang;
      const isZh = langState.lang === "zh";
      zhToggles.hidden = !isZh;

      const isHant = langState.zhScript === "hant";
      zhScriptBtn.textContent = isHant ? "繁" : "简";
      zhScriptBtn.setAttribute("aria-pressed", String(isHant));
      zhScriptBtn.setAttribute(
        "aria-label",
        isHant ? "Switch to Simplified Chinese (简)" : "Switch to Traditional Chinese (繁)"
      );

      const isShangdi = langState.zhDeity === "shangdi";
      zhDeityBtn.textContent = isShangdi ? "上帝" : "神";
      zhDeityBtn.setAttribute("aria-pressed", String(isShangdi));
      zhDeityBtn.setAttribute(
        "aria-label",
        isShangdi ? "Switch deity term to 神" : "Switch deity term to 上帝"
      );
    }
    syncLangControls();

    let highlightsEnabled = readStored(HIGHLIGHTS_STORAGE_KEY, "on") !== "off";
    const highlightsToggle = document.getElementById("highlights-toggle");
    highlightsToggle.setAttribute("aria-pressed", String(highlightsEnabled));
    applyHighlightsState(config, appEl, highlightsEnabled);

    let showCantillation = Boolean(config.hebrew_display?.default_cantillation);
    const cantToggle = document.getElementById("cantillation-toggle");
    cantToggle.setAttribute("aria-pressed", String(showCantillation));

    const initialUiLang = getUiLang();
    const initialUiDir = getUiDir();
    renderColorKey(config, document.getElementById("color-key"), i18n, initialUiLang, initialUiDir);
    renderSuperscription(
      passage.verses,
      document.getElementById("superscription"),
      showCantillation,
      langState,
      wordMap,
      passage.translations,
      i18n,
      initialUiLang,
      initialUiDir
    );
    renderAcrosticList(
      passage,
      config,
      document.getElementById("acrostic-list"),
      showCantillation,
      langState,
      wordMap,
      i18n,
      initialUiLang,
      initialUiDir
    );
    renderStructuralNotes(config, document.getElementById("structural-notes"), initialUiLang, initialUiDir);
    updateTranslationHeaderInDom(langState, passage.translations);
    updateReadingFrameI18nInDom({ config, i18n, uiLang: initialUiLang, uiDir: initialUiDir });

    let interactionApi = null;
    const popover = createLexiconPopover({
      lexicon: passage.lexicon || {},
      wordToVerse,
      translationsRegistry: passage.translations || {},
      getShowCantillation: () => showCantillation,
      getLangState: () => langState,
      onClose: () => interactionApi?.clearPin(),
    });
    const origPopoverOpen = popover.open.bind(popover);
    popover.open = (...args) => {
      trackEvent("acrostic_word_popover", { lang: getUiLang() });
      return origPopoverOpen(...args);
    };

    interactionApi = connectInteractions({
      container: appEl,
      wordMap,
      popover,
    });

    highlightsToggle.addEventListener("click", () => {
      highlightsEnabled = !highlightsEnabled;
      highlightsToggle.setAttribute("aria-pressed", String(highlightsEnabled));
      try { localStorage.setItem(HIGHLIGHTS_STORAGE_KEY, highlightsEnabled ? "on" : "off"); } catch {}
      applyHighlightsState(config, appEl, highlightsEnabled);
      trackEvent("acrostic_toggle", { feature: "highlights", state: highlightsEnabled ? "on" : "off" });
    });

    function onLanguageStateChange() {
      syncLangControls();
      updateSecondaryTranslationsInDom(appEl, verseByHe, langState, wordMap, passage.translations);
      updateTranslationHeaderInDom(langState, passage.translations);
      updateReadingFrameI18nInDom({ config, i18n, uiLang: getUiLang(), uiDir: getUiDir() });
      popover.refreshTranslation();
    }

    langSelect.addEventListener("change", () => {
      langState.lang = validLangIds.has(langSelect.value) ? langSelect.value : "off";
      try { localStorage.setItem(LANG_STORAGE_KEY, langState.lang); } catch {}
      onLanguageStateChange();
      trackEvent("acrostic_language_change", { lang: getUiLang() });
    });

    zhScriptBtn.addEventListener("click", () => {
      langState.zhScript = langState.zhScript === "hans" ? "hant" : "hans";
      try { localStorage.setItem(ZH_SCRIPT_KEY, langState.zhScript); } catch {}
      onLanguageStateChange();
      trackEvent("acrostic_language_change", { lang: getUiLang() });
    });

    zhDeityBtn.addEventListener("click", () => {
      langState.zhDeity = langState.zhDeity === "shen" ? "shangdi" : "shen";
      try { localStorage.setItem(ZH_DEITY_KEY, langState.zhDeity); } catch {}
      onLanguageStateChange();
      trackEvent("acrostic_toggle", { feature: "zh_deity", state: langState.zhDeity });
    });

    cantToggle.addEventListener("click", () => {
      showCantillation = !showCantillation;
      cantToggle.setAttribute("aria-pressed", String(showCantillation));
      updateCantillationInDom(appEl, wordMap, showCantillation);
      popover.refreshHebrew();
      trackEvent("acrostic_toggle", { feature: "cantillation", state: showCantillation ? "on" : "off" });
    });

    controlsBar.hidden = false;
    appEl.hidden = false;
    statusEl.hidden = true;
  } catch (error) {
    appEl.hidden = true;
    controlsBar.hidden = true;
    statusEl.textContent =
      "Could not load the passage data. Serve this folder over HTTP and verify that data/passage.json and data/acrostic-config.json are present.";
    console.error(error);
  }
}

init();
