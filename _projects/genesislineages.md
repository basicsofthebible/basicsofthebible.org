---
layout: project
title: "Genesis Lineages"
caption: "An interactive visualization of the genealogy from Adam to Abraham."
description: >
  Explore the lifespans, overlapping generations and genealogical relationships of the patriarchs recorded in Genesis.
date: 22 Dec 2026
image:
  path: /assets/img/projects/genesislineages.png
  srcset:
    1920w: /assets/img/projects/genesislineages.png
    960w: /assets/img/projects/genesislineages@0,5x.png
    480w: /assets/img/projects/genesislineages@0,25x.png
links:
  - title: Interactive visualization
    url: https://basicsofthebible.org/genesislineages/
sitemap: true
---

Genesis Lineages is an interactive visualization of the genealogy of the patriarchs recorded in Genesis, from Adam to Abraham.

The original genealogy visualization, developed in 2007 as part of the [Interactive Timeline of Bible History](https://basicsofthebible.org/projects/interactivetimeline/), was created using an Excel stock high-low chart — not an ideal tool for visualizing genealogy, but a workable solution at the time. The [2017 Tableau Public visualization](https://public.tableau.com/views/GenealogyofthePatriarchsinGenesisfromAdamtoAbraham/PatriarchLineagesinGenesis) represented a significant improvement. ***Genesis Lineages*** recreates and extends the Tableau visualization as an interactive HTML resource for the 20th anniversary update.

[Explore the interactive visualization](https://basicsofthebible.org/genesislineages/){:.btn.btn-primary}

<a href="/assets/img/projects/genesis-lineages-combined-light.svg"><img class="lead" src="/assets/img/projects/genesislineages-combined-light.png" width="1280" height="1418" alt="Genesis Lineages timeline, lifespan-by-generation chart and bubble chart"></a>

The lifespan timeline shows when each patriarch lived, which generations overlapped and the age at which each became the father of the named son.

<a href="/assets/img/projects/genesis-lineages-lifespan-by-generation-dark.svg"><img class="lead" src="/assets/img/projects/genesislineages-lifespan-by-generation-dark.png" width="1280" height="1315" loading="lazy" alt="Lollipop chart of patriarch lifespans in generation order, in dark mode"></a>

Additional charts provide perspectives on changes in lifespan across successive generations and the relationship between lifespan and age at the birth of the named son.

<a href="/assets/img/projects/genesis-lineages-years-lived-after-named-sons-birth-light.svg"><img class="lead" src="/assets/img/projects/genesislineages-bubbles-light.png" width="1280" height="1365" loading="lazy" alt="Lifespan versus years lived after the named son’s birth, with bubble size showing age at that birth"></a>

Selecting a patriarch highlights the person's data across the charts and reveals the corresponding Scripture passage.

### Sources and documentation

The genealogy data is based on the 2025 update of the [Timeline of Biblical Events](https://basicsofthebible.org/tbe/), drawing on chronologies described in *Halley’s Bible Handbook* and *The Ryrie Study Bible*. Scripture quotations are from the World English Bible (WEB), public domain.

Further information about the data sources and development of this visualization is available in the [GitHub documentation](https://github.com/basicsofthebible/resources/tree/main/docs/genesislineages).
