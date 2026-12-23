import { drawBubbleLabels } from "./bubble-labels.js";

const SVG = "http://www.w3.org/2000/svg";
const format = new Intl.NumberFormat("en-US").format;

function draw(parent, tag, attributes, text) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function frame(container, width, height, title, description) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("height", height);
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-labelledby", `${container.id}-title`);
  svg.setAttribute("aria-describedby", `${container.id}-description chart-keys`);
  draw(svg, "title", { id: `${container.id}-title` }, title);
  draw(svg, "desc", { id: `${container.id}-description` }, description);
  container.replaceChildren(svg);
  return svg;
}

function label(parent, text, x, y, className, anchor = "start") {
  return draw(parent, "text", { x, y, class: className, "text-anchor": anchor }, text);
}

function line(parent, x1, y1, x2, y2, className) {
  return draw(parent, "line", { x1, y1, x2, y2, class: className });
}

function ceiling(value, step) {
  return Math.max(step, Math.ceil(value / step) * step);
}

function xScale(left, right, limit) {
  return value => left + (right - left) * value / limit;
}

function personAttributes(person) {
  return {
    "data-person-id": person.id,
    "data-lineage-group": person.generation <= 10 ? "adam-noah" : "shem-abraham",
  };
}

function rowChart(container, width, people, settings) {
  const { title, description, axisTitle, limit, tickStep, rowHeight } = settings;
  const left = width < 370 ? 91 : 108;
  const right = width - 22;
  const top = 45;
  const bottom = top + people.length * rowHeight;
  const x = xScale(left, right, limit);
  const svg = frame(container, width, bottom + 2, title, description);
  label(svg, axisTitle, left, 13, "axis-label");
  const bands = draw(svg, "g", { "aria-hidden": "true" });
  for (let index = 0; index < people.length; index += 2) {
    draw(bands, "rect", { x: 0, y: top + index * rowHeight, width, height: rowHeight, class: "row-band" });
  }
  const grid = draw(svg, "g", { class: "chart-grid" });
  for (let value = 0; value <= limit; value += tickStep) {
    const at = x(value);
    line(grid, at, top, at, bottom, value === 0 ? "axis-line" : "grid-line");
    label(grid, format(value), at, top - 9, "tick-label", "middle");
  }
  const marks = draw(svg, "g", { class: "chart-marks" });
  people.forEach((person, index) => {
    const y = top + (index + .5) * rowHeight;
    const row = draw(marks, "g", personAttributes(person));
    draw(row, "rect", {
      x: 1, y: top + index * rowHeight + 1, width: width - 2, height: rowHeight - 2,
      rx: 2, class: "person-hit", "aria-hidden": "true",
    });
    label(row, person.name, 4, y + 4.4, "person-label");
    settings.mark(row, person, x, y);
  });
}

export function timeline(container, width, people, chronology) {
  const limit = ceiling(Math.max(...people.map(person => person.years[chronology].end)), 100);
  const taken = people.filter(person => person.endpoint_kind === "taken");
  const endpointNote = document.getElementById("endpoint-note");
  const endpointName = taken.map(person => person.name).join(", ");
  endpointNote.hidden = taken.length === 0;
  if (taken.length) {
    endpointNote.dataset.lineageGroup = personAttributes(taken[0])["data-lineage-group"];
    endpointNote.replaceChildren(endpointNote.firstElementChild,
      `${endpointName} ${taken.length === 1 ? "was" : "were"} taken`);
  }
  const endpointDescription = taken.length === 1 ? `An open circle marks ${endpointName}’s endpoint. `
    : taken.length > 1 ? "Open circles mark the endpoints of those taken. " : "";
  rowChart(container, width, people, {
    title: "Patriarch lifespans",
    description: `Birth-to-end intervals on a shared elapsed-year axis. A vertical tick marks the modeled birth of the named son. ${endpointDescription}Exact values are in the table below.`,
    axisTitle: "Years after Adam",
    limit,
    tickStep: width < 300 ? 1000 : width < 640 ? 500 : 250,
    rowHeight: width < 500 ? 25 : 24,
    mark(row, person, x, y) {
      const { birth, end, descendant_birth } = person.years[chronology];
      draw(row, "rect", { x: x(birth), y: y - 5, width: x(end) - x(birth), height: 10, rx: 2, class: "life-bar" });
      if (person.descendant?.name && Number.isFinite(descendant_birth) &&
          descendant_birth > birth && descendant_birth < end) {
        const at = x(descendant_birth);
        const strokeWidth = Math.min(1.6, 2 * (at - x(birth)), 2 * (x(end) - at));
        line(row, at, y - 3.5, at, y + 3.5, "birth-marker").setAttribute("stroke-width", strokeWidth);
      }
      if (person.endpoint_kind === "taken") {
        draw(row, "circle", { cx: x(end), cy: y, r: 4.2, class: "taken-point" });
      }
    },
  });
}

export function trend(container, width, people) {
  rowChart(container, width, people, {
    title: "Lifespan by generation",
    description: "Individual lifespan dots plotted in lineage order. Exact values are in the table below.",
    axisTitle: "Lifespan (years)",
    limit: ceiling(Math.max(...people.map(person => person.lifespan)), 100),
    tickStep: width < 330 ? 500 : 250,
    rowHeight: 21,
    mark(row, person, x, y) {
      line(row, x(0), y, x(person.lifespan), y, "trend-stem");
      draw(row, "circle", { cx: x(person.lifespan), cy: y, r: 3.8, class: "trend-dot" });
    },
  });
}

export function hasDescendantSpan(person) {
  return Number.isFinite(person.descendant?.years_after) && person.descendant.years_after >= 0;
}

function bubbleRadius(age) {
  return .49 * Math.sqrt(age);
}

function renderBubbleKey(container) {
  const samples = [30, 130, 500].map(age => {
    const item = document.createElement("span");
    const diameter = 24;
    const icon = draw(item, "svg", {
      width: diameter, height: diameter, viewBox: `0 0 ${diameter} ${diameter}`, "aria-hidden": "true",
    });
    draw(icon, "circle", { cx: diameter / 2, cy: diameter / 2, r: bubbleRadius(age) });
    item.append(String(age));
    return item;
  });
  container.replaceChildren(...samples);
}

export function scatter(container, width, people) {
  const positioned = people.filter(person => person.descendant?.name && hasDescendantSpan(person) &&
    Number.isFinite(person.lifespan) && person.lifespan > 0);
  const plotted = positioned
    .filter(person => Number.isFinite(person.descendant.age) && person.descendant.age > 0)
    .sort((a, b) => b.descendant.age - a.descendant.age);
  const key = document.getElementById("bubble-key");
  key.hidden = plotted.length === 0;
  if (plotted.length && !document.getElementById("bubble-samples").childElementCount) {
    renderBubbleKey(document.getElementById("bubble-samples"));
  }
  const note = document.getElementById("scatter-note");
  const missing = people.length - plotted.length;
  note.hidden = missing === 0;
  note.textContent = missing === 1
    ? "One patriarch is omitted because a bubble value is unavailable."
    : `${missing} patriarchs are omitted because bubble values are unavailable.`;

  if (!plotted.length) {
    const message = document.createElement("p");
    message.className = "chart-empty";
    message.textContent = "No complete records are available to plot.";
    container.replaceChildren(message);
    return;
  }

  const height = 467;
  const left = 42, right = width - 22, top = 35, bottom = height - 48;
  const xLimit = ceiling(Math.max(...positioned.map(person => person.descendant.years_after)), 100);
  const yLimit = ceiling(Math.max(...positioned.map(person => person.lifespan)), 100);
  const x = xScale(left, right, xLimit);
  const y = value => bottom - (bottom - top) * value / yLimit;
  const svg = frame(container, width, height, "Lifespan and years after the named son’s birth",
    `${plotted.length} circles compare total lifespan with years after the named son’s modeled birth. Circle area represents the patriarch’s age at that birth. Lifespans and years after birth are in the exact-values table below.`);
  const grid = draw(svg, "g", { class: "chart-grid" });
  for (let value = 0; value <= yLimit; value += 250) {
    const at = y(value);
    line(grid, left, at, right, at, value === 0 ? "axis-line" : "grid-line");
    label(grid, format(value), left - 6, at + 4, "tick-label", "end");
  }
  const xStep = width < 330 ? 300 : 200;
  for (let value = 0; value <= xLimit; value += xStep) {
    const at = x(value);
    line(grid, at, top, at, bottom, value === 0 ? "axis-line" : "grid-line");
    label(grid, format(value), at, bottom + 17, "tick-label", "middle");
  }
  label(svg, "Lifespan (years)", left, 14, "axis-label");
  label(svg, "Years after named son’s birth", (left + right) / 2, height - 6, "axis-label", "middle");
  const marks = draw(svg, "g", { class: "chart-marks" });
  for (const person of plotted) {
    draw(marks, "circle", {
      cx: x(person.descendant.years_after), cy: y(person.lifespan), r: bubbleRadius(person.descendant.age),
      class: "scatter-point",
      ...personAttributes(person),
    });
  }
  draw(svg, "g", { class: "scatter-feedback", "aria-hidden": "true" });
  drawBubbleLabels(svg, { left, right, top, bottom }, plotted);
}
