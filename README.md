# Sun Thief

![A fox in a red racing plane towing a caged sun over a sea of clouds at sunset](docs/fox.jpg)

A 67-second animated sky chase, drawn live in the browser with [three.js](https://threejs.org). A fox in a red racing plane steals the last light in the sky, and a masked sky serpent wants it back.

Everything is made in code: models, clouds, art styles, camera work and the synthesised score. The film loads no image, model or audio files; the pictures below are frames from it.

## Stills

| | |
|---|---|
| ![The serpent chasing the small red plane above the clouds](docs/serpent.jpg)<br>Sunset poster | ![The plane flying between stone pillars in black and white ink](docs/ink.jpg)<br>Manga ink |
| ![Split screen of the fox, the serpent's eye and the caged sun](docs/panels.jpg)<br>Three panels, three styles | ![The serpent coiling below the climbing plane, seen from above in halftone dots](docs/riso.jpg)<br>Halftone print |
| ![The caged sun seen from inside the serpent's mouth, framed by teeth](docs/jaws.jpg)<br>Star atlas, from inside the jaws | ![The serpent and the tiny plane flying towards a huge painted sun](docs/sunrise.jpg)<br>Impressionist sunrise |

## Run it

The page uses ES modules, so serve the folder over HTTP:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2 and an internet connection, because three.js 0.180.0 and the fonts load from CDNs.

## Controls

| Key | Action |
|---|---|
| Space | Play or pause |
| ← / → | Previous or next scene |
| M | Mute |
| F | Full screen |

The menu in the bottom bar replays the whole film in one art style. Impact flashes and most camera shake are turned off when the device asks for reduced motion.

## How it works

Geometry is drawn once into three buffers (colour, normal and depth, light). A separate shader per art style then turns those buffers into the final picture, so a style can change in the middle of a shot. Every frame is a pure function of time, which makes the film fully seekable.

| File | Contents |
|---|---|
| `src/shots.js` | The edit: flight paths, cameras, sets and style for each scene |
| `src/post.js` | The art styles, transitions and final grade |
| `src/gbuffer.js` | Shared material, buffers and sun shadow |
| `src/hero.js`, `src/serpent.js`, `src/world.js` | The fox and plane, the serpent, the scenery |
| `src/score.js` | Music and sound effects |
| `src/film.js`, `src/main.js` | Rendering a frame, and the player |
| `src/sdf.js`, `src/build.js`, `src/math.js` | Modelling and maths helpers |
