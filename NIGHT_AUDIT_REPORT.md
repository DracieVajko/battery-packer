# Overnight audit report — battery-packer project

Date: 2026-12-20 · Scope: the task workspace (plugin, samples, Python packer, cad-pipeline)
· Mode: autonomous local static analysis + tests, no active exploitation.

## Marketplace status

The Battery Pack Builder v2.3.0 submission was **approved** (2026-12-18 22:20 UTC) and is
**available in the Cindy marketplace** (release c29e74f8733f52ebee663d647,
submission cmxtjw3e803tl1e01yapx4kcd). The installed local copy is the same 2.3.0.

## A. Executive summary

The project is in good shape: every test suite passes (16 JS test files including the
Playwright UI suite in 3 browsers, 8 Python tests, 3 sample packs, 7 Dust backend tests),
axe-core reports **0 accessibility violations**, and no secret or vulnerability was found in
our own code. Three real issues were found and fixed during the audit:

1. the visual-regression test was **non-deterministic** (the report prints the current date,
   so baselines expired every day);
2. the CI template used **mutable GitHub Action tags** instead of commit SHAs;
3. the Dust endpoint URL was not **scheme-validated** before `urllib` used it.

All remaining scanner hits are in vendored upstream trees (PyBaMM, text-to-cad) or are
test fixtures, and Trivy could not run because its vulnerability DB download timed out.

## B. Scan coverage

| Tool | Version | Target | Result |
| --- | --- | --- | --- |
| Node test runner | Node 26 | battery-packer-plugin/tests (16 files) | pass |
| Playwright + axe-core | 1.66 / axe-core | index.html, cell-labels.html (3 browsers, 6 viewports) | pass, 0 axe violations |
| Python unittest | 3.12.10 | battery-packer/test_packer.py (8 tests) | pass |
| Samples runner | Node | 3 sample packs + invariants + distinctness | pass |
| Dust backend tests | 3.12.10 | cad-pipeline/dust (7 tests, mock server) | pass |
| Gitleaks | 8.30.1 | whole workspace (82 MB) | 20 hits, **all vendored upstream** |
| Semgrep | 1.189.0 | our source dirs (493 rules, 145 files) | 15 findings, triaged below |
| OSV-Scanner | 2.7.1 | whole workspace | 2 manifests, **both upstream** (5 Rust + 11 npm) |
| Trivy | 0.77.0 | workspace | secret scan clean; vulnerability scan (ghcr DB mirror): 5 CVEs, **all upstream** text-to-cad lockfile; 0 misconfigurations |
| Desloppify | 1.0.1 | workspace | overall 90.3 / strict 76.6 (target 85) |

Not covered: NVDA screen-reader pass, physical device testing, XBOW/PentestGPT dynamic
exploitation, and BrowserStack/cloud device farms (no accounts).

## C. Findings summary

| Severity | Initial | Fixed | Remaining |
| --- | --- | --- | --- |
| Critical | 0 | 0 | 0 |
| High | 0 | 0 | 0 |
| Medium | 1 | 1 | 0 |
| Low | 3 | 2 | 1 |
| Informational | 5 | 0 | 5 |

## D. Detailed findings

### N-01 (Medium) Visual regression test was non-deterministic — FIXED
`battery-packer-plugin/tests/ui.test.js` builds the fixture plan with `buildPlan()`, whose
`project.date` is today's date and is printed in `index.html`. The screenshot baseline
therefore expired every day and the suite failed on a date change, not a UI change.
Evidence: baseline (2026-12-18) vs a fresh render (2026-12-20) differ only in the date line.
Fix: pin `plan.project.date = '2026-01-01'` and `generated_at` before export. UI suite passes
deterministically afterwards.

### N-02 (Low) Mutable GitHub Action tags in the CI template — FIXED
`ci/github-actions-test.yml` used `actions/checkout@v4`, `setup-node@v4`,
`upload-artifact@v4`, `setup-python@v5`. Tags are mutable, so a compromised upstream tag
would run arbitrary code with the workflow token.
Fix: pinned to immutable commit SHAs (version kept in a trailing comment). Committed as
`9b4d15a` and pushed to `DracieVajko/battery-packer`.

### N-03 (Low) Dust endpoint URL not validated before `urllib` use — FIXED
`cad-pipeline/dust/dust_backends.py` passed a user-configured endpoint straight to
`urllib.request.urlopen` (semgrep: dynamic-urllib-use-detected).
Fix: `_checked_url()` accepts only `http://` / `https://`; regression test
`test_endpoint_scheme_is_validated` added (7 Dust tests pass).

### N-04 (Informational) Gitleaks hits are all in vendored upstream code
20 hits: 2 in `PyBaMM/`, 18 in `cad-pipeline/upstream-text-to-cad/` fixture JSON/XBF files.
None are in our code and no real credential was exposed (values redacted in the report).
No action for us; upstream's responsibility.

### N-05 (Informational) Trivy ran with an alternate DB mirror
The default mirror (`mirror.gcr.io/aquasec/trivy-db:2`) timed out; with
`TRIVY_DB_REPOSITORY=ghcr.io/aquasecurity/trivy-db` the scan completed: 5 CVEs (cross-spawn,
minimatch, semver), all in `cad-pipeline/upstream-text-to-cad/package-lock.json`, and 0
misconfigurations. Nothing in our own code.

### N-06 (Informational) OSV findings are upstream-only
The only scanned manifests are `PyBaMM/packages/pybamm-rust/Cargo.lock` (5 Rust advisories)
and `cad-pipeline/upstream-text-to-cad/package-lock.json` (11 npm advisories). Our
subprojects ship no dependency manifest, so there is nothing to upgrade in our code.

### N-07 (Low, open) Leftover backup file
`battery-packer/packer.py.bak` is an untracked copy of the pre-refactor packer. It is
superseded by Git history. Recommend deleting it; left in place because it is user data.

### N-08 (Informational) Remaining semgrep findings are accepted
- `unknown-value-with-script-tag` in `tests/security.test.js` (deliberate XSS fixtures);
- `path-join-resolve-traversal` in `battery-packer-samples/run-samples.js` (local dev script,
  path comes from an env var the user sets);
- `dynamic-urllib-use` (addressed by N-03, still flagged as a dynamic URL by design).

### N-09 (Informational) Desloppify strict score
Overall 90.3 / strict 76.6 (target 85). The remaining queue is triage/planning workflow steps,
not code defects; test-health strict is the largest gap.

### N-10 (Informational) Manual accessibility pass not possible
axe-core + semantic/contrast/keyboard checks pass, but an NVDA screen-reader pass is a human
step and was not done.

## E. Changes implemented

| File | Change |
| --- | --- |
| `battery-packer-plugin/tests/ui.test.js` | pin the fixture date so visual baselines are deterministic |
| `battery-packer-plugin/ci/github-actions-test.yml` | pin all actions to commit SHAs |
| `cad-pipeline/dust/dust_backends.py` | validate the endpoint scheme (http/https) |
| `cad-pipeline/dust/test_dust_backends.py` | regression test for the scheme check |

## F. Remaining risks

- Component and thermal values in the battery outputs are placeholders/first-order estimates
  (documented in every export); they are not a substitute for datasheet-backed engineering.
- Vendored upstream trees (PyBaMM, text-to-cad) carry their own dependency advisories.
- `packer.py.bak` still present (N-07).
- Manual screen-reader and physical validation still required before release.

## G. Verification

```text
battery-packer-plugin: 16/16 test files pass (incl. UI: chromium+firefox+webkit)
battery-packer-plugin: axe-core 0 violations (WCAG 2.x AA tags)
battery-packer:        8/8 Python tests pass
battery-packer-samples: all sample checks pass (3 distinct packs)
cad-pipeline/dust:     7/7 tests pass
gitleaks:              20 hits, 0 in our code
semgrep:               15 findings, triaged (2 fixed, rest accepted)
osv-scanner:           2 upstream manifests only
trivy:                 not run (DB download timeout)
desloppify:            90.3 overall / 76.6 strict
```

## H. Recommendations

1. Delete `packer.py.bak` and keep history in Git only.
2. Re-run Trivy when the vulnerability DB is reachable.
3. Do the NVDA pass before the next plugin release.
4. Continue desloppify triage if the strict score matters.
5. Replace placeholder BMS/fuse/connector data with verified datasheets before any build.
