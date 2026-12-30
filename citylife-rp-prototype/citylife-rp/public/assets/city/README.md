# City GLB assets

Place self-hosted `.glb` city/building/prop models in this folder. The optional layout file is `manifest.json` (copy and edit `manifest.example.json`). Each item supports:

- `file`: path beginning with `/assets/city/`
- `position`: `[x, y, z]` in game world units
- `rotation`: Y rotation in radians
- `scale`: uniform model scale
- `collider`: set `true` for a simple bounding-box collision blocker

The loader accepts up to 180 entries and loads them in small batches. Prefer merged building/block GLBs over hundreds of tiny props. Test model scale and orientation in the browser before adding many copies.
