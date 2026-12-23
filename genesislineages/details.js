const format = new Intl.NumberFormat("en-US").format;
const number = value => Number.isFinite(value) ? format(value) : null;
const duration = value => Number.isFinite(value) ? `${format(value)} years` : null;

function definitions(list, rows) {
  list.replaceChildren();
  for (const [label, value] of rows) {
    if (!value) continue;
    const pair = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    pair.dataset.fact = label;
    term.textContent = label;
    definition.textContent = value;
    pair.append(term, definition);
    list.append(pair);
  }
  list.hidden = !list.childElementCount;
}

export function mountDetails(panel, chronology, onClose) {
  const content = panel.querySelector("#patriarch-details-content");
  const toggle = panel.querySelector("#patriarch-details-toggle");
  const toggleText = toggle.querySelector("span");
  const close = panel.querySelector("#patriarch-details-close");
  const name = panel.querySelector("#patriarch-name");
  const dates = panel.querySelector("#patriarch-dates");
  const lineage = panel.querySelector("#patriarch-lineage");
  const scripture = panel.querySelector("#patriarch-scripture");
  const reference = panel.querySelector("#patriarch-reference");
  const attribution = panel.querySelector("#patriarch-attribution");
  const quotation = panel.querySelector("#patriarch-quotation");
  let collapsedScroll = 0;

  function expand(open) {
    content.hidden = !open;
    toggleText.textContent = open ? "Collapse" : "Details";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Collapse details" : "Reopen details");
  }

  toggle.addEventListener("click", () => {
    const reopening = content.hidden;
    if (!reopening) collapsedScroll = content.scrollTop;
    expand(reopening);
    if (reopening) content.scrollTop = collapsedScroll;
    toggle.focus({ preventScroll: true });
  });
  close.addEventListener("click", onClose);

  return function show(person) {
    panel.hidden = !person;
    if (!person) return;
    const { birth, end } = person.years[chronology];
    name.textContent = person.name;
    definitions(dates, [
      ["Born", number(birth)],
      [person.endpoint_kind === "taken" ? "Taken" : "Died", number(end)],
      ["Lifespan", duration(person.lifespan)],
    ]);
    definitions(lineage, [
      ["Named son", person.descendant?.name],
      ["Age at son’s birth", duration(person.descendant?.age)],
      ["Years lived afterward", duration(person.descendant?.years_after)],
    ]);
    const passage = person.scripture?.quotation;
    const citation = person.scripture?.workbook_reference || person.scripture?.references?.join("; ");
    scripture.hidden = !passage && !citation;
    reference.textContent = citation || "Scripture";
    attribution.hidden = !passage;
    quotation.hidden = !passage;
    quotation.textContent = passage ?? "";
    expand(true);
    collapsedScroll = 0;
    content.scrollTop = 0;
  };
}
