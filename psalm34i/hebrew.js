/**
 * Hebrew text utilities: cantillation stripping, grapheme-safe acrostic initial
 * extraction, and safe TBESH definition formatting.
 */

// Hebrew cantillation marks (te'amim): U+0591 through U+05AF.
// Preserves niqqud (U+05B0–U+05C7), consonants (U+05D0–U+05EA), maqaf (U+05BE), and sof pasuq (U+05C3).
const CANTILLATION_RE = /[\u0591-\u05AF]/g;

// Leading Hebrew base consonant plus ALL immediately following combining marks
// (cantillation, niqqud, dagesh, shin/sin dots, rafe, etc. in U+0591–U+05C7).
const LEADING_HEBREW_GRAPHEME_RE = /^([\u05D0-\u05EA][\u0591-\u05C7]*)([\s\S]*)$/;

/**
 * Removes Hebrew cantillation marks while preserving vowel points (niqqud),
 * dagesh, shin/sin dots, and punctuation.
 * @param {string} text
 * @returns {string}
 */
export function stripCantillation(text) {
  return String(text ?? "").replace(CANTILLATION_RE, "");
}

/**
 * Formats a Hebrew word according to the current cantillation preference.
 * @param {string} rawHebrew
 * @param {boolean} showCantillation
 * @returns {string}
 */
export function formatHebrewWord(rawHebrew, showCantillation) {
  return showCantillation ? String(rawHebrew ?? "") : stripCantillation(rawHebrew);
}

/**
 * Splits a Hebrew word into its leading consonant + all attached combining marks
 * (initial) and the remainder of the word (rest), so diacritics never detach.
 * @param {string} text
 * @returns {{ initial: string, rest: string }}
 */
export function splitLeadingHebrewGrapheme(text) {
  const str = String(text ?? "");
  const match = LEADING_HEBREW_GRAPHEME_RE.exec(str);
  if (!match) return { initial: "", rest: str };
  return { initial: match[1], rest: match[2] };
}

/**
 * Returns true if the Hebrew word ends with a maqaf (־, U+05BE).
 * @param {string} text
 * @returns {boolean}
 */
export function endsWithMaqaf(text) {
  return String(text ?? "").endsWith("\u05BE");
}

/**
 * Safely converts TBESH definition strings (which contain simple <br>, <BR>,
 * <i>, and <b> tags) into DOM nodes without assigning untrusted raw HTML.
 * @param {string} rawDefinition
 * @returns {DocumentFragment}
 */
export function renderSafeTbeshDefinition(rawDefinition) {
  const fragment = document.createDocumentFragment();
  if (!rawDefinition) return fragment;

  const lines = String(rawDefinition).split(/<br\s*\/?>/i);
  const inlineTokenRe = /<(i|b)>([\s\S]*?)<\/\1>/gi;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const p = document.createElement("p");
    let lastIndex = 0;
    inlineTokenRe.lastIndex = 0;
    let match;

    while ((match = inlineTokenRe.exec(trimmed)) !== null) {
      if (match.index > lastIndex) {
        p.append(document.createTextNode(trimmed.slice(lastIndex, match.index)));
      }
      const tag = match[1].toLowerCase() === "i" ? "em" : "strong";
      const el = document.createElement(tag);
      el.textContent = match[2];
      p.append(el);
      lastIndex = inlineTokenRe.lastIndex;
    }

    if (lastIndex < trimmed.length) {
      p.append(document.createTextNode(trimmed.slice(lastIndex)));
    }
    fragment.append(p);
  }

  return fragment;
}
