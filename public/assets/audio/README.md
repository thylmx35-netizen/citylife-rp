# CITYLIFE RP — SFX / Audio assets

The current prototype synthesizes basic footsteps, a simple engine tone and UI feedback with Web Audio. No third-party or recorded sound files are bundled in this project.

For a later recorded-audio pass, keep licensed/original files in this folder and document their source and license. Suggested asset categories:

- `ambience/`: city bed, wind, birds, waterfront, rain
- `footsteps/`: concrete, asphalt, grass, gravel
- `vehicles/`: engine idle, acceleration, braking, tire roll, horn
- `ui/`: select, confirm, back, error, notification

Use short, optimized OGG files for web delivery. Avoid adding copyrighted GTA/FiveM audio. Before wiring files into the game, implement an AudioManager with master/SFX/ambience buses, proximity attenuation for 3D sources, user-gesture initialization, mute support, and cleanup on scene disposal.
