(function () {
  "use strict";

  var CATEGORIES = [
    "algorithmic harm",
    "privacy & surveillance",
    "child safety",
    "safety claims vs behaviour",
    "legal & copyright",
    "research integrity",
    "antitrust & competition",
    "labor & leadership",
    "misinformation & elections",
    "policy & censorship",
    "government & military",
    "security",
    "other",
  ];
  var STATUS_LABEL = {
    confirmed: "Confirmed / Official finding",
    independent: "Independent assessment",
    disputed: "Disputed / lawsuit",
  };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var state = {
    incidents: [],
    query: "",
    year: "all",
    month: "all",
    category: "all",
    status: "all",
    updatesShown: 8,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function prettyDate(iso) {
    var parts = String(iso || "").split("-").map(Number);
    if (!parts[0] || !parts[1] || !parts[2]) return iso || "";
    return MONTHS[parts[1] - 1] + " " + parts[2] + ", " + parts[0];
  }

  function shortDate(iso) {
    var parts = String(iso || "").split("-").map(Number);
    if (!parts[0] || !parts[1] || !parts[2]) return iso || "";
    return MONTHS[parts[1] - 1] + " " + parts[2];
  }

  function shortTitle(incident) {
    var title = String(incident.title || "");
    var cut = title.indexOf(":");
    return cut > 0 ? title.slice(0, cut) : title;
  }

  function dayNumber(iso) {
    var parts = String(iso || "").split("-").map(Number);
    return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  }

  function latestDate(incident) {
    return incident.endDate && incident.endDate > incident.date ? incident.endDate : incident.date;
  }

  function yearOf(incident) {
    return String(incident.date || "").slice(0, 4);
  }

  function monthOf(incident) {
    return String(incident.date || "").slice(5, 7);
  }

  function isConfirmed(incident) {
    return incident.status === "confirmed" || (incident.tags || []).some(function (tag) {
      return String(tag).indexOf("Confirmed by OpenAI") !== -1;
    });
  }

  function cap(text) {
    text = String(text || "");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function todayIso() {
    var now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  }

  var SITE_URL = "https://openaifuckups.stopcorporats.com/";

  function siteUrl() {
    return SITE_URL;
  }

  function assetBase() {
    var path = window.location.pathname.replace(/index\.html$/i, "");
    if (path.slice(-1) !== "/") path += "/";
    return window.location.origin + path;
  }

  function assetUrl(name) {
    return new URL(name, assetBase()).href;
  }

  function xIntent(text, url) {
    return "https://x.com/intent/post?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(url);
  }

  function safeHttpUrl(url) {
    try {
      var parsed = new URL(url, window.location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch (err) {}
    return "";
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value == null || value === false) return;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value === true ? "" : String(value));
    });
    (children || []).forEach(function (child) {
      if (child == null) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function fillSelect(select, options, value) {
    select.textContent = "";
    options.forEach(function (opt) {
      select.appendChild(el("option", { value: opt.value, text: opt.label }));
    });
    select.value = value;
  }

  function newestIncident(incidents) {
    var best = null;
    incidents.forEach(function (incident) {
      if (!best || latestDate(incident) > latestDate(best)) best = incident;
    });
    return best;
  }

  function newestStartIncident(incidents) {
    var best = null;
    incidents.forEach(function (incident) {
      if (!best || incident.date > best.date || (incident.date === best.date && incident.id > best.id)) {
        best = incident;
      }
    });
    return best;
  }

  function incidentUpdates(incident) {
    if (Array.isArray(incident.updates) && incident.updates.length) {
      return incident.updates.filter(function (update) {
        return update && update.date;
      });
    }
    if (incident.endDate && incident.endDate > incident.date) {
      return [{
        date: incident.endDate,
        note: incident.response || incident.summary || "Update",
      }];
    }
    return [];
  }

  function datedEvents(incidents) {
    var events = [];
    incidents.forEach(function (incident) {
      events.push({
        date: incident.date,
        kind: "new",
        label: "New incident",
        note: incident.summary || "",
        incident: incident,
      });
      incidentUpdates(incident).forEach(function (update) {
        events.push({
          date: update.date,
          kind: "update",
          label: "Update",
          note: update.note || "",
          incident: incident,
        });
      });
    });
    events.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.kind !== b.kind) return a.kind === "update" ? -1 : 1;
      if (a.incident.id < b.incident.id) return -1;
      if (a.incident.id > b.incident.id) return 1;
      return 0;
    });
    return events;
  }

  function revealIncident(id) {
    var card = document.getElementById(id);
    if (!card) {
      state.query = "";
      state.year = "all";
      state.month = "all";
      state.category = "all";
      state.status = "all";
      render();
      card = document.getElementById(id);
    }
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function incidentNumbers(incidents) {
    var ordered = incidents.slice().sort(function (a, b) {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    });
    var numbers = {};
    ordered.forEach(function (incident, idx) {
      numbers[incident.id] = idx + 1;
    });
    return numbers;
  }

  function matches(incident) {
    if (state.category !== "all" && incident.category !== state.category) return false;
    if (state.status !== "all") {
      if (state.status === "confirmed") {
        if (!isConfirmed(incident)) return false;
      } else if (incident.status !== state.status) {
        return false;
      }
    }
    if (state.year !== "all" && yearOf(incident) !== state.year) return false;
    if (state.month !== "all" && monthOf(incident) !== state.month) return false;
    var q = state.query.trim().toLowerCase();
    if (!q) return true;
    var hay = [
      incident.title,
      incident.summary,
      incident.response,
      incident.dateLabel,
      incident.category,
      (incident.tags || []).join(" "),
      (incident.sources || []).map(function (source) { return source.label; }).join(" "),
    ].join(" ").toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function shownIncidents() {
    return state.incidents.filter(matches).slice().sort(function (a, b) {
      var la = latestDate(a);
      var lb = latestDate(b);
      if (la !== lb) return la < lb ? 1 : -1;
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return 0;
    });
  }

  function filtersOn() {
    return state.query !== "" || state.category !== "all" || state.status !== "all" || state.month !== "all" || state.year !== "all";
  }

  function displayDate(incident) {
    var year = yearOf(incident);
    var label = incident.dateLabel || prettyDate(incident.date);
    return label.indexOf(year) !== -1 ? label : label + ", " + year;
  }

  function renderHeader() {
    var incidents = state.incidents;
    var newest = newestStartIncident(incidents);
    var days = newest ? Math.max(0, dayNumber(todayIso()) - dayNumber(newest.date)) : null;
    $("days-count").textContent = days === null ? "–" : String(days);
    $("days-label").textContent = (days === 1 ? "day" : "days") + " since OpenAI's last NEW AI incident";

    var latest = $("latest-incident");
    latest.textContent = "";
    var events = datedEvents(incidents);
    var recent = events[0];
    if (recent) {
      var link = el("a", { href: "#" + recent.incident.id, text: shortTitle(recent.incident) });
      link.addEventListener("click", function (event) {
        event.preventDefault();
        revealIncident(recent.incident.id);
      });
      latest.appendChild(document.createTextNode("Last updated: " + shortDate(recent.date) + ", "));
      latest.appendChild(link);
      latest.appendChild(document.createTextNode(": " + (recent.note || recent.label)));
    }

    var shareText = "It's been " + (days == null ? 0 : days) + (days === 1 ? " day" : " days") +
      " since OpenAI's last NEW AI incident. " + incidents.length + " incidents tracked so far, every one sourced.";
    $("share-tracker").href = xIntent(shareText, siteUrl());
  }

  function renderUpdates() {
    var events = datedEvents(state.incidents);
    var root = $("update-list");
    var more = $("updates-more");
    root.textContent = "";
    events.slice(0, state.updatesShown).forEach(function (event) {
      var title = el("a", {
        class: "update-title",
        href: "#" + event.incident.id,
        text: event.incident.title,
      });
      title.addEventListener("click", function (click) {
        click.preventDefault();
        revealIncident(event.incident.id);
      });
      root.appendChild(el("li", { class: "update-item" }, [
        el("div", { class: "update-date", text: shortDate(event.date) }),
        el("div", { class: "update-body" }, [
          el("div", { class: "update-kind", text: event.label }),
          title,
          el("p", { class: "update-note", text: event.note }),
        ]),
      ]));
    });
    more.hidden = events.length <= 8;
    more.textContent = state.updatesShown > 8 ? "Show less" : "Show more";
  }

  function renderYearChart(incidents) {
    var datedYears = incidents.map(yearOf).filter(Boolean).map(Number);
    var currentYear = new Date().getFullYear();
    var earliest = datedYears.length ? Math.min.apply(null, datedYears) : currentYear;
    var latest = Math.max(currentYear, datedYears.length ? Math.max.apply(null, datedYears) : currentYear);
    var rows = [];
    for (var year = earliest; year <= latest; year += 1) {
      var key = String(year);
      rows.push({
        year: key,
        n: incidents.filter(function (incident) { return yearOf(incident) === key; }).length,
      });
    }
    var max = rows.reduce(function (m, row) { return Math.max(m, row.n); }, 1);
    var summary = rows.map(function (row) {
      return row.year + ": " + row.n;
    }).join(", ");
    var root = $("year-counts");
    root.textContent = "";
    root.setAttribute("aria-label", "Incidents by year. " + summary + ".");
    $("year-counts-text").textContent = "Incidents by year. " + summary + ".";
    rows.forEach(function (row) {
      var pct = (row.n / max) * 100;
      var bar = el("div", { class: "year-bar" });
      bar.style.height = "calc((100% - 36px) * " + (row.n / max) + ")";
      var children = [
        el("div", { class: "year-bar-wrap" }, [
          el("b", { class: "year-n", text: String(row.n) }),
          bar,
        ]),
        el("span", { class: "year-label", text: row.year }),
      ];
      if (row.year === String(currentYear)) {
        children.push(el("span", { class: "year-note", text: "so far" }));
      }
      root.appendChild(el("div", { class: "year-col" }, children));
    });
  }

  function renderStats() {
    var incidents = state.incidents;
    var years = Array.from(new Set(incidents.map(yearOf))).filter(Boolean).sort();
    var span = years.length > 1 ? years[0] + "–" + years[years.length - 1] : (years[0] || "");
    var stats = [
      { v: incidents.length, l: "incidents logged, all time" + (span ? " (" + span + ")" : "") },
      { v: incidents.filter(isConfirmed).length, l: "confirmed / official findings" },
      { v: incidents.filter(function (i) { return i.status === "independent"; }).length, l: "independent assessments" },
      { v: incidents.filter(function (i) { return i.status === "disputed"; }).length, l: "disputed, lawsuits or claims" },
    ];
    var root = $("stats");
    root.textContent = "";
    stats.forEach(function (item) {
      root.appendChild(el("div", { class: "stat" }, [
        el("b", { text: String(item.v) }),
        el("span", { text: item.l }),
      ]));
    });

    renderYearChart(incidents);

    var counts = CATEGORIES.map(function (category) {
      return { c: category, n: incidents.filter(function (i) { return i.category === category; }).length };
    }).filter(function (row) { return row.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    var max = counts.reduce(function (m, row) { return Math.max(m, row.n); }, 1);
    var bars = $("category-counts");
    bars.textContent = "";
    counts.forEach(function (row) {
      var fill = el("div", { class: "bar-fill" });
      fill.style.width = Math.round((row.n / max) * 100) + "%";
      bars.appendChild(el("div", { class: "bar-row" }, [
        el("div", { class: "bar-label", text: cap(row.c) }),
        el("div", { class: "bar-n", text: String(row.n) }),
        el("div", { class: "bar-track" }, [fill]),
      ]));
    });
  }

  function renderFilters() {
    var years = Array.from(new Set(state.incidents.map(yearOf))).filter(Boolean).sort().reverse();
    fillSelect($("year"), [{ value: "all", label: "All years" }].concat(years.map(function (year) {
      return { value: year, label: year };
    })), state.year);
    fillSelect($("month"), [{ value: "all", label: "All months" }].concat(MONTHS.map(function (month, idx) {
      return { value: String(idx + 1).padStart(2, "0"), label: month };
    })), state.month);
    fillSelect($("category"), [{ value: "all", label: "All categories" }].concat(CATEGORIES.map(function (category) {
      return { value: category, label: cap(category) };
    })), state.category);
    fillSelect($("status"), [
      { value: "all", label: "All evidence" },
      { value: "confirmed", label: "Confirmed / Official finding" },
      { value: "independent", label: "Independent assessment" },
      { value: "disputed", label: "Disputed / lawsuit" },
    ], state.status);
    $("q").value = state.query;
    $("reset").hidden = !filtersOn();
  }

  function shareIncident(incident, number) {
    var line = "OpenAI incident" + (number ? " #" + number : "") + " — " + displayDate(incident) + ": " + incident.title;
    return xIntent(line, siteUrl());
  }

  function renderCards() {
    var shown = shownIncidents();
    var numbers = incidentNumbers(state.incidents);
    $("showing").textContent = "Showing " + shown.length + " of " + state.incidents.length;
    var root = $("cards");
    root.textContent = "";
    $("empty").hidden = shown.length !== 0;

    shown.forEach(function (incident) {
      var badges = [
        el("span", { class: "chip accent", text: cap(incident.category) }),
        el("span", { class: "chip", text: STATUS_LABEL[incident.status] || incident.status }),
      ];
      if (isConfirmed(incident) && incident.status !== "confirmed") {
        badges.push(el("span", { class: "chip", text: "Confirmed by OpenAI" }));
      }

      var children = [
        el("div", { class: "card-top" }, [
          el("div", { class: "date", text: displayDate(incident) }),
          el("a", {
            class: "btn",
            href: shareIncident(incident, numbers[incident.id] || 0),
            target: "_blank",
            rel: "noopener noreferrer",
            "aria-label": "Share on X: " + incident.title,
            text: "Share on X",
          }),
        ]),
        el("h3", { text: incident.title }),
        el("div", { class: "badges" }, badges),
        el("p", { text: incident.summary }),
      ];

      if (incident.response) {
        children.push(el("p", { class: "response" }, [
          el("strong", { text: "OpenAI's response: " }),
          document.createTextNode(incident.response),
        ]));
      }

      var sources = (incident.sources || []).map(function (source) {
        var href = safeHttpUrl(source.url);
        if (!href) return el("span", { text: source.label || source.url });
        return el("a", { href: href, target: "_blank", rel: "noopener noreferrer", text: (source.label || href) + " ↗" });
      });
      if (sources.length) {
        children.push(el("div", { class: "sources" }, [el("strong", { text: "Sources:" })].concat(sources)));
      }
      if ((incident.tags || []).length) {
        children.push(el("div", { class: "tags", text: "Evidence tag: " + incident.tags.join("; ") }));
      }

      root.appendChild(el("article", { class: "card", id: incident.id }, children));
    });
  }

  function render() {
    renderHeader();
    renderUpdates();
    renderStats();
    renderFilters();
    renderCards();
  }

  function bind() {
    $("q").addEventListener("input", function (event) {
      state.query = event.target.value;
      renderCards();
      $("reset").hidden = !filtersOn();
      $("showing").textContent = "Showing " + shownIncidents().length + " of " + state.incidents.length;
    });
    ["year", "month", "category", "status"].forEach(function (key) {
      $(key).addEventListener("change", function (event) {
        state[key] = event.target.value;
        render();
      });
    });
    $("reset").addEventListener("click", function () {
      state.query = "";
      state.year = "all";
      state.month = "all";
      state.category = "all";
      state.status = "all";
      render();
    });
    $("filters").addEventListener("submit", function (event) {
      event.preventDefault();
    });
    $("updates-more").addEventListener("click", function () {
      state.updatesShown = state.updatesShown > 8 ? 8 : datedEvents(state.incidents).length;
      renderUpdates();
    });
  }

  bind();

  fetch(assetUrl("incidents.json"), { cache: "no-store" })
    .then(function (response) {
      if (!response.ok) throw new Error("bad status");
      return response.json();
    })
    .then(function (data) {
      state.incidents = Array.isArray(data.incidents) ? data.incidents.filter(function (incident) {
        return incident && incident.id;
      }) : [];
      $("error").hidden = true;
      render();
    })
    .catch(function () {
      $("showing").textContent = "";
      $("error").hidden = false;
    });
})();
