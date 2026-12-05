// Shared GitHub data + formatting helpers for the profile card generators.

export const USERNAME = 'ramrounakmukherjee-blip';

export const THEMES = {
  dark: {
    titleColor: '#a98ff7',
    textColor: '#c9d1d9',
    mutedColor: '#8b949e',
    iconColor: '#7ccdf2',
    ringColor: '#a98ff7',
    ringRimColor: 'rgba(169, 143, 247, 0.2)',
    dividerColor: 'rgba(255, 255, 255, 0.10)',
    bgColor: '#00000000',
  },
  light: {
    titleColor: '#4a32a6',
    textColor: '#1f2328',
    mutedColor: '#656d76',
    iconColor: '#1257ab',
    ringColor: '#4a32a6',
    ringRimColor: 'rgba(74, 50, 166, 0.2)',
    dividerColor: 'rgba(0, 0, 0, 0.10)',
    bgColor: '#00000000',
  },
};

// Stats shown when the GitHub API is unreachable or returns no data.
// Kept in one place so every generator's fallback path cannot drift apart.
export const BASELINE = {
  totalContributions: 303,
  totalCommits: 64,
  totalStars: 3,
  totalPRs: 4,
  totalIssues: 0,
  contributedTo: 4,
};

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const QUERY = `
  query($login: String!) {
    user(login: $login) {
      name
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        commitContributionsByRepository(maxRepositories: 100) {
          contributions {
            totalCount
          }
          repository {
            name
            isPrivate
            isFork
            primaryLanguage {
              name
              color
            }
          }
        }
      }
      repositories(first: 100, ownerAffiliations: [OWNER, COLLABORATOR]) {
        totalCount
        nodes {
          name
          stargazerCount
          isFork
          primaryLanguage {
            name
            color
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
      recentRepos: repositories(
        first: 8
        ownerAffiliations: [OWNER]
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        nodes {
          name
          pushedAt
          isFork
          defaultBranchRef {
            target {
              ... on Commit {
                messageHeadline
                committedDate
              }
            }
          }
        }
      }
    }
  }
`;

export async function fetchGitHubData() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

  try {
    const headers = {
      'User-Agent': 'github-cards-generator',
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: QUERY, variables: { login: USERNAME } }),
    });

    if (!res.ok) {
      console.warn(`GitHub GraphQL returned status ${res.status}, using baseline stats`);
      return null;
    }

    const data = await res.json();
    if (data.errors || !data.data?.user) {
      console.warn('GraphQL errors or missing user, using baseline stats:', data.errors);
      return null;
    }

    const user = data.data.user;
    const coll = user.contributionsCollection;
    const repos = user.repositories.nodes || [];

    let totalStars = 0;
    for (const r of repos) {
      totalStars += r.stargazerCount || 0;
    }

    // `??` not `||`: a real 0 from the API must stay 0, not be replaced by the baseline
    const totalContribs = coll.contributionCalendar?.totalContributions ?? BASELINE.totalContributions;
    const totalCommits = coll.totalCommitContributions ?? BASELINE.totalCommits;
    const totalPRs = coll.totalPullRequestContributions ?? BASELINE.totalPRs;
    const totalIssues = coll.totalIssueContributions ?? BASELINE.totalIssues;
    const contributedTo = coll.commitContributionsByRepository?.length ?? BASELINE.contributedTo;

    // Compute REAL language breakdown from non-fork repos using byte counts
    const langBytes = {};
    const langColors = {};
    for (const r of repos) {
      if (r.isFork) continue;
      if (!r.languages?.edges?.length) continue;
      for (const edge of r.languages.edges) {
        const name = edge.node.name;
        const color = edge.node.color;
        langBytes[name] = (langBytes[name] || 0) + edge.size;
        if (!langColors[name]) langColors[name] = color;
      }
    }

    // Convert to sorted percentages
    const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0);
    let languages = [];
    if (totalBytes > 0) {
      languages = Object.entries(langBytes)
        .map(([name, bytes]) => ({
          name,
          percent: parseFloat(((bytes / totalBytes) * 100).toFixed(2)),
          color: langColors[name] || '#888',
        }))
        .sort((a, b) => b.percent - a.percent);
    }

    // Primary languages weighted by public commit contributions (matches git-koi / git-butterfly).
    const commitWeights = {};
    const commitColors = {};
    for (const item of coll.commitContributionsByRepository || []) {
      const repo = item.repository;
      if (!repo || repo.isPrivate || repo.isFork || !repo.primaryLanguage) continue;
      const { name, color } = repo.primaryLanguage;
      const count = item.contributions?.totalCount || 0;
      if (!name || count <= 0) continue;
      commitWeights[name] = (commitWeights[name] || 0) + count;
      if (!commitColors[name] && color) commitColors[name] = color;
    }

    const totalCommitWeight = Object.values(commitWeights).reduce((a, b) => a + b, 0);
    let primaryLanguages = [];
    if (totalCommitWeight > 0) {
      primaryLanguages = Object.entries(commitWeights)
        .map(([name, weight]) => ({
          name,
          percent: parseFloat(((weight / totalCommitWeight) * 100).toFixed(2)),
          color: commitColors[name] || langColors[name] || '#888',
          weight,
        }))
        .sort((a, b) => b.weight - a.weight);
    }

    const days = (coll.contributionCalendar?.weeks || [])
      .flatMap(week => week.contributionDays || [])
      .map(d => ({ date: d.date, count: d.contributionCount }));

    const recent = (user.recentRepos?.nodes || []).filter(
      r => !r.isFork && r.name !== USERNAME
    );
    const focus = recent[0] || (user.recentRepos?.nodes || [])[0] || null;

    return {
      name: user.name || 'Ram Rounak Mukherjee',
      totalContributions: totalContribs,
      totalCommits: totalCommits,
      totalStars: totalStars,
      totalPRs: totalPRs,
      totalIssues: totalIssues,
      contributedTo: contributedTo,
      languages: languages,
      primaryLanguages: primaryLanguages,
      days: days,
      streaks: computeStreaks(days),
      focus: focus
        ? {
            name: focus.name,
            pushedAt: focus.pushedAt,
            message: focus.defaultBranchRef?.target?.messageHeadline || '',
            committedAt: focus.defaultBranchRef?.target?.committedDate || focus.pushedAt,
          }
        : null,
    };
  } catch (err) {
    console.warn('Failed to fetch from GitHub API:', err.message);
    return null;
  }
}

// Longest run of active days, and the run that is still alive right now.
// The last calendar day is "today": if it is still empty, the streak may
// legitimately continue from yesterday, so we skip a trailing zero day.
export function computeStreaks(days) {
  const sorted = [...(days || [])].sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0;
  let run = 0;
  for (const day of sorted) {
    if (day.count > 0) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  let i = sorted.length - 1;
  if (i >= 0 && sorted[i].count === 0) i -= 1;
  let current = 0;
  while (i >= 0 && sorted[i].count > 0) {
    current += 1;
    i -= 1;
  }

  return { current, longest };
}

// Human-friendly timestamps in the profile owner's timezone.
export function istParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    weekday: 'short',
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map(p => [p.type, p.value])
  );
  return {
    time: `${parts.hour}:${parts.minute}`,
    day: parts.day,
    month: parts.month,
    year: parts.year,
    weekday: parts.weekday,
    stamp: `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} IST`,
  };
}

export function relativeTime(iso, now = new Date()) {
  if (!iso) return 'recently';
  const diffMs = now.getTime() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'just now';

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;

  return `${Math.floor(months / 12)}y ago`;
}

export function truncate(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}
