/** Exercise the board's local filters without reading the profile or writing to the job store. */
import {
  extractRoleKeywords, isBlocklistedRole, isSpecificJobPost, matchesKeywords,
  matchesLocation, normalizeJobUrl,
} from "../utils.js";

interface Posting {
  title: string;
  organization: string | null;
  locations: { label: string }[];
  remote: boolean;
  url: string;
}

const [role = "Software Engineer", location = "", years = "0"] = process.argv.slice(2);
const keywords = extractRoleKeywords([role]);
const experience = Number(years);
if (!Number.isFinite(experience) || experience < 0) throw new Error("Use a non-negative number of years.");

const endpoint = new URL("https://api.thejobsapi.com/v1/demo/jobs?limit=100");
const cursors = new Set<string>();
const matches = new Map<string, Posting>();
let scanned = 0, byRole = 0, byLocation = 0;
while (true) {
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Sample request failed: HTTP ${res.status}`);
  const page = await res.json() as { jobs: Posting[]; next_cursor: string | null; sample: { size: number } };
  for (const job of page.jobs) {
    if (!matchesKeywords(job.title, keywords) || isBlocklistedRole(job.title, [role], experience)) continue;
    byRole++;
    const places = job.locations.map((p) => p.label);
    if (job.remote) places.push("Remote");
    if (location && !places.some((place) => matchesLocation(place, location, true))) continue;
    byLocation++;
    if (isSpecificJobPost(job.url)) matches.set(normalizeJobUrl(job.url), job);
  }
  scanned += page.jobs.length;
  if (!page.next_cursor || scanned >= page.sample.size) break;
  if (cursors.has(page.next_cursor)) throw new Error("Repeated sample cursor");
  cursors.add(page.next_cursor);
  endpoint.searchParams.set("cursor", page.next_cursor);
}

console.log(`${scanned} US sample jobs → ${byRole} after role filters → ${byLocation} after location → ${matches.size} unique job links`);
for (const job of matches.values()) console.log(job.title, job.organization ?? "", job.url);
