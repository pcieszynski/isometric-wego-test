# Sector Breach — Isometric 2D-Sprite Tactical WEGO Combat MVP

A standalone browser-playable **2:1 Isometric Simultaneous Turn-Based (WEGO)** tactical combat prototype combining **Shadowrun Returns / Into the Breach** isometric visuals with **Door Kickers / Frozen Synapse** 5-second simultaneous turns.

Built with **React 19 + TypeScript + Vite + Tailwind CSS v4 + PixiJS 8**, powered by a pure, deterministic, zero-DOM simulation engine (`src/sim/wegoEngine.ts`).

---

## Architecture & Project Structure

> **Golden Isometric Rule:** All simulation math (A* pathfinding, wall collision, 2D DDA line-of-sight raycasts, directional half-cover, weapon cones, melee lunges, skills) runs in pure flat 2D logical tile coordinates `(tx, ty)`. Only the PixiJS renderer and pointer hit-tester apply the 2:1 isometric projection (`84×42 px`).

```text
├── docs/
│   ├── wego_combat_mvp_isometric_design.json   # Full game design & architecture spec
│   └── references/tactical_mockup_isometric_2d.jpg
├── public/sprites/iso/                         # Transparent 2:1 isometric tiles & 4-way unit sprites
├── scripts/
│   ├── generateSprites.mjs                     # Regenerates transparent PNG tiles & sprites via sharp
│   └── runBotSim.ts                            # 100x headless deterministic Monte Carlo bot sim
├── src/
│   ├── sim/
│   │   ├── wegoEngine.ts                       # Pure deterministic 20 Hz (100-tick / 5.0s) WEGO engine
│   │   ├── mapLayout.ts                        # 20x14 Obsidian Citadel Sector 04 layout & spawns
│   │   ├── isoMath.ts                          # tileToIso / isoToTile / isoZIndex math
│   │   └── types.ts                            # Unit archetypes, stances, TurnPlan & TurnReplay contracts
│   ├── render/IsoRenderer.ts                   # PixiJS 8 isometric tilemap, raycast vision cones & VFX
│   ├── audio/sfx.ts                            # Synthesized Web Audio API tactical SFX
│   ├── components/                             # Slate-and-brass SquadPanel, BottomCommandBar & icons
│   └── App.tsx                                 # Planning -> Simulate -> 60 FPS Playback loop
├── Dockerfile                                  # Multi-stage Node 22 -> Nginx 1.27 Alpine (~20 MB image)
├── nginx.conf                                  # Port 8080 static SPA config with gzip & asset caching
├── ar-cleanup-policy.json                      # Artifact Registry policy: keep only latest 1 image
└── gcs-lifecycle.json                          # Cloud Build bucket policy: delete staging tarballs after 1 day
```

---

## Running Locally

### Prerequisites
- **Node.js 20+** (tested on Node 22 / 24) and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Dev Server
```bash
npm run dev
```
Open the local URL printed by Vite (default `http://localhost:5173/`).

### 3. Useful Dev Commands
```bash
# Run the 100x headless deterministic bot balance & determinism test
npm run sim:test

# Type-check and create a production build in dist/
npm run build

# Preview the production build locally
npm run preview

# Regenerate all transparent isometric tiles & unit PNGs into public/sprites/iso/
node scripts/generateSprites.mjs
```

---

## Controls Quick Reference

- **Select Soldier:** Click standing sprite, click top-left squad card, or press **`1`–`4`**
- **Plot Waypoints (up to 4):** Click walkable floor tiles (auto-routed via A*)
- **Rotate Vision Cone:** Drag the glowing aim orb at the final waypoint
- **Undo Waypoint:** Right-click floor
- **Pan & Zoom Camera:** Right-drag / middle-drag to pan, mouse wheel to zoom (`⌖ Center` resets)
- **Stances & Delay:** Pick `Move`, `Dash`, `Overwatch`, or `Cover`, plus `0s / 1s / 2s` start delay for synced breaches
- **Class Skills:** Click the soldier's skill button (`Frag Grenade`, `Aura Cleave`, `Med-Stim`, `Pinning Fire`), then click the floor to target (`Esc` to cancel)
- **Quick Test:** Click **`✦ Auto-Plan`** (top-right) to plot a full squad plan automatically
- **Execute / Playback:** Press **`Space`** or click **`EXECUTE PLAN`** — scrub `0.0s–5.0s`, toggle **`0.5x SLOW-MO`**, or click **`↺ Replay Turn`**

---

## Deploying to Google Cloud Run (Free-Tier Friendly)

This project ships with a ~20 MB Nginx container configured for **Cloud Run scale-to-zero** (`--min-instances=0`) and **request-only billing** (`--cpu-throttling`) in **`us-central1`** (eligible for GCP's Always Free tier: 2M requests/month, 180k vCPU-s, 360k GiB-s, 0.5 GB Artifact Registry storage).

### Prerequisites
- [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) installed and authenticated:
  ```bash
  gcloud auth login
  ```
- Find your billing account ID:
  ```bash
  gcloud billing accounts list
  ```

### First-Time GCP Setup (New Project)

Replace `<PROJECT_ID>` (must be globally unique, e.g. `my-sector-breach-iso`) and `<BILLING_ACCOUNT_ID>` below. Passing `--project` on every command avoids overwriting your default `gcloud` config.

#### 1. Create the project & link billing
```bash
gcloud projects create <PROJECT_ID> --name="Sector Breach Isometric MVP"
gcloud billing projects link <PROJECT_ID> --billing-account=<BILLING_ACCOUNT_ID>
```

#### 2. Enable Cloud Run, Cloud Build, and Artifact Registry APIs
```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project=<PROJECT_ID>
```

#### 3. Create Artifact Registry repo (`us-central1`) & attach "keep only last 1 image" cleanup policy
```bash
gcloud artifacts repositories create sector-breach-repo \
  --repository-format=docker \
  --location=us-central1 \
  --description="Sector Breach Isometric MVP images" \
  --project=<PROJECT_ID>

gcloud artifacts repositories set-cleanup-policies sector-breach-repo \
  --location=us-central1 \
  --policy=ar-cleanup-policy.json \
  --no-dry-run \
  --project=<PROJECT_ID>
```
> `ar-cleanup-policy.json` automatically deletes older image versions (>60s) while keeping only the single most recent image (`keepCount: 1`), keeping storage well inside the 500 MB free tier (~20 MB).

#### 4. Build & push the container image via Cloud Build
```bash
gcloud builds submit \
  --tag us-central1-docker.pkg.dev/<PROJECT_ID>/sector-breach-repo/sector-breach:latest \
  --project=<PROJECT_ID> .
```
> `.gcloudignore` ensures only ~460 KiB of source files are uploaded (excluding `node_modules/` and `dist/`).

#### 5. Auto-clean Cloud Build staging tarballs after 1 day (optional, keeps GCS free)
```bash
gcloud storage buckets update gs://<PROJECT_ID>_cloudbuild \
  --lifecycle-file=gcs-lifecycle.json \
  --project=<PROJECT_ID>
```

#### 6. Deploy to Cloud Run (scale-to-zero + 128 MiB RAM)
```bash
gcloud run deploy sector-breach-iso \
  --image=us-central1-docker.pkg.dev/<PROJECT_ID>/sector-breach-repo/sector-breach:latest \
  --region=us-central1 \
  --project=<PROJECT_ID> \
  --platform=managed \
  --port=8080 \
  --min-instances=0 \
  --max-instances=2 \
  --cpu=1 \
  --memory=128Mi \
  --concurrency=100 \
  --cpu-throttling \
  --allow-unauthenticated
```
Cloud Run will print the public `https://sector-breach-iso-....us-central1.run.app` URL when ready.

---

### Redeploying After Code Changes

Once initial setup is done, redeploying any update only takes 2 commands:

```bash
gcloud builds submit \
  --tag us-central1-docker.pkg.dev/<PROJECT_ID>/sector-breach-repo/sector-breach:latest \
  --project=<PROJECT_ID> .

gcloud run deploy sector-breach-iso \
  --image=us-central1-docker.pkg.dev/<PROJECT_ID>/sector-breach-repo/sector-breach:latest \
  --region=us-central1 \
  --project=<PROJECT_ID>
```

*(Note: if deploying from Windows PowerShell, replace line-continuation `\` with `` ` `` or run each command on a single line.)*
