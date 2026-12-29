import { hasDescendantSpan, scatter, timeline, trend } from "./charts.js";
import { connectPeople } from "./interactions.js";

const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");

function trackEvent(name, params = {}) {
  if (typeof window.gtag !== "function") return;
  try {
    window.gtag("event", name, params);
  } catch {}
}

document.addEventListener("click", event => {
  const link = event.target?.closest?.("a[href]");
  if (!link) return;
  const href = link.getAttribute("href") || "";
  if (!href || href.startsWith("#")) return;
  const target = link.id || link.className.trim().split(/\s+/)[0] || href;
  trackEvent("gl_outbound_click", { target });
});

function setThemeControl() {
  const dark = root.dataset.theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  themeToggle.dataset.dark = String(dark);
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.querySelector(".site-header")).backgroundColor;
}

setThemeControl();
themeToggle.hidden = false;
themeToggle.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("genesis_lineages_theme", root.dataset.theme); } catch {}
  setThemeControl();
  trackEvent("gl_toggle", { feature: "theme", state: root.dataset.theme });
});
document.getElementById("footer-year").textContent = new Date().getFullYear();

const aboutButton = document.getElementById("about-button");
const aboutDialog = document.getElementById("about-dialog");
const aboutContent = aboutDialog.querySelector(".about-content");
aboutButton.addEventListener("click", () => {
  aboutDialog.showModal();
  aboutContent.scrollTop = 0;
  trackEvent("gl_toggle", { feature: "about_dialog", state: "open" });
});
aboutDialog.addEventListener("keydown", event => {
  // Let the browser dismiss the dialog without passing Escape to the chart.
  if (event.key === "Escape") event.stopPropagation();
});
aboutDialog.addEventListener("close", () => aboutButton.focus({ preventScroll: true }));
aboutButton.hidden = false;

function buildTable(people, chronology) {
  const fragment = document.createDocumentFragment();
  const number = new Intl.NumberFormat("en-US", { useGrouping: false });
  for (const person of people) {
    const row = fragment.appendChild(document.createElement("tr"));
    row.dataset.personId = person.id;
    const name = row.appendChild(document.createElement("th"));
    name.scope = "row";
    const button = name.appendChild(document.createElement("button"));
    button.type = "button";
    button.className = "person-button";
    button.textContent = person.name;
    const { birth, end } = person.years[chronology];
    const years = row.insertCell();
    years.textContent = `${number.format(birth)}–${number.format(end)}`;
    if (person.endpoint_kind === "taken") years.appendChild(document.createElement("span")).textContent = "Taken";
    row.insertCell().textContent = number.format(person.lifespan);
    const after = row.insertCell();
    after.textContent = hasDescendantSpan(person) ? number.format(person.descendant.years_after) : "Unavailable";
    if (person.descendant?.name) after.appendChild(document.createElement("span")).textContent = person.descendant.name;
  }
  document.getElementById("value-rows").replaceChildren(fragment);
}

async function loadGenealogy() {
  const status = document.getElementById("load-status");
  try {
    const response = await fetch("./data/genesis_lineages.json");
    if (!response.ok) throw new Error(`Genealogy data request returned ${response.status}.`);
    const data = await response.json();
    const chronology = data.default_chronology;
    if (chronology !== "workbook_elapsed" || !Array.isArray(data.people) || data.people.length === 0) {
      throw new Error("The genealogy file is missing the elapsed series or people.");
    }
    const people = [...data.people].sort((a, b) => a.generation - b.generation);
    buildTable(people, chronology);
    const genealogy = document.getElementById("genealogy");
    genealogy.hidden = false;
    const interaction = connectPeople(genealogy, people, chronology, (person, view) => {
      trackEvent("gl_person_select", {
        person_id: person.id,
        person_name: person.name,
        view: view?.id || "chart",
      });
    });
    interaction.refresh(document.getElementById("value-rows"));
    const chartRenderers = {
      timeline: (container, width) => timeline(container, width, people, chronology),
      trend: (container, width) => trend(container, width, people),
      scatter: (container, width) => scatter(container, width, people),
    };
    const renderedWidths = new Map();
    const charts = Object.keys(chartRenderers).map(id => document.getElementById(id));
    for (const chart of charts) {
      const width = chart.clientWidth;
      chartRenderers[chart.id](chart, width);
      interaction.refresh(chart);
      renderedWidths.set(chart, width);
    }
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) {
        const width = target.clientWidth;
        if (!width || width === renderedWidths.get(target)) continue;
        const focusedId = target.contains(document.activeElement) ? document.activeElement.dataset.personId : null;
        chartRenderers[target.id](target, width);
        interaction.refresh(target, focusedId);
        renderedWidths.set(target, width);
      }
    });
    charts.forEach(chart => observer.observe(chart));
    status.hidden = true;
  } catch (error) {
    document.getElementById("genealogy").hidden = true;
    status.textContent = "Could not load the genealogy data. Serve this folder over HTTP and verify that the data file is present.";
    console.error(error);
  }
}

loadGenealogy();
