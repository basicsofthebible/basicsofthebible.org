const SVG = "http://www.w3.org/2000/svg";
const permanentIds = ["adam", "enoch", "noah", "lamech", "shem", "abraham"].map(name => `genesis:${name}`);
const preferred = {
  "genesis:adam": [[-1, 12, 18], [-1, 19, 16]],
  "genesis:noah": [[-1, 0, 6]],
  "genesis:abraham": [[1, 25, 6]],
};
const layouts = new WeakMap();
const nearby = [[1, 0, 6], [-1, 0, 6], [1, -13, 7], [-1, -13, 7], [1, 13, 7], [-1, 13, 7],
  [-1, 0, 18], [1, 0, 18], [-1, 20, 16], [1, 20, 16], [-1, -20, 16], [1, -20, 16]];

function add(parent, tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

function overlaps(a, b) {
  const gap = 3;
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}

function touchesBubble(box, bubble) {
  const x = Math.max(box.x, Math.min(bubble.x, box.x + box.width));
  const y = Math.max(box.y, Math.min(bubble.y, box.y + box.height));
  return Math.hypot(x - bubble.x, y - bubble.y) < bubble.radius + 2;
}

export function drawBubbleLabels(svg, bounds, people) {
  const layer = add(svg, "g", { class: "bubble-labels", "aria-hidden": "true" });
  const permanent = add(layer, "g", { class: "bubble-labels-permanent" });
  const temporary = add(layer, "g", { class: "bubble-labels-selection" });
  const names = new Map(people.map(person => [person.id, person.name]));
  const bubbles = new Map([...svg.querySelectorAll(".scatter-point")].map(mark => [mark.dataset.personId, {
    x: mark.cx.baseVal.value, y: mark.cy.baseVal.value, radius: mark.r.baseVal.value,
  }]));
  const occupied = [];

  function place(id, parent, candidates) {
    const bubble = bubbles.get(id);
    if (!bubble) return null;
    const text = add(parent, "text", { "data-label-for": id, "dominant-baseline": "central" });
    text.textContent = names.get(id);
    for (const [side, dy, gap] of candidates) {
      const x = bubble.x + side * (bubble.radius + gap);
      const y = bubble.y + dy;
      text.setAttribute("x", x);
      text.setAttribute("y", y);
      text.setAttribute("text-anchor", side > 0 ? "start" : "end");
      const box = text.getBBox();
      if (box.x < bounds.left + 2 || box.x + box.width > bounds.right - 2 ||
          box.y < bounds.top + 2 || box.y + box.height > bounds.bottom - 2 ||
          occupied.some(other => overlaps(box, other)) ||
          [...bubbles.values()].some(other => touchesBubble(box, other))) continue;

      if (gap > 8 || dy !== 0) {
        const endX = x - side * 3;
        const dx = endX - bubble.x;
        const distance = Math.hypot(dx, dy);
        const fraction = (bubble.radius + 1.5) / distance;
        const leader = add(parent, "line", {
          x1: bubble.x + dx * fraction, y1: bubble.y + dy * fraction,
          x2: endX, y2: y, "data-leader-for": id,
        });
        text.before(leader);
      }
      return box;
    }
    text.remove();
    return null;
  }

  for (const id of permanentIds) {
    const candidates = [...(preferred[id] ?? []), ...nearby];
    const box = place(id, permanent, candidates);
    if (box) occupied.push(box);
  }

  let lastSelection;
  layouts.set(svg, id => {
    if (id === lastSelection) return;
    lastSelection = id;
    temporary.replaceChildren();
    if (id && !permanentIds.includes(id)) place(id, temporary, nearby);
  });
}

export function labelSelectedBubble(svg, id) {
  layouts.get(svg)?.(id);
}
