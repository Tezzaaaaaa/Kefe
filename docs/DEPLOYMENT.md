# Deployment

The app is a static Vite bundle. `.github/workflows/deploy.yml` builds it with the repository
subpath as its base and publishes `dist/` through the GitHub Pages actions.

## Required repository setting

**Settings → Pages → Source must be “GitHub Actions”.**

If Pages is left on “Deploy from a branch”, GitHub ignores the deployed artifact and serves the
raw branch instead. That produces a blank page: the source `index.html` points at `/src/main.tsx`,
which a browser cannot execute, and `/assets/*` returns 404.

Symptoms of the legacy source:

```bash
curl -s https://<owner>.github.io/<repo>/ | grep src/main.tsx   # source shell
curl -sI https://<owner>.github.io/<repo>/assets/...            # 404
```

The repository token used by automation can publish a deployment but cannot change this setting
(the Pages settings API requires repository administration), so the switch is a one-time manual
step by the repository owner.

## Re-running after the switch

Push to `main` or re-run the **Deploy to GitHub Pages** workflow. The deploy job publishes the
verified `dist/` artifact and the site serves the built app at the repository URL.

## Local checks

```bash
npm run build                               # root base, used by npm run preview
VITE_BASE_PATH=/Kefe/ npm run build         # same base GitHub Pages uses
```

Both should produce `dist/index.html` whose asset URLs start with `/Kefe/assets/` for the Pages
build, while brand and manifest links stay relative (`./brand/...`).
