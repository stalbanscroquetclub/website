// Works out block tables and knockout brackets from the results editors type in.
// Nothing here needs changing for a normal season.

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

// A score is typed from the winner's point of view: "+12", "12", "+3T", "2-1", "26-20".
// Returns how it reads for the winner and loser, and the net points it's worth.
export function parseScore(score) {
  const s = String(score ?? "").trim();
  let m = s.match(/^(\d+)\s*[-–]\s*(\d+)\s*(.*)$/);
  if (m) {
    const extra = m[3] ? ` ${m[3]}` : "";
    return { net: +m[1] - +m[2], win: `${m[1]}–${m[2]}${extra}`, lose: `${m[2]}–${m[1]}${extra}` };
  }
  m = s.match(/^\+?\s*(\d+)\s*(.*)$/);
  if (m) return { net: +m[1], win: `+${m[1]}${m[2]}`, lose: `−${m[1]}${m[2]}` };
  return { net: 0, win: s || "W", lose: s || "L" };
}

// Short names for column headings: first name, plus surname initial if two share it.
function shortNames(players) {
  const first = players.map((p) => p.split(" ")[0]);
  return players.map((p, i) => {
    const clash = first.filter((f) => f === first[i]).length > 1;
    const parts = p.split(" ");
    return clash && parts[1] ? `${first[i]} ${parts[1][0]}` : first[i];
  });
}

const TIEBREAK_LABEL = { "head-to-head": "head-to-head results", net: "net points" };

// ---------- All-play-all blocks ----------
export function computeBlock(block = {}) {
  const players = (block.players || []).map((p) => String(p).trim()).filter(Boolean);
  const n = players.length;
  const idx = new Map(players.map((p, i) => [norm(p), i]));
  const cell = Array.from({ length: n }, () => Array(n).fill(null));
  const beat = Array.from({ length: n }, () => Array(n).fill(0));
  const stats = players.map((name) => ({ name, played: 0, wins: 0, losses: 0, net: 0 }));
  const warnings = [];

  for (const r of block.results || []) {
    const w = idx.get(norm(r.winner));
    const l = idx.get(norm(r.loser));
    if (w === undefined || l === undefined || w === l) {
      warnings.push(`Result "${r.winner} beat ${r.loser}" doesn't match the players in ${block.name || "a block"}`);
      continue;
    }
    const sc = parseScore(r.score);
    cell[w][l] = { text: sc.win, won: true };
    cell[l][w] = { text: sc.lose, lost: true };
    beat[w][l] += 1;
    Object.assign(stats[w], { played: stats[w].played + 1, wins: stats[w].wins + 1, net: stats[w].net + sc.net });
    Object.assign(stats[l], { played: stats[l].played + 1, losses: stats[l].losses + 1, net: stats[l].net - sc.net });
  }

  // Order: most wins, then each tie-break in turn, applied within tied groups.
  const tiebreaks = block.tiebreak === "net" ? ["net", "head-to-head"] : ["head-to-head", "net"];
  const splitBy = (group, key) => {
    const vals = new Map(group.map((i) => [i, key(i)]));
    const sorted = [...group].sort((a, b) => vals.get(b) - vals.get(a));
    const out = [];
    for (const i of sorted) {
      const last = out[out.length - 1];
      if (last && vals.get(last[0]) === vals.get(i)) last.push(i);
      else out.push([i]);
    }
    return out;
  };
  // Apply the tie-breaks in turn; whenever a tie is partly broken, start again on each smaller group
  // (so two players left level after a three-way tie are split by their own head-to-head game).
  const keyFor = (c, group) =>
    c === "net" ? (i) => stats[i].net : (i) => group.reduce((s, j) => s + beat[i][j], 0);
  const rank = (group) => {
    if (group.length < 2) return [group];
    for (const c of tiebreaks) {
      const parts = splitBy(group, keyFor(c, group));
      if (parts.length > 1) return parts.flatMap((g) => rank(g));
    }
    return [group];
  };
  const groups = splitBy([...Array(n).keys()], (i) => stats[i].wins).flatMap((g) => rank(g));

  const order = [];
  let pos = 1;
  for (const g of groups) {
    for (const i of g) order.push({ i, pos: g.length > 1 ? `${pos}=` : String(pos), shared: g.length > 1 });
    pos += g.length;
  }
  const short = shortNames(players);
  const games = (n * (n - 1)) / 2;
  const played = stats.reduce((s, p) => s + p.wins, 0);

  return {
    name: block.name || "",
    colour: block.colour || "",
    complete: n > 1 && played >= games,
    played,
    games,
    tiebreakText: tiebreaks.map((t) => TIEBREAK_LABEL[t]).join(", then "),
    headers: order.map((o) => short[o.i]),
    rows: order.map((o) => ({
      ...stats[o.i],
      pos: o.pos,
      shared: o.shared,
      cells: order.map((c) => (c.i === o.i ? { self: true } : cell[o.i][c.i] || { text: "" })),
    })),
    warnings,
  };
}

// "Blue block winner", "Blue block runner-up", "Yellow block 2nd" etc. → the player, once that block is finished.
function placeholderResolver(blocks) {
  return (entry) => {
    const text = String(entry ?? "").trim();
    if (!text) return null;
    const m = text.match(/^(.*?)\s*block\s+(winner|1st|first|runner[- ]?up|2nd|second|3rd|third)$/i);
    if (!m) return { name: text };
    const want = /winner|1st|first/i.test(m[2]) ? 1 : /3rd|third/i.test(m[2]) ? 3 : 2;
    const b = blocks.find((x) => norm(x.name) === norm(m[1]));
    const row = b && b.complete ? b.rows.find((r) => r.pos === String(want)) : null;
    return row ? { name: row.name } : { name: text, placeholder: true };
  };
}

// ---------- Knockouts ----------
const ROUND_NAMES = ["Final", "Semi-finals", "Quarter-finals"];

export function computeKnockout(ko = {}, blocks = [], { offset = 0 } = {}) {
  const resolve = placeholderResolver(blocks);
  const results = ko.results || [];
  const warnings = [];
  const used = new Set();

  const findResult = (a, b) => {
    if (!a || !b || a.placeholder || b.placeholder) return null;
    const k = results.findIndex((r, i) => {
      if (used.has(i)) return false;
      const w = norm(r.winner), l = norm(r.loser);
      return (w === norm(a.name) && l === norm(b.name)) || (w === norm(b.name) && l === norm(a.name));
    });
    if (k < 0) return null;
    used.add(k);
    return results[k];
  };

  const EMPTY = { empty: true };
  const makeMatch = (a, b, firstRound) => {
    if (a === EMPTY && b === EMPTY) return { hidden: true, advance: EMPTY };
    if (a === EMPTY || b === EMPTY) {
      const p = a === EMPTY ? b : a; // a bye: the other player goes straight through
      return { hidden: true, bye: true, advance: p };
    }
    const m = { a, b, advance: null };
    const r = findResult(a, b);
    if (r) {
      const sc = parseScore(r.score);
      const aWon = norm(r.winner) === norm(a.name);
      m.winner = aWon ? "a" : "b";
      m.score = sc.win;
      m.scoreShort = sc.win.replace(/\s*\(.*\)$/, "");
      m.advance = aWon ? a : b;
    }
    return m;
  };

  // First round: each entry is a pair; leave the second name blank for a bye.
  let pairs = (ko.first_round || []).map((p) => [resolve(p.a) || EMPTY, resolve(p.b) || EMPTY]);
  let size = 1;
  while (size < pairs.length) size *= 2;
  while (pairs.length < size) pairs.push([EMPTY, EMPTY]);

  const rounds = [];
  let matches = pairs.map(([a, b]) => makeMatch(a, b, true));
  rounds.push(matches);
  while (matches.length > 1) {
    const next = [];
    for (let i = 0; i < matches.length; i += 2) {
      const a = matches[i].advance, b = matches[i + 1].advance;
      next.push(makeMatch(a === null ? { tbd: true } : a, b === null ? { tbd: true } : b, false));
    }
    rounds.push(next);
    matches = next;
  }
  // A match with an undecided player can't have a result yet
  for (const r of rounds) for (const m of r) {
    if (m.a?.tbd || m.b?.tbd) { m.winner = null; m.advance = null; }
  }

  const total = rounds.length;
  const champion = rounds[total - 1][0].advance;
  results.forEach((r, i) => { if (!used.has(i)) warnings.push(`Result "${r.winner} beat ${r.loser}" doesn't match any match in ${ko.name || "the knockout"}`); });

  // Layout for the bracket grid: round r, match j spans 2^(r+1) rows.
  const cols = rounds.map((ms, r) => {
    const span = 2 ** (r + 1);
    const fromEnd = total - 1 - r + offset;
    return {
      label: ROUND_NAMES[fromEnd] || `Round ${r + 1}`,
      col: r * 2 + 1,
      matches: ms.map((m, j) => {
        const feedA = r > 0 ? rounds[r - 1][2 * j] : null;
        const feedB = r > 0 ? rounds[r - 1][2 * j + 1] : null;
        return {
          ...m,
          row: j * span + 2, // row 1 holds the round names
          span,
          linkTop: r > 0 && !feedA.hidden,
          linkBottom: r > 0 && !feedB.hidden,
        };
      }),
    };
  });

  return {
    name: ko.name || "",
    rounds: cols,
    rows: 2 * size + 1,
    columns: total * 2 - 1,
    champion: champion && champion.name && !champion.placeholder && !champion.tbd ? champion.name : null,
    warnings,
  };
}

// ---------- One competition ----------
export function computeCompetition(comp = {}) {
  const blocks = (comp.blocks || []).map(computeBlock);
  const kos = comp.knockouts || [];
  const double = kos.length === 2;
  const knockouts = kos.map((k) => computeKnockout(k, blocks, { offset: double ? 1 : 0 }));

  // Double-entry knockout: the winners of the two halves meet in a final.
  let final = null;
  if (double) {
    const [a, b] = knockouts.map((k) => k.champion);
    final = { a: a || null, b: b || null };
    const f = comp.final || {};
    if (a && b && f.winner) {
      const sc = parseScore(f.score);
      final.winner = norm(f.winner) === norm(a) ? "a" : norm(f.winner) === norm(b) ? "b" : null;
      final.score = sc.win;
      final.scoreShort = sc.win.replace(/\s*\(.*\)$/, "");
    }
    // Same player wins both halves: no final needed
    if (a && b && norm(a) === norm(b)) final = { a, b: null, walkover: true, winner: "a" };
  }

  let winner = comp.winner || null;
  if (!winner) {
    if (final && final.winner) winner = final.winner === "a" ? final.a : final.b;
    else if (!double && knockouts.length === 1) winner = knockouts[0].champion;
    else if (!kos.length && blocks.length === 1 && blocks[0].complete && blocks[0].rows[0]?.pos === "1") winner = blocks[0].rows[0].name;
  }

  const warnings = [...blocks.flatMap((b) => b.warnings), ...knockouts.flatMap((k) => k.warnings)];
  if (warnings.length) console.warn(`[tournaments] ${comp.name}:\n  ` + warnings.join("\n  "));
  return { blocks, knockouts, final, winner };
}
