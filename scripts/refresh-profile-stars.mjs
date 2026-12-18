import { readFile, writeFile } from "node:fs/promises";

const repositories = [
  "ZeKaiNie/universal-examprep-skill",
  "ZeKaiNie/skillguard",
  "VoltAgent/claude-code-skills",
  "Minglink/dsh-infinite-gen-n"
];
function refresh(files, counts, date) {
  const next = {...files};
  const full = n => new Intl.NumberFormat("en-US").format(n);
  const compact = n => n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`;
  const stars = /[0-9][0-9,]*(?:\.[0-9]+k|k)?(?= (?:repository )?stars?\b)/;
  const visible = />[0-9][0-9,]*(?:\.[0-9]+k|k)?(?= (?:<tspan\b[^>]*>)?★)/;
  function once(source, re, replace, label) {
    if (typeof source !== "string" || [...source.matchAll(new RegExp(re.source, re.flags + "g"))].length !== 1) {
      throw new Error(`Expected one star marker in ${label}`);
    }
    return source.replace(re, replace);
  }
  if (counts.length !== 4 || counts.some(n => !Number.isSafeInteger(n) || n < 0)) {
    throw new Error("Expected four valid repository star counts");
  }
  for (const [i, n] of counts.entries()) {
    const row = i + 1;
    for (const suffix of ["", "-narrow"]) {
      const path = `fieldnotes/row-${row}${suffix}.svg`;
      let svg = once(files[path], visible, `>${compact(n)}`, path);
      svg = once(svg, /<title>[^<]+<\/title>/, title => once(title, stars, full(n), `${path} title`), path);
      next[path] = svg;
    }
    next["README.md"] = once(next["README.md"],
      new RegExp(`(src="\\./fieldnotes/row-${row}\\.svg" alt=")([^"]+)(")`),
      (_, start, alt, end) => start + once(alt, stars, full(n), `README row ${row}`) + end,
      `README row ${row}`);
  }
  if (Object.keys(next).some(path => next[path] !== files[path])) {
    next["README.md"] = once(next["README.md"], /Stars updated \d{4}-\d{2}-\d{2}/, `Stars updated ${date}`, "README date");
  }
  return next;
}

async function starsFor(repository) {
  const headers = {Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "zekainie-profile-stars"};
  if (process.env.GH_TOKEN) headers.Authorization = "Bearer " + process.env.GH_TOKEN;
  const reply = await fetch("https://api.github.com/repos/" + repository, {headers, signal: AbortSignal.timeout(15000)});
  if (!reply.ok) throw new Error(repository + " returned " + reply.status);
  const data = await reply.json();
  if (data.full_name !== repository || data.private !== false || !Number.isSafeInteger(data.stargazers_count) || data.stargazers_count < 0) {
    throw new Error("Unexpected repository response for " + repository);
  }
  return data.stargazers_count;
}

const counts = await Promise.all(repositories.map(starsFor));
const paths = ["README.md", ...repositories.flatMap((_, i) => ["", "-narrow"].map(suffix => "fieldnotes/row-" + (i + 1) + suffix + ".svg"))];
const previous = Object.fromEntries(await Promise.all(paths.map(async path => [path, await readFile(path, "utf8")])));
const parts = Object.fromEntries(new Intl.DateTimeFormat("en", {timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(new Date()).map(({type, value}) => [type, value]));
const date = [parts.year, parts.month, parts.day].join("-");
const next = refresh(previous, counts, date);
for (const path of paths) {
  if (next[path] !== previous[path]) await writeFile(path, next[path], "utf8");
}
console.log(Object.fromEntries(repositories.map((repository, i) => [repository, counts[i]])));
