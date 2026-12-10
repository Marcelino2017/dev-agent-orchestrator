<div align="center">

# dev-agent-orchestrator

**Autonomous agent orchestrator for Claude Code: every task, with the right agent and the right model.**

[![CI](https://github.com/Marcelino2017/dev-agent-orchestrator/actions/workflows/ci.yml/badge.svg)](https://github.com/Marcelino2017/dev-agent-orchestrator/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/v/tag/Marcelino2017/dev-agent-orchestrator?label=version&color=4c6ef5)](CHANGELOG.md)
[![Node](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=node.js&logoColor=white)](package.json)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success)](package.json)

[Español](README.md) · **English**

</div>

---

## What it is

You ask Claude Code for something ("add CSV export", "fix this bug") and the orchestrator takes it from there. It understands the project's stack, picks which agents take part and with which model, implements, runs the tests and hands you a summary. It only stops before destructive or irreversible actions.

It is installed **per project**, never globally. It also ships a **registry** of extra agents and orchestrators ready to install.

## Why use it

| | |
|---|---|
| **Saves tokens** | A local classifier picks the route without calling any model. Mechanical tasks go to haiku, implementation to sonnet and only complex design to opus. |
| **Works on its own, within limits** | It gets things done without constant confirmations, but asks you before risky changes (critical files, data, dependencies, the `main` branch), and a guard blocks secrets, destructive commands and unauthorized deployments. |
| **Doesn't finish without testing** | If code was edited and the tests weren't run, it notices and asks to run them before wrapping up. |
| **Clean commits and PRs** | Commits grouped by task, your approval before `git add`, and no AI watermarks. |
| **Reversible, zero dependencies** | Node.js only. `uninstall` leaves `settings.json` and `CLAUDE.md` as they were. |

## Quick start

**Requirements:** Node.js 18 or later, git and [Claude Code](https://code.claude.com).

From your project folder, without cloning this repository:

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator install --session-model sonnet
```

Open Claude Code in the project, trust the folder and ask for a task. That's it.

> [!TIP]
> `--session-model sonnet` pins the main thread's model. Without it, your session's model is used, which may be Opus and dilutes the savings.

<details>
<summary>Install by cloning the repository (to contribute or work offline)</summary>

```bash
git clone https://github.com/Marcelino2017/dev-agent-orchestrator.git
node dev-agent-orchestrator/bin/orchestrator.mjs install /path/to/your-project
```

On Windows you can also run `.\install.ps1 C:\path\to\your-project`. Full guide (in Spanish): [docs/installation.md](docs/installation.md).

</details>

## How it works

```mermaid
flowchart LR
    A([Your request]) --> B{Local classifier<br/>0 tokens}
    B -->|question| C[Direct answer]
    B -->|trivial| D[Direct change]
    B -->|standard| E[explorer → developer → tester]
    B -->|complex| F[architect → developer → tester → reviewer]
    B -->|browser| G[browser-tester]
    B -->|commit| H[committer]
    E & F & G --> I{Were the<br/>tests run?}
    I -->|no| J[Asks to run them]
    I -->|yes| K([Final summary])
```

At every step the **guard** checks commands and files before they run, caps how many subagents are launched and records token usage. Details in [docs/architecture.md](docs/architecture.md).

## Agents and models

| Agent | Purpose | Default model |
|---|---|---|
| `explorer` | Find and summarize code before reading many files | haiku |
| `doc-writer` | Documentation | haiku |
| `committer` | Analyze changes and draft commits (never runs them) | haiku |
| `browser-tester` | Test or query pages in the browser | haiku (moves to sonnet if stuck) |
| `developer` | Implementation | sonnet |
| `db-specialist` | Migrations, queries and indexes | sonnet |
| `devops` | Docker, CI/CD, infrastructure | sonnet |
| `tester` | Unit and integration tests | sonnet |
| `reviewer` | Code review | sonnet |
| `security-auditor` | Security audit | sonnet |
| `architect` | Design of complex tasks | opus |

Three **cost profiles** adjust everything at once: `ahorro` (savings), `equilibrado` (balanced, the default) and `calidad` (quality). Each agent can also be changed by hand. See [docs/model-strategy.md](docs/model-strategy.md).

<details>
<summary>Included skills (23)</summary>

- **Core:** `orchestrate`, `token-economy`, `clean-code-standards`, `orchestrator-status`, `commit-standard`, `browser-testing`.
- **Per detected stack:** Laravel/PHP, Node/TypeScript, Vue, React, Django, Rails, Java/Kotlin, Spring, Android, Flutter/Dart, Rust, PostgreSQL, MySQL/MariaDB, Docker, Git, microservices and monorepos.

Only your stack's skills are installed; `--all-skills` installs them all.

</details>

## Main commands

With npx, prefix each command with `npx -y github:Marcelino2017/dev-agent-orchestrator`. If you cloned the repository, use `node bin/orchestrator.mjs`.

| Command | What it does |
|---|---|
| `install` · `update` · `uninstall` | Install, update keeping your configuration, uninstall cleanly |
| `status` · `doctor` · `detect` | Usage and limits, diagnostics, detected technologies |
| `enable` · `disable` | Turn it on or off for the project |
| `profile set <profile>` | Switch to `ahorro`, `equilibrado` or `calidad` |
| `models set <agent> <model>` | Change an agent's model |
| `skills enable\|disable <skill>` | Manage skills |
| `list` · `info` · `add` · `remove` | Registry packages |
| `check-update` | Is there a new version? |
| `smoke-test` | Real test with the `claude` CLI in a temporary project |

Inside Claude Code: `/orchestrate <task>` forces the full flow and `/orchestrator-status` shows usage by model, agent and task. More examples in [examples/usage.md](examples/usage.md).

> [!NOTE]
> The command-line output and the files installed in your project (agents, skills, `CLAUDE.md`) are in Spanish.

## Basic configuration

Everything lives in `.claude/orchestrator/orchestrator.config.json`, inside your project:

```jsonc
{
  "profile": "equilibrado",
  "models": { "agents": { "architect": "premium", "browser-tester": "economy" } },
  "limits": { "maxSubagentsPerTurn": 6, "maxSessionTokens": 0 },
  "completion": { "requireTests": true },
  "guard": { "blockAiMarks": true, "confirmCriticalChanges": true, "detectSecrets": true },
  "git": { "protectedBranches": ["main", "master"], "confirmOnProtectedBranch": true },
  "updates": { "check": true }
}
```

Full reference: [docs/configuration.md](docs/configuration.md).

## Updating

No need to keep an eye on it: when Claude Code starts, the orchestrator checks once a day for a new version and tells you the exact command. **It never updates itself.**

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator#vX.Y.Z update
```

Your configuration and any files you edited are kept. What's new: [CHANGELOG.md](CHANGELOG.md).

## Agent and orchestrator registry

```bash
npx -y github:Marcelino2017/dev-agent-orchestrator list                     # what's available
npx -y github:Marcelino2017/dev-agent-orchestrator add framework-migrator   # one more agent
npx -y github:Marcelino2017/dev-agent-orchestrator add bugfix-orchestrator  # another orchestrator
claude --agent bugfix-orchestrator
```

How to publish your own: [docs/registry.md](docs/registry.md).

## Security

Autonomy means fewer interruptions, not fewer controls.

| Always blocked | Asks you first | Warns you |
|---|---|---|
| Reading or committing secrets (`.env`, keys) · `rm -rf` outside the project · remote scripts (`curl \| bash`) · global configuration changes · AI watermarks | Critical files (configuration, dependencies, CI/CD, migrations, authentication) · deleting or modifying data · adding dependencies · discarding uncommitted changes · push, merge, rebase and deployments · production · first change on `main`/`master` · large tasks (plan) | Current branch and uncommitted changes · secrets committed to git · keys or tokens written into code · what to do if something fails twice |

When it asks, it explains what it wants to change and why, what may be affected and safer alternatives. Details and limitations in [docs/security.en.md](docs/security.en.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Documentation

The guides in `docs/` are in Spanish, except the security guide, which is also available in English.

| Topic | Document |
|---|---|
| Architecture and flow | [docs/architecture.md](docs/architecture.md) |
| Install, update and uninstall | [docs/installation.md](docs/installation.md) |
| Configuration | [docs/configuration.md](docs/configuration.md) |
| Model strategy and profiles | [docs/model-strategy.md](docs/model-strategy.md) |
| Token optimization | [docs/token-optimization.md](docs/token-optimization.md) |
| Security and autonomy | [docs/security.en.md](docs/security.en.md) |
| Commit standard | [docs/commit-standard.md](docs/commit-standard.md) |
| Browser testing | [docs/browser-testing.md](docs/browser-testing.md) |
| What Claude Code supports and the smoke test | [docs/claude-code-capabilities.md](docs/claude-code-capabilities.md) |
| Package registry | [docs/registry.md](docs/registry.md) |
| Creating agents and skills | [docs/creating-agents.md](docs/creating-agents.md) · [docs/creating-skills.md](docs/creating-skills.md) |
| Releasing versions | [docs/releasing.md](docs/releasing.md) |
| Design decisions (ADR) | [docs/decisions/](docs/decisions/README.md) |
| Roadmap | [docs/roadmap.md](docs/roadmap.md) |

<details>
<summary>Known limitations</summary>

- Claude Code does not allow changing the main thread's model per request. The orchestrator works around it by delegating to subagents with a fixed model.
- Classification is a local heuristic: the main thread may disagree.
- Token tracking is approximate. For billing, use `/usage`.
- The guard is a safety net, not a sandbox.

</details>

## Contributing

```bash
npm test                # tests (node --test), no external dependencies
npm run validate        # validates the packages in registry/
node bin/orchestrator.mjs smoke-test   # test in a real Claude Code session (costs a few cents)
```

To add an agent or orchestrator to the registry: `node bin/orchestrator.mjs new <name> --kind agent|orchestrator|skills`, validate it and open a pull request. Before releasing a version, follow [docs/releasing.md](docs/releasing.md).

## Author

**Marcelino Mejia** · [@Marcelino2017](https://github.com/Marcelino2017)

## License

This repository does not declare a license yet. Until one is added, the author retains all rights; for any use beyond evaluating it, please check with the author first.
