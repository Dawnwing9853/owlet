# Owlet

Thai bill-split + debt-tracker PWA for a single user. New agent or new IDE? Start with [docs/HANDOFF.md](docs/HANDOFF.md) (state of the project and conventions). Read these before working:

1. [docs/SPEC.md](docs/SPEC.md): the spec and its decision log (source of truth).
2. [PRODUCT.md](PRODUCT.md) (product context, from `/impeccable init`) and [DESIGN.md](DESIGN.md) (the visual system as built). Screen briefs are in `.impeccable/surfaces/`.
3. Latest reports: [docs/reports/manual-loan.md](docs/reports/manual-loan.md) (add a friend straight from บันทึกยืมเงิน). Earlier reports: [phase-6](docs/reports/phase-6.md) (offline PWA, mascot, Pages deploy, final audit; the last phase in SPEC, so ask the owner what comes next), [phase-5](docs/reports/phase-5.md), [language](docs/reports/language.md) (Thai/English switch), [android-round](docs/reports/android-round.md) (the owner's Android test fixes), [phase-4](docs/reports/phase-4.md), [phase-2](docs/reports/phase-2.md), [phase-3](docs/reports/phase-3.md). Reviews so far are in [docs/reviews/](docs/reviews/).

Work in phases. After each one: run all tests, show the results, commit, push to `origin main`, then stop and wait for the owner's OK. Ask when something is ambiguous. When a decision changes, update `docs/SPEC.md` and its decision log in the same commit as the code.

Never delete or overwrite `owlet-prompt.md`. The repo is public: use made-up names, phone numbers and IDs only.

```
npm test
npm run coverage    # src/domain must stay at 100%
npm run typecheck
npm run build
```
