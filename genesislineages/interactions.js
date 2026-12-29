import { labelSelectedBubble } from "./bubble-labels.js";
import { mountDetails } from "./details.js";

const format = new Intl.NumberFormat("en-US").format;
const years = value => Number.isFinite(value) ? `${format(value)} years` : null;
const elapsedYears = value => Number.isFinite(value) ? `${format(value)} after Adam` : null;
const SVG = "http://www.w3.org/2000/svg";

function facts(person, view, chronology) {
  const { birth, end } = person.years[chronology];
  const lifespan = ["Lifespan", years(person.lifespan)];
  const sonAge = ["Age at son’s birth", years(person.descendant?.age)];
  const afterward = ["Years lived afterward", years(person.descendant?.years_after)];
  if (view === "trend") return [lifespan];
  const entries = view === "timeline" ? [
    ["Born", elapsedYears(birth)],
    [person.endpoint_kind === "taken" ? "Taken" : "Died", elapsedYears(end)],
    lifespan, sonAge, ["Named son", person.descendant?.name],
  ] : [sonAge, afterward, lifespan];
  return entries.filter(([, value]) => value);
}

export function connectPeople(root, people, chronology, onSelect = null) {
  const byId = new Map(people.map(person => [person.id, person]));
  const views = new Map();
  const tooltip = document.getElementById("chart-tooltip");
  const status = document.getElementById("selection-status");
  const panel = document.getElementById("patriarch-details");
  const showDetails = mountDetails(panel, chronology, () => clearSelection(true));
  // Only selection is persistent. Pointer and keyboard previews can come and go independently.
  let selectedId = null;
  let selectionView = null;
  let hover = null;
  let focus = null;
  let keyboard = true;
  let tooltipEntry = null;
  let pointer = null;
  let dismissedHover = null;

  function entryFor(target) {
    const mark = target instanceof Element && target.closest("[data-person-id]");
    if (!mark || !root.contains(mark)) return null;
    const view = mark.closest(".chart, #value-rows");
    return views.get(view)?.entries.get(mark.dataset.personId) ?? null;
  }

  function placeTooltip() {
    const preview = focus ?? hover;
    if (!preview || preview.entry.view.id === "value-rows") {
      tooltip.hidden = true;
      tooltipEntry = null;
      return;
    }
    const { entry } = preview;
    const viewport = window.visualViewport;
    const margin = 8;
    const left = (viewport?.offsetLeft ?? 0) + margin;
    const top = (viewport?.offsetTop ?? 0) + margin;
    const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 2 * margin;
    const bottom = top + (viewport?.height ?? window.innerHeight) - 2 * margin;
    const anchor = entry.mark.getBoundingClientRect();
    const label = entry.mark.querySelector(".person-label")?.getBoundingClientRect() ?? anchor;
    const x = preview.x ?? (label.left + label.right) / 2;
    if (anchor.bottom < top || anchor.top > bottom || anchor.right < left || anchor.left > right) {
      tooltip.hidden = true;
      return;
    }
    if (entry !== tooltipEntry) {
      const name = document.createElement("strong");
      name.textContent = entry.person.name;
      const list = document.createElement("dl");
      for (const [label, value] of entry.facts) {
        const term = document.createElement("dt");
        const definition = document.createElement("dd");
        term.textContent = label;
        definition.textContent = value;
        list.append(term, definition);
      }
      tooltip.replaceChildren(name, list);
      tooltipEntry = entry;
    }
    tooltip.style.maxWidth = `${right - left}px`;
    tooltip.hidden = false;
    const { width, height } = tooltip.getBoundingClientRect();
    const gap = preview === focus ? 12 : 4;
    const below = anchor.bottom + gap;
    const above = anchor.top - height - gap;
    const roomBelow = bottom - anchor.bottom;
    const roomAbove = anchor.top - top;
    const y = below + height <= bottom || (above < top && roomBelow >= roomAbove) ? below : above;
    tooltip.style.left = `${Math.max(left, Math.min(x + 12, right - width))}px`;
    tooltip.style.top = `${Math.max(top, Math.min(y, bottom - height))}px`;
  }

  function overTooltipOrPath(target, { x, y }) {
    if (tooltip.hidden || tooltipEntry !== hover.entry) return false;
    if (tooltip.contains(target)) return true;
    // Keep the direct path from the last point on the mark to the tooltip's near edge open.
    const from = hover.from;
    if (!from) return false;
    const box = tooltip.getBoundingClientRect();
    const edge = box.top > from.y ? box.top : box.bottom;
    const progress = (y - from.y) / (edge - from.y);
    return progress >= 0 && progress <= 1 &&
      x >= from.x + (box.left - from.x) * progress - 1 &&
      x <= from.x + (box.right - from.x) * progress + 1;
  }

  function paint() {
    const previewId = (focus ?? hover)?.entry.person.id;
    for (const { entries } of views.values()) {
      for (const [id, { mark, control }] of entries) {
        const selected = selectedId === id;
        mark.toggleAttribute("data-selected", selected);
        mark.toggleAttribute("data-preview", previewId === id && !selected);
        control.setAttribute("aria-pressed", String(selected));
      }
    }
    const scatter = document.querySelector("#scatter .scatter-feedback");
    if (scatter) {
      scatter.replaceChildren();
      const bubbles = views.get(document.getElementById("scatter")).entries;
      for (const [id, kind] of [[previewId, "preview"], [selectedId, "selected"]]) {
        const bubble = bubbles.get(id)?.mark;
        if (!bubble || kind === "preview" && id === selectedId) continue;
        const ring = document.createElementNS(SVG, "circle");
        ring.setAttribute("class", kind);
        ring.setAttribute("cx", bubble.getAttribute("cx"));
        ring.setAttribute("cy", bubble.getAttribute("cy"));
        ring.setAttribute("r", Number(bubble.getAttribute("r")) + (kind === "selected" ? 3 : 2.5));
        scatter.append(ring);
      }
      labelSelectedBubble(scatter.ownerSVGElement, selectedId);
    }
    placeTooltip();
  }

  function clearSelection(restore = panel.contains(document.activeElement)) {
    const lastId = selectedId;
    selectedId = null;
    showDetails(null);
    status.textContent = "Selection cleared.";
    if (restore && lastId) {
      const original = views.get(selectionView)?.entries.get(lastId)?.control;
      const alternatives = [...views.values()].map(view => view.entries.get(lastId)?.control);
      const visible = [original, ...alternatives].find(control => {
        if (!control) return false;
        const rect = control.getBoundingClientRect();
        return rect.height && rect.bottom > 0 && rect.top < window.innerHeight;
      });
      (visible ?? original)?.focus({ preventScroll: true });
      focus = null;
      hover = null;
    }
    paint();
  }

  function toggle(entry) {
    if (selectedId === entry.person.id) {
      clearSelection();
      return;
    }
    selectedId = entry.person.id;
    selectionView = entry.view;
    status.textContent = `${entry.person.name} selected. Details available.`;
    showDetails(entry.person);
    onSelect?.(entry.person, entry.view);
    paint();
  }

  function setTabStop(state, id) {
    state.tabId = id;
    for (const [personId, { control }] of state.entries) {
      control.setAttribute("tabindex", personId === id ? "0" : "-1");
    }
  }

  root.addEventListener("click", event => {
    const entry = entryFor(event.target);
    if (entry) toggle(entry);
  });
  document.addEventListener("pointerdown", event => {
    keyboard = false;
    if (focus || hover && event.pointerType === "touch") {
      focus = null;
      if (event.pointerType === "touch") hover = null;
      paint();
    }
  });
  window.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || event.buttons) return;
    const { clientX: x, clientY: y } = event;
    if (pointer?.x === x && pointer.y === y) return;
    pointer = { x, y };
    const entry = entryFor(event.target);
    if (dismissedHover && dismissedHover === entry) return;
    dismissedHover = null;
    if (hover && hover.entry === entry) {
      hover.from = pointer;
      return;
    }
    if (!tooltip.hidden && tooltip.contains(event.target)) {
      if (hover) hover.from = null;
      return;
    }
    if (hover && overTooltipOrPath(event.target, pointer)) return;
    if (!entry && !hover && !focus) return;
    if (focus) {
      keyboard = false;
      focus = null;
    }
    hover = entry ? { entry, x, from: pointer } : null;
    paint();
  });
  document.documentElement.addEventListener("pointerleave", event => {
    if (event.pointerType === "touch") return;
    pointer = null;
    dismissedHover = null;
    if (hover) {
      hover = null;
      paint();
    }
  });
  root.addEventListener("focusin", event => {
    const entry = entryFor(event.target);
    if (!entry) return;
    setTabStop(views.get(entry.view), entry.person.id);
    if (keyboard) {
      hover = null;
      focus = { entry };
      paint();
    }
  });
  root.addEventListener("focusout", event => {
    if (focus?.entry === entryFor(event.target)) {
      focus = null;
      paint();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    keyboard = true;
    if (event.key === "Escape") {
      if (event.repeat) return;
      if (!tooltip.hidden) {
        dismissedHover = hover?.entry ?? null;
        hover = null;
        focus = null;
        paint();
        return;
      }
      if (!selectedId && !hover && !focus) return;
      hover = null;
      focus = null;
      clearSelection();
      return;
    }
    const entry = entryFor(event.target);
    if (!entry) return;
    if (event.key === " " || event.key === "Enter") {
      if (event.repeat || !(entry.control instanceof HTMLButtonElement)) event.preventDefault();
      if (!event.repeat && !(entry.control instanceof HTMLButtonElement)) toggle(entry);
      return;
    }
    const state = views.get(entry.view);
    const ids = [...state.entries.keys()];
    const index = ids.indexOf(entry.person.id);
    const next = { ArrowUp: index - 1, ArrowLeft: index - 1, ArrowDown: index + 1, ArrowRight: index + 1,
      Home: 0, End: ids.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    state.entries.get(ids[Math.max(0, Math.min(next, ids.length - 1))]).control.focus();
  });
  window.addEventListener("scroll", () => {
    const target = pointer && document.elementFromPoint(pointer.x, pointer.y);
    if (hover && hover.entry !== entryFor(target) && !(target && overTooltipOrPath(target, pointer))) {
      hover = null;
      paint();
    } else {
      placeTooltip();
    }
  }, { passive: true });
  window.addEventListener("resize", placeTooltip);
  window.visualViewport?.addEventListener("resize", placeTooltip);
  window.visualViewport?.addEventListener("scroll", placeTooltip);

  return {
    refresh(view, restoreId) {
      if (hover?.entry.view === view) hover = null;
      if (focus?.entry.view === view) focus = null;
      const marks = new Map([...view.querySelectorAll("[data-person-id]")].map(mark => [mark.dataset.personId, mark]));
      const entries = new Map();
      for (const [id, person] of byId) {
        const mark = marks.get(id);
        if (!mark) continue;
        const control = mark.querySelector(".person-button") ?? mark;
        const details = facts(person, view.id, chronology);
        if (control === mark) {
          control.setAttribute("role", "button");
          control.setAttribute("aria-label", [person.name, ...details.map(([label, value]) => `${label} ${value}`)].join(", "));
        }
        control.setAttribute("aria-controls", panel.id);
        entries.set(id, { mark, control, view, person, facts: details });
      }
      const previous = views.get(view)?.tabId;
      const state = { entries };
      views.set(view, state);
      setTabStop(state, entries.has(previous) ? previous : entries.keys().next().value);
      entries.get(restoreId)?.control.focus({ preventScroll: true });
      paint();
    },
  };
}
