# workagent-geo

Zero-dependency CLI & CI/CD guard to audit any website's **AI Search Readiness (GEO)** score, `/llms.txt`, Schema.org JSON-LD, SSR content richness, and **GPTBot / OAI-SearchBot / PerplexityBot / ClaudeBot** permissions.

Powered by [WorkAgent GEO](https://geo.workagentpro.com).

## Quickstart (No Install Required)

```bash
npx workagent-geo stripe.com
```

### Sample Output

```text
WorkAgent GEO Live Audit (v1.0.0)
stripe.com — 94/100 (Grade S) · TTFB 284ms
────────────────────────────────────────────────────────────
Technical AI Signals:
  /llms.txt          PASS
  robots.txt         PASS
  sitemap.xml        PASS
  Schema.org JSON-LD PASS
  SSR Rich HTML      PASS (1840 words)

AI Crawler Permissions: All 6 bots allowed
  OAI-SearchBot    ALLOW (ChatGPT Search)
  GPTBot           ALLOW (OpenAI)
  PerplexityBot    ALLOW (Perplexity)
  ClaudeBot        ALLOW (Anthropic)

Industry Benchmark: Cross-Border SaaS & Pay · Avg 74/100 · Leader woocommerce.com (94/100)
```

## CI/CD Regression Gate (GitHub Actions)

Prevent accidental `robots.txt` misconfigurations or broken `/llms.txt` deploys:

```yaml
name: AI Search Readiness (GEO) Gate
on:
  push:
    branches: [main]
jobs:
  geo-audit:
    runs-on: ubuntu-latest
    steps:
      - name: Check GEO score and /llms.txt
        run: npx -y workagent-geo https://yourdomain.com --min-score 80 --require-llms
        env:
          WORKAGENT_API_KEY: ${{ secrets.WORKAGENT_API_KEY }}
```

## Options

| Flag | Description |
| :--- | :--- |
| `--json` | Emit machine-readable JSON (includes `ciGate.passed` & `ciGate.failures`) |
| `--min-score <0-100>` | Exit with code `1` if GEO score is below threshold |
| `--require-llms` | Exit with code `1` if `/llms.txt` returns 404 or is invalid |
| `--lang <en\|zh>` | Output recommendations in English (`en`) or Chinese (`zh`) |
| `--api-key <key>` | Authenticate against `/api/v1/audit` (or set `WORKAGENT_API_KEY`) |

## Higher Volume & Remediation

- **Free Web Audit + Live AI Brand Mention Check + 9-File Fix Kit ($19):** https://geo.workagentpro.com/audit
- **200-Company 2026 AI Search Readiness Benchmarks:** https://geo.workagentpro.com/benchmarks
- **Live REST API (1,000 audits/mo · $29/mo, plus 5 free/mo with `gp_live_`):** https://geo.workagentpro.com/developers

## License

MIT
