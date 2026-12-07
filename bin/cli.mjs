#!/usr/bin/env node
/**
 * workagent-geo — Zero-dependency AI Search Readiness (GEO) CLI & CI/CD Gate
 * Powered by WorkAgent GEO (https://geo.workagentpro.com/developers)
 */

const CLI_VERSION = "1.0.0";
const DEFAULT_BASE_URL = (process.env.WORKAGENT_GEO_URL || "https://geo.workagentpro.com").replace(/\/$/, "");
const NO_COLOR = Boolean(process.env.NO_COLOR || !process.stdout.isTTY);

const c = {
  bold: (s) => (NO_COLOR ? s : `\x1b[1m${s}\x1b[0m`),
  dim: (s) => (NO_COLOR ? s : `\x1b[2m${s}\x1b[0m`),
  green: (s) => (NO_COLOR ? s : `\x1b[32m${s}\x1b[0m`),
  yellow: (s) => (NO_COLOR ? s : `\x1b[33m${s}\x1b[0m`),
  red: (s) => (NO_COLOR ? s : `\x1b[31m${s}\x1b[0m`),
  cyan: (s) => (NO_COLOR ? s : `\x1b[36m${s}\x1b[0m`),
};

function printHelp() {
  console.log(`
${c.bold("workagent-geo")} v${CLI_VERSION} — Live AI Search Readiness (GEO) & /llms.txt CLI Auditor

${c.bold("USAGE")}
  npx workagent-geo <domain-or-url> [options]

${c.bold("OPTIONS")}
  --json                 Output normalized machine-readable JSON (for jq / CI pipelines)
  --min-score <0-100>    Exit with code 1 if overall GEO score is below threshold
  --require-llms         Exit with code 1 if /llms.txt is missing
  --lang <en|zh>         Localization for issue descriptions (default: en)
  --api-key <key>        Use authenticated /api/v1/audit (or set WORKAGENT_API_KEY env var)
  --endpoint <url>       Override API base URL (default: ${DEFAULT_BASE_URL})
  -v, --version          Print CLI version
  -h, --help             Show this help message

${c.bold("EXAMPLES")}
  npx workagent-geo stripe.com
  npx workagent-geo https://linear.app --min-score 80 --require-llms
  WORKAGENT_API_KEY=wag_live_xxx npx workagent-geo vercel.com --json

${c.bold("LINKS")}
  Live Web Audit & 9-File Fix Kit:  https://geo.workagentpro.com/audit
  200-Company AI Benchmarks:        https://geo.workagentpro.com/benchmarks
  REST API (1,000 calls/mo):        https://geo.workagentpro.com/developers
`);
}

function parseArgs(argv) {
  const opts = {
    target: "",
    json: false,
    minScore: null,
    requireLlms: false,
    lang: "en",
    apiKey: (process.env.WORKAGENT_API_KEY || "").trim(),
    endpoint: DEFAULT_BASE_URL,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-v" || arg === "--version") {
      opts.version = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--require-llms") {
      opts.requireLlms = true;
    } else if (arg === "--min-score") {
      const next = Number(argv[i + 1]);
      if (!Number.isFinite(next) || next < 0 || next > 100) {
        throw new Error("--min-score expects a number between 0 and 100.");
      }
      opts.minScore = next;
      i += 1;
    } else if (arg === "--lang") {
      const next = (argv[i + 1] || "").toLowerCase();
      if (next !== "en" && next !== "zh") {
        throw new Error("--lang must be 'en' or 'zh'.");
      }
      opts.lang = next;
      i += 1;
    } else if (arg === "--api-key") {
      opts.apiKey = (argv[i + 1] || "").trim();
      i += 1;
    } else if (arg === "--endpoint") {
      opts.endpoint = (argv[i + 1] || "").trim().replace(/\/$/, "");
      i += 1;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!opts.target) {
      opts.target = arg.trim();
    }
  }
  return opts;
}

function normalizeTargetUrl(raw) {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

function extractDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return rawUrl.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
  }
}

async function runAudit(opts) {
  const targetUrl = normalizeTargetUrl(opts.target);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    const useV1 = Boolean(opts.apiKey);
    const endpoint = useV1
      ? `${opts.endpoint}/api/v1/audit`
      : `${opts.endpoint}/api/public/audit`;

    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": `WorkAgent-GEO-CLI/${CLI_VERSION} (+https://geo.workagentpro.com/developers)`,
    };
    if (useV1) {
      headers.Authorization = `Bearer ${opts.apiKey}`;
    }

    const payload = useV1
      ? { url: targetUrl, locale: opts.lang }
      : {
          mode: "site",
          url: targetUrl,
          locale: opts.lang,
          attribution: { source: "cli", medium: "npx", campaign: "workagent-geo" },
        };

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error || `HTTP ${res.status} from ${endpoint}`;
      throw new Error(msg);
    }

    if (useV1) {
      return {
        source: "api_v1",
        domain: data.domain || extractDomain(targetUrl),
        origin: data.origin || targetUrl,
        score: Number(data.score ?? 0),
        grade: String(data.grade || "?"),
        ttfbMs: Number(data.ttfbMs ?? 0),
        signals: {
          llmsTxt: Boolean(data.signals?.llmsTxt),
          robotsTxt: Boolean(data.signals?.robotsTxt),
          sitemapXml: Boolean(data.signals?.sitemapXml),
          jsonLd: Boolean(data.signals?.jsonLd),
          ssrRich: Boolean(data.signals?.ssrRich),
          wordCount: Number(data.signals?.wordCount ?? 0),
        },
        crawlers: Array.isArray(data.crawlers) ? data.crawlers : [],
        topIssues: Array.isArray(data.topIssues) ? data.topIssues : [],
        industryBenchmark: data.industryBenchmark || null,
        quota: data.quota || null,
      };
    }

    const rep = data.report || {};
    const checks = rep.checks || {};
    const pk = rep.industryPk || null;
    return {
      source: "public_audit",
      domain: extractDomain(rep.origin || targetUrl),
      origin: rep.origin || targetUrl,
      score: Number(rep.overallScore ?? 0),
      grade: String(rep.grade || "?"),
      ttfbMs: Number(rep.ttfbMs ?? 0),
      signals: {
        llmsTxt: Boolean(checks.hasLlmsTxt),
        robotsTxt: Boolean(checks.hasRobotsTxt),
        sitemapXml: Boolean(checks.hasSitemapXml),
        jsonLd: Boolean(checks.hasJsonLd),
        ssrRich: Boolean(checks.isSsrRich),
        wordCount: Number(checks.wordCount ?? 0),
      },
      crawlers: Array.isArray(rep.botPermissions) ? rep.botPermissions : [],
      topIssues: Array.isArray(rep.topRecommendations) ? rep.topRecommendations : [],
      industryBenchmark: pk
        ? {
            sector: pk.sectorNameEn,
            sectorAverage: pk.sectorAvgScore,
            leaderDomain: pk.leaderDomain,
            leaderScore: pk.leaderScore,
          }
        : null,
      quota: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function formatScoreColor(score) {
  if (score >= 85) return c.green(`${score}/100`);
  if (score >= 65) return c.yellow(`${score}/100`);
  return c.red(`${score}/100`);
}

function printHumanReport(result, baseUrl) {
  const pass = (ok) => (ok ? c.green("PASS") : c.red("MISSING"));
  const allow = (ok) => (ok ? c.green("ALLOW") : c.red("BLOCK"));
  const blockedBots = result.crawlers.filter((b) => !b.allowed);

  console.log("");
  console.log(
    `${c.bold("WorkAgent GEO Live Audit")} ${c.dim(`(v${CLI_VERSION})`)}`
  );
  console.log(
    `${c.bold(result.domain)} — ${formatScoreColor(result.score)} ${c.bold(`(Grade ${result.grade})`)} ${c.dim(`· TTFB ${result.ttfbMs}ms`)}`
  );
  console.log(c.dim("────────────────────────────────────────────────────────────"));

  console.log(c.bold("Technical AI Signals:"));
  console.log(`  /llms.txt          ${pass(result.signals.llmsTxt)}`);
  console.log(`  robots.txt         ${pass(result.signals.robotsTxt)}`);
  console.log(`  sitemap.xml        ${pass(result.signals.sitemapXml)}`);
  console.log(`  Schema.org JSON-LD ${pass(result.signals.jsonLd)}`);
  console.log(
    `  SSR Rich HTML      ${pass(result.signals.ssrRich)} ${c.dim(`(${result.signals.wordCount} words)`)}`
  );

  if (result.crawlers.length > 0) {
    console.log("");
    console.log(
      `${c.bold("AI Crawler Permissions:")} ${
        blockedBots.length === 0
          ? c.green(`All ${result.crawlers.length} bots allowed`)
          : c.red(`${blockedBots.length} bot(s) blocked`)
      }`
    );
    for (const bot of result.crawlers) {
      const name = String(bot.bot || "").padEnd(16, " ");
      console.log(`  ${name} ${allow(Boolean(bot.allowed))} ${c.dim(bot.engine ? `(${bot.engine})` : "")}`);
    }
  }

  if (result.industryBenchmark) {
    const b = result.industryBenchmark;
    console.log("");
    console.log(
      `${c.bold("Industry Benchmark:")} ${b.sector} · Avg ${b.sectorAverage}/100 · Leader ${b.leaderDomain} (${b.leaderScore}/100)`
    );
  }

  if (result.topIssues.length > 0) {
    console.log("");
    console.log(c.bold("Top Actionable Fixes:"));
    for (const issue of result.topIssues.slice(0, 3)) {
      const tag = issue.severity === "high" ? c.red("[HIGH]") : c.yellow("[MED]");
      console.log(`  ${tag} ${issue.title}`);
    }
  }

  const auditUrl = `${baseUrl}/audit?url=${encodeURIComponent(result.origin)}&auto=1&lang=en&utm_source=cli&utm_medium=npx`;
  console.log("");
  console.log(c.dim("────────────────────────────────────────────────────────────"));
  console.log(`${c.cyan("Live AI Mention Check & 9-File Fix Kit ($19):")} ${auditUrl}`);
  console.log(`${c.cyan("200-Company AI Benchmarks:")}                   ${baseUrl}/benchmarks?utm_source=cli`);
  console.log(`${c.cyan("CI/CD API Pro (1,000 calls/mo):")}              ${baseUrl}/developers?utm_source=cli`);
  if (result.quota) {
    console.log(
      c.dim(`API Quota (${result.quota.plan}): ${result.quota.used}/${result.quota.limit} used (${result.quota.remaining} remaining)`)
    );
  }
  console.log("");
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(c.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
    console.error("Run `workagent-geo --help` for usage.");
    process.exit(2);
  }

  if (opts.version) {
    console.log(CLI_VERSION);
    process.exit(0);
  }

  if (opts.help || !opts.target) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  try {
    const result = await runAudit(opts);
    const gateFailures = [];
    if (opts.minScore !== null && result.score < opts.minScore) {
      gateFailures.push(`GEO score ${result.score} is below --min-score ${opts.minScore}`);
    }
    if (opts.requireLlms && !result.signals.llmsTxt) {
      gateFailures.push("Missing /llms.txt (--require-llms)");
    }

    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            ...result,
            ciGate: {
              passed: gateFailures.length === 0,
              failures: gateFailures,
            },
          },
          null,
          2
        )
      );
    } else {
      printHumanReport(result, opts.endpoint);
      if (gateFailures.length > 0) {
        console.error(c.red(`CI Gate Failed: ${gateFailures.join("; ")}`));
      }
    }

    process.exit(gateFailures.length > 0 ? 1 : 0);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (opts.json) {
      console.error(JSON.stringify({ ok: false, error: msg }));
    } else {
      console.error(c.red(`Audit failed: ${msg}`));
    }
    process.exit(1);
  }
}

void main();
