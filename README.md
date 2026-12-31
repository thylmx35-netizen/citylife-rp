# CITYLIFE RP — 3D Web Roleplay Prototype

CITYLIFE RP is an evolving browser-based Three.js/React city roleplay project. The web client is designed for Vercel, the WebSocket room service for Render, and persistent profile/roleplay records for Supabase.

> This is a substantially expanded prototype, not a finished GTA/FiveM-scale product. It now includes a richer game foundation and real service integration points, but some features still require third-party GLB assets, live service credentials, and hands-on validation.


## v0.3.1 work in this update

- Added a browser-side Render health check on the entry screen. It reads only safe config booleans and helps distinguish a missing `ADMIN_KEY`, missing `ALLOWED_ORIGINS`, and a Vercel-origin mismatch.
- Added a small `/health` CORS response for the non-secret health document; the WebSocket endpoint remains origin-allowlisted.
- Added unit-tested camera-relative movement math for W/A/S/D, including yaw rotation and diagonal normalization.
- Added a fix to the character preview facing direction and refined third-person mouse orbit.
- Expanded the procedural street dressing (crosswalks in both directions, benches, bus shelters, bins and street-name signs).
- Added High/Ultra post-processing refinements, including SMAA and Ultra-only SSAO, plus the existing PBR road/concrete/facade maps, environment reflections, shadow maps, weather response, lens glow and volumetric-style street-light beams.
- Added `public/assets/models.example.json` so licensed GLB/GLTF character, animation and vehicle paths can be configured without editing the loader source.
- Added tests for movement direction and server Origin normalization.
- Updated in-game build labels and corrected the toast entrance animation transform.
- Added clear SFX status wording so the UI no longer implies a recorded sound pack is included.

## Included client systems

- Turkish entry, character appearance selection and spawn selection
- Supabase Auth/profile support through the REST API
- Procedural 3D city, waterfront, plaza, roads, buildings, parked vehicles, pedestrians and simple local traffic
- Third-person WASD controller, sprint, jump, mouse orbit, camera collision sampling and basic building collision
- Local GLB/GLTF loader for rigged characters, in-place animation clips, vehicle variants and city landmarks; optional city `manifest.json` can place modular city models
- Procedural environment reflection map, asphalt bump detail, shadow maps and High/Ultra bloom post-processing
- Day/night cycle, room-owner time settings, weather presets (clear/cloudy/rain/fog), rain particles and dynamic street lights
- Basic synthesized footstep/engine feedback; dedicated recorded ambience/SFX pack is not bundled
- Minimap, room chat, economy/inventory/courier foundation and roleplay panel
- Persistent job selection, first vehicle/property purchase and phone-message RPC through Supabase
- Room-owner announcement, kick and world-setting controls
- WebSocket reconnect attempts with 60-second in-memory resume ticket

## 3D model packs

The model loader is ready for locally hosted GLB assets, but the third-party model files themselves are **not included** in this ZIP. The app uses procedural fallbacks until you add them. See `MODEL_ASSET_GUIDE.md` for file names, city manifest format, rig/scale requirements and official creator pages. See `UPLOAD_GUIDE_TR.md` for the exact GitHub/Vercel/Render folder setup.

Recommended sources currently described by their creators as CC0:
- Quaternius Downtown City MegaKit (300+ modular city pieces): https://quaternius.com/packs/downtowncitymegakit.html
- Quaternius Universal Base Characters (game-ready male/female humanoid rigs): https://quaternius.com/packs/universalbasecharacters
- Kenney Car Kit (40+ vehicle models): https://kenney.nl/assets/car-kit
- Kenney City Kit (Suburban): https://kenney-assets.itch.io/city-kit-suburban

These are stylized game assets rather than photorealistic GTA V assets. Keep original creator license/readme files and do not use ripped GTA/FiveM assets.

## Architecture

- **Vercel:** Vite/React/Three.js web client
- **Render Web Service:** Node.js + WebSocket room server
- **Supabase:** Auth, profiles, wallet, inventory, jobs, owned vehicles, properties and phone messages

Live room codes and current room state remain in Render process memory; a Render restart closes rooms. Supabase migration files store player/account roleplay data, but live world persistence and cross-server scaling are not implemented.

## Local setup

Requires Node.js 20+.

```bash
npm install
npm run dev
```

In another terminal start the WebSocket server:

```powershell
$env:ADMIN_KEY="local-development-secret"
npm run start:server
```

On macOS/Linux:

```bash
ADMIN_KEY=local-development-secret npm run start:server
```

Local frontend defaults to `ws://localhost:10000/ws` when no `VITE_GAME_SERVER_URL` is provided.

## Supabase setup

Create a Supabase project and run these migrations in order in the SQL editor:

1. `supabase/migrations/001_profiles.sql`
2. `supabase/migrations/002_economy.sql`
3. `supabase/migrations/003_roleplay_systems.sql`

Configure these Vercel environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_GAME_SERVER_URL`

Use only the public anon/publishable key in the browser. Never place `service_role` or `ADMIN_KEY` in Vite variables or source control.

## Render setup

Create a Render **Web Service** from the Git repository, using the directory containing this `package.json` as Root Directory.

- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm run start:server`

Render environment variables:

- `ADMIN_KEY`: long private secret
- `MAX_PLAYERS`: `16`
- `ALLOWED_ORIGINS`: comma-separated exact Vercel origin(s), e.g. `https://your-app.vercel.app`

After deployment, set Vercel `VITE_GAME_SERVER_URL` to `wss://YOUR-RENDER-SERVICE.onrender.com/ws` and redeploy. Health check: `https://YOUR-RENDER-SERVICE.onrender.com/health`.

## Controls

- `W A S D`: camera-relative movement
- `Shift`: run
- `Space`: jump / vehicle brake
- Mouse: orbit camera; click scene to lock pointer
- `F`: enter/exit a nearby parked car
- `E`: interaction placeholder for not-yet-wired world objects
- `T`: room chat
- `I`: wallet/inventory/courier panel
- `M`: expand minimap
- `P`: jobs/garage/property/phone panel
- `Esc`: pause menu / release pointer lock

## Current limitations

### v0.3 validation notes

The updated source passed the included Node unit tests and JavaScript/JSX syntax scan. It has not been built with Vite or played in a real browser in this environment. No real third-party GLB/GLTF city, character, vehicle, animation or audio files are bundled; the loader and manifests are ready for locally hosted licensed files. SSAO, SMAA, post-processing and WebGL rendering still need a browser test on the target PC.


- No third-party GLB assets are bundled; add the licensed models described in `MODEL_ASSET_GUIDE.md` to activate ready-made characters, buildings, cars and animation clips.
- Procedural fallback city and fallback characters remain stylized, not photorealistic.
- Vehicle handling is still arcade-style and does not yet simulate full suspension/tyre grip.
- Pedestrians and traffic are local client simulations, not synchronized server-owned entities.
- Supabase migrations are supplied but must be run in a real project; live credentials were not available for testing.
- Job selection persists, but only the basic courier route is a playable task loop; other job activity still needs its own missions.
- Vehicle/property purchase is persisted, but owned vehicles do not yet spawn as fully networked driveable garage vehicles, and properties are not yet enterable interiors.
- Phone is a first-pass message screen, not a full call/contact/notification app.
- Admin UI controls the current room only; there is no global site-wide moderation dashboard.
- Live rooms and room codes are not persisted across Render restarts.
- This environment did not have project node_modules and network access for package installation was unavailable, so the Vite production build and browser/WebGL playtest could not be completed here. The included Node unit tests can be run with `npm test`.
