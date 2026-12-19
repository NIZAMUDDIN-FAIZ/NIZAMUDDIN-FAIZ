import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const USERNAME = 'NIZAMUDDIN-FAIZ';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchViaGraphQL(token) {
  const query = `
    query($login: String!) {
      user(login: $login) {
        createdAt
        followers { totalCount }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
          totalCount
          nodes {
            stargazerCount
            primaryLanguage { name }
          }
        }
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'nizamuddin-faiz-readme-charts',
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join('; '));

  const u = json.data.user;
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap(
    (w) => w.contributionDays
  );
  const stars = u.repositories.nodes.reduce((s, r) => s + (r.stargazerCount ?? 0), 0);
  const langs = new Set(
    u.repositories.nodes.map((r) => r.primaryLanguage?.name).filter(Boolean)
  );

  return {
    createdAt: u.createdAt,
    followers: u.followers.totalCount,
    repos: u.repositories.totalCount,
    stars,
    languagesCount: langs.size,
    commits:
      (u.contributionsCollection.totalCommitContributions ?? 0) +
      (u.contributionsCollection.restrictedContributionsCount ?? 0),
    totalContributions: u.contributionsCollection.contributionCalendar.totalContributions,
    days,
  };
}

async function fetchPublicData() {
  const headers = { 'User-Agent': 'nizamuddin-faiz-readme-charts' };
  const [userRes, reposRes, contribRes] = await Promise.all([
    fetch(`https://api.github.com/users/${USERNAME}`, { headers }),
    fetch(`https://api.github.com/users/${USERNAME}/repos?per_page=100`, { headers }),
    fetch(`https://github.com/users/${USERNAME}/contributions`, { headers }),
  ]);

  if (!userRes.ok) throw new Error(`User API HTTP ${userRes.status}`);
  if (!reposRes.ok) throw new Error(`Repos API HTTP ${reposRes.status}`);
  if (!contribRes.ok) throw new Error(`Contributions page HTTP ${contribRes.status}`);

  const user = await userRes.json();
  const repos = await reposRes.json();
  const html = await contribRes.text();

  // Map component id -> date
  const idToDate = new Map();
  const dayRegex = /data-date="([0-9-]+)"[^>]*id="(contribution-day-component-[^"]+)"|id="(contribution-day-component-[^"]+)"[^>]*data-date="([0-9-]+)"/g;
  let m;
  while ((m = dayRegex.exec(html)) !== null) {
    const date = m[1] || m[4];
    const id = m[2] || m[3];
    if (date && id) idToDate.set(id, date);
  }

  const dateToCount = new Map();
  for (const date of idToDate.values()) dateToCount.set(date, 0);

  const tipRegex = /for="(contribution-day-component-[^"]+)"[^>]*>([^<]+)<\/tool-tip>/g;
  while ((m = tipRegex.exec(html)) !== null) {
    const date = idToDate.get(m[1]);
    if (!date) continue;
    const countMatch = m[2].match(/^(\d+)\s+contribution/);
    if (countMatch) {
      dateToCount.set(date, Number(countMatch[1]));
    }
  }

  const days = Array.from(dateToCount.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, contributionCount]) => ({ date, contributionCount }));

  const totalContributions = days.reduce((s, d) => s + d.contributionCount, 0);
  const nonForkRepos = repos.filter((r) => !r.fork);
  const stars = nonForkRepos.reduce((s, r) => s + (r.stargazers_count ?? 0), 0);
  const langs = new Set(nonForkRepos.map((r) => r.language).filter(Boolean));

  return {
    createdAt: user.created_at,
    followers: user.followers ?? 0,
    repos: user.public_repos ?? nonForkRepos.length,
    stars,
    languagesCount: langs.size,
    commits: totalContributions,
    totalContributions,
    days,
  };
}

function renderHeaderSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="220" viewBox="0 0 1200 220" role="img" aria-label="Nizamuddin Faiz - Data Science Student">
  <defs>
    <linearGradient id="hdr-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#7dd3fc"/>
      <stop offset="60%" stop-color="#5cc5fa"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <style>
      .twinkle { animation: tw 3.2s ease-in-out infinite; }
      .twinkle2 { animation: tw 4.4s ease-in-out infinite 1.1s; }
      @keyframes tw { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.85; } }
      @media (prefers-reduced-motion: reduce) { .twinkle, .twinkle2 { animation: none; opacity: 0.55; } }
    </style>
  </defs>
  <path d="M0,0 L1200,0 L1200,152 Q980,218 720,166 T240,174 Q110,192 0,158 Z" fill="url(#hdr-grad)" opacity="0.35"/>
  <path d="M0,0 L1200,0 L1200,138 Q940,206 660,152 T160,162 Q70,176 0,146 Z" fill="url(#hdr-grad)"/>
  <circle class="twinkle" cx="140" cy="42" r="2.2" fill="#ffffff"/>
  <circle class="twinkle2" cx="275" cy="78" r="1.8" fill="#ffffff"/>
  <circle class="twinkle" cx="925" cy="48" r="2.4" fill="#ffffff"/>
  <circle class="twinkle2" cx="1055" cy="88" r="2" fill="#ffffff"/>
  <circle class="twinkle" cx="1120" cy="36" r="1.6" fill="#ffffff"/>
  <text x="600" y="88" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#ffffff">Nizamuddin Faiz</text>
  <text x="600" y="124" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="19" font-weight="500" fill="#f0f9ff" opacity="0.95">Data Science Student</text>
</svg>\n`;
}

function renderFooterSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="120" viewBox="0 0 1200 120" role="img" aria-label="Footer wave">
  <defs>
    <linearGradient id="ftr-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#7dd3fc"/>
    </linearGradient>
  </defs>
  <path d="M0,120 L1200,120 L1200,44 Q940,4 660,46 T160,38 Q70,28 0,48 Z" fill="url(#ftr-grad)" opacity="0.35"/>
  <path d="M0,120 L1200,120 L1200,62 Q920,18 620,62 T140,54 Q60,46 0,66 Z" fill="url(#ftr-grad)"/>
</svg>\n`;
}

function computeRank(value, thresholds) {
  const labels = ['C', 'B', 'A', 'AA', 'AAA', 'S'];
  let idx = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (value >= thresholds[i]) idx = i + 1;
  }
  const rank = labels[Math.min(labels.length - 1, idx)];
  const colors = {
    S: '#7dd3fc',
    AAA: '#7dd3fc',
    AA: '#88c0d0',
    A: '#8fbcbb',
    B: '#81a1c1',
    C: '#5e81ac',
  };
  return { rank, color: colors[rank] };
}

function renderTrophiesSvg(data) {
  const createdYear = new Date(data.createdAt).getUTCFullYear() || 2025;
  const years = Math.max(1, new Date().getUTCFullYear() - createdYear + 1);

  const items = [
    {
      title: 'Commits',
      subtitle: `${data.totalContributions} total`,
      ...computeRank(data.totalContributions, [1, 10, 50, 200, 500]),
    },
    {
      title: 'Repositories',
      subtitle: `${data.repos} public`,
      ...computeRank(data.repos, [1, 3, 8, 15, 30]),
    },
    {
      title: 'Stars',
      subtitle: `${data.stars} earned`,
      ...computeRank(data.stars, [1, 5, 20, 50, 100]),
    },
    {
      title: 'Followers',
      subtitle: `${data.followers} followers`,
      ...computeRank(data.followers, [1, 5, 20, 50, 100]),
    },
    {
      title: 'Languages',
      subtitle: `${data.languagesCount} used`,
      ...computeRank(data.languagesCount, [1, 2, 4, 6, 8]),
    },
    {
      title: 'Experience',
      subtitle: `Since ${createdYear}`,
      ...computeRank(years, [1, 2, 3, 5, 8]),
    },
  ];

  const cardW = 132;
  const cardH = 128;
  const gap = 14;
  const padX = 18;
  const totalW = padX * 2 + items.length * cardW + (items.length - 1) * gap;
  const totalH = 156;

  const cards = items
    .map((item, idx) => {
      const x = padX + idx * (cardW + gap);
      const y = 14;
      return `
        <g transform="translate(${x}, ${y})">
          <rect width="${cardW}" height="${cardH}" rx="8" fill="#161b22" stroke="#7dd3fc" stroke-opacity="0.45" stroke-width="1.2"/>
          <text x="${cardW / 2}" y="24" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="12" font-weight="700" fill="#7dd3fc">${escapeXml(item.title)}</text>
          <!-- Trophy icon -->
          <g transform="translate(${cardW / 2 - 20}, 34)" fill="none" stroke="${item.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10 6h20v12a10 10 0 0 1-20 0V6z" fill="${item.color}" fill-opacity="0.16"/>
            <path d="M10 9H5a3 3 0 0 0 0 6h5M30 9h5a3 3 0 0 1 0 6h-5"/>
            <path d="M20 28v6M13 34h14"/>
          </g>
          <rect x="${cardW / 2 - 16}" y="78" width="32" height="18" rx="4" fill="${item.color}" fill-opacity="0.18" stroke="${item.color}" stroke-width="1"/>
          <text x="${cardW / 2}" y="91" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" font-weight="700" fill="#eceff4">${escapeXml(item.rank)}</text>
          <text x="${cardW / 2}" y="114" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="#9fb3c8">${escapeXml(item.subtitle)}</text>
        </g>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" role="img" aria-label="GitHub Trophies for ${USERNAME}">
  <rect width="${totalW}" height="${totalH}" rx="10" fill="none"/>
  ${cards}
</svg>\n`;
}

function renderActivityGraphSvg(data) {
  const W = 900;
  const H = 310;

  // Aggregate real daily contributions into the last 12 months so the curve shows real activity cleanly
  const monthBuckets = new Map();
  for (const day of data.days) {
    const ym = day.date.slice(0, 7);
    monthBuckets.set(ym, (monthBuckets.get(ym) ?? 0) + day.contributionCount);
  }
  const series = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([ym, count]) => {
      const d = new Date(`${ym}-01T00:00:00Z`);
      const label = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      return { ym, label, count };
    });

  const padL = 62;
  const padR = 38;
  const padT = 64;
  const padB = 56;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(4, ...series.map((s) => s.count));
  const yStep = Math.ceil(maxVal / 4);
  const yMax = yStep * 4;

  const pts = series.map((s, idx) => {
    const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (s.count / yMax) * plotH;
    return { ...s, x: +x.toFixed(1), y: +y.toFixed(1) };
  });

  // Smooth monotone/catmull-like SVG path
  let linePath = '';
  if (pts.length > 0) {
    linePath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = +((p0.x + p1.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
  }
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`
      : '';

  const gridLines = [];
  for (let i = 0; i <= 4; i += 1) {
    const val = i * yStep;
    const y = +(padT + plotH - (val / yMax) * plotH).toFixed(1);
    gridLines.push(
      `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#30363d" stroke-dasharray="4 4" stroke-width="1"/>` +
        `<text x="${padL - 12}" y="${y + 4}" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11.5" fill="#8b949e">${val}</text>`
    );
  }

  const xLabels = pts
    .map(
      (p) =>
        `<text x="${p.x}" y="${padT + plotH + 24}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11.5" fill="#8b949e">${escapeXml(p.label)}</text>`
    )
    .join('');

  const pointsMarkup = pts
    .map(
      (p) =>
        `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#ffffff" stroke="#7dd3fc" stroke-width="2.2"/>` +
        (p.count > 0
          ? `<text x="${p.x}" y="${p.y - 10}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="#7dd3fc">${p.count}</text>`
          : '')
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${USERNAME} Contribution Graph">
  <defs>
    <linearGradient id="area-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0.02"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="10" fill="#0d1117"/>
  <text x="${W / 2}" y="30" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#7dd3fc">${USERNAME}'s Contribution Graph (Monthly)</text>
  <text x="${W / 2}" y="48" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11.5" fill="#8b949e">${data.totalContributions} contributions in the last 12 months</text>
  ${gridLines.join('')}
  ${areaPath ? `<path d="${areaPath}" fill="url(#area-grad)"/>` : ''}
  ${linePath ? `<path d="${linePath}" fill="none" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>` : ''}
  ${pointsMarkup}
  ${xLabels}
</svg>\n`;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  const data = token ? await fetchViaGraphQL(token) : await fetchPublicData();

  await fs.mkdir(ASSETS_DIR, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(ASSETS_DIR, 'header.svg'), renderHeaderSvg(), 'utf8'),
    fs.writeFile(path.join(ASSETS_DIR, 'footer.svg'), renderFooterSvg(), 'utf8'),
    fs.writeFile(path.join(ASSETS_DIR, 'trophies.svg'), renderTrophiesSvg(data), 'utf8'),
    fs.writeFile(path.join(ASSETS_DIR, 'activity-graph.svg'), renderActivityGraphSvg(data), 'utf8'),
  ]);

  console.log(
    `Updated assets/*.svg for ${USERNAME} (${data.totalContributions} contributions, ${data.repos} repos, ${data.stars} stars).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
