import { load as yamlLoad } from "js-yaml";
import markdownIt from "markdown-it";
import { computeCompetition } from "./lib/tournaments.js";

const md = markdownIt({ html: true, linkify: true, typographer: true });

const byDateDesc = (a, b) => b.date - a.date;
const byDateAsc = (a, b) => a.date - b.date;

export default function (eleventyConfig) {
  // YAML data files (src/_data/*.yaml) – these are what the editor changes
  eleventyConfig.addDataExtension("yaml,yml", (contents) => yamlLoad(contents));

  eleventyConfig.setLibrary("md", md);

  // Files copied straight through to the site
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/images");
  eleventyConfig.addPassthroughCopy("src/admin");
  eleventyConfig.addPassthroughCopy("src/files");
  eleventyConfig.addPassthroughCopy("src/_redirects");

  // ---------- Filters ----------
  eleventyConfig.addFilter("md", (s) => (s ? md.render(String(s)) : ""));
  eleventyConfig.addFilter("mdInline", (s) => (s ? md.renderInline(String(s)) : ""));

  eleventyConfig.addFilter("date", (d, style = "long") => {
    const dt = d instanceof Date ? d : new Date(d);
    const opts =
      style === "short"
        ? { day: "numeric", month: "short" }
        : style === "iso"
        ? null
        : { weekday: "short", day: "numeric", month: "long", year: "numeric" };
    if (!opts) return dt.toISOString().slice(0, 10);
    return dt.toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
  });
  eleventyConfig.addFilter("year", (d) => new Date(d).getUTCFullYear());

  // Build the match title in a consistent format from its fields
  eleventyConfig.addFilter("matchTitle", (m) => {
    const us = `St Albans ${m.our_score}`;
    const them = `${m.their_score} ${m.opponent}`;
    return m.venue === "Home" ? `${us}–${them}` : `${m.opponent} ${m.their_score}–${m.our_score} St Albans`;
  });
  eleventyConfig.addFilter("matchResult", (m) => {
    const a = Number(m.our_score), b = Number(m.their_score);
    if (isNaN(a) || isNaN(b)) return "";
    return a > b ? "won" : a < b ? "lost" : "drawn";
  });
  eleventyConfig.addFilter("slug2", (s) =>
    String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  );

  // Turn a block of score lines into groups (blank line = new group)
  eleventyConfig.addFilter("scoreGroups", (s) =>
    String(s || "")
      .trim()
      .split(/\n\s*\n/)
      .map((g) => g.split("\n").map((l) => l.trim()).filter(Boolean))
      .filter((g) => g.length)
  );

  eleventyConfig.addFilter("upcoming", (events) => {
    const today = new Date().toISOString().slice(0, 10);
    const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
    return (events || []).filter((e) => e.date && iso(e.date) >= today);
  });

  eleventyConfig.addFilter("isoDate", (d) =>
    d ? (d instanceof Date ? d.toISOString().slice(0, 10) : String(d)) : ""
  );

  // Matches for one year, grouped by competition (in order of first match)
  eleventyConfig.addFilter("matchesByCompetition", (matches, yr) => {
    const groups = [];
    for (const m of matches || []) {
      if (m.date.getUTCFullYear() != yr) continue;
      let g = groups.find((x) => x.name === m.data.competition);
      if (!g) groups.push((g = { name: m.data.competition, items: [] }));
      g.items.push(m);
    }
    return groups;
  });

  // Block tables and knockout brackets for a club competition
  eleventyConfig.addFilter("competition", (comp) => computeCompetition(comp));

  eleventyConfig.addFilter("newsYears", (groups) => (groups || []).map((g) => g.year));

  // Club winners table: works out each person's running number of wins per competition
  eleventyConfig.addFilter("seasonYears", (seasons) => (seasons || []).map((s) => s.data.year));

  eleventyConfig.addFilter("winnersTable", (data) => {
    const comps = data.competitions || [];
    const years = [...(data.years || [])].sort((a, b) => a.year - b.year);
    const tally = {};
    const rows = years.map((y) => ({
      year: y.year,
      cells: comps.map((c) => {
        const v = String(y[c.key] ?? "").trim();
        if (!v || v === "-" || v === "–") return {};
        if (/played|cancel|not held|abandon/i.test(v)) return { note: v };
        const k = c.key + "|" + v.toLowerCase();
        tally[k] = (tally[k] || 0) + 1;
        return { name: v, count: tally[k] };
      }),
    }));
    return { competitions: comps, rows: rows.reverse() };
  });

  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));
  eleventyConfig.addFilter("where", (arr, key, val) => (arr || []).filter((x) => x.data[key] == val));

  // ---------- Collections ----------
  eleventyConfig.addCollection("news", (api) =>
    api.getFilteredByGlob("src/news/**/*.md").sort(byDateDesc)
  );
  eleventyConfig.addCollection("matches", (api) =>
    api.getFilteredByGlob("src/matches/**/*.md").sort(byDateAsc)
  );
  eleventyConfig.addCollection("seasons", (api) =>
    api.getFilteredByGlob("src/seasons/*.md").sort((a, b) => b.data.year - a.data.year)
  );
  // Home page "Latest": news and match results together, newest first
  eleventyConfig.addCollection("latest", (api) =>
    [...api.getFilteredByGlob("src/news/**/*.md"), ...api.getFilteredByGlob("src/matches/**/*.md")].sort(
      byDateDesc
    )
  );
  // News grouped by year, for the yearly archive pages
  eleventyConfig.addCollection("newsByYear", (api) => {
    const groups = {};
    for (const p of api.getFilteredByGlob("src/news/**/*.md")) {
      const y = p.date.getUTCFullYear();
      (groups[y] ||= []).push(p);
    }
    return Object.keys(groups)
      .sort((a, b) => b - a)
      .map((y) => ({ year: Number(y), items: groups[y].sort(byDateDesc) }));
  });

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
