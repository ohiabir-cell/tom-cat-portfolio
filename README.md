# Tom Cat — Character Study No. 001

An interactive fan tribute to animation's most persistent mouse-catcher. The page
is a small editorial exhibit: a hand-built 3D Tom, a mood engine that changes his
face and the stage lighting, a deliberately unscientific skills dossier, and a
four-lane rhythm game built around Liszt's *Hungarian Rhapsody No. 2*.

Everything here is static. No build step, no package manager, no runtime CDN.

## Run it locally

```sh
python3 -m http.server 4173
```

Then open <http://127.0.0.1:4173/>. A local server is required because the page
uses ES modules and loads local font files.

## What's inside

- `index.html` — the exhibit
- `css/style.css` — layout, type, motion, responsive rules
- `js/app.js` — boot sequence, mood engine, accordion, reel, copy-to-clipboard
- `js/scene.js` — the original Three.js cat, assembled from primitives and lathe geometry
- `js/audio.js` — Web Audio piano, meows, and interface ticks
- `js/game.js` — *The Cat Concerto*, a 30-second rhythm game
- `vendor/three.module.min.js` — Three.js 0.169.0, vendored
- `assets/fonts/` — Bricolage Grotesque and Instrument Serif

Sound starts off. It only turns on when you press the sound button, which is also
when the browser lets the audio context start.

## Controls

- Drag the cat to turn him; tap him for a line.
- Mood buttons (or arrow keys while focused) change expression, posture, and light.
- Rhythm game: tap the four lanes, or use `D` `F` `J` `K`.
- The film reel scrolls horizontally; the arrow buttons step one card at a time.

## Notes on the facts

Tom debuted as Jasper in *Puss Gets the Boot* (1940) and was renamed in *The
Midnight Snack* (1941). The classic Hanna-Barbera run produced 114 shorts and
seven Academy Awards. *The Cat Concerto* (1947) won the fourth of those and placed
No. 42 on Jerry Beck's *50 Greatest Cartoons*.

Scores, meters, and quotes on the page are editorial inventions, labelled as
such. The pull quote is not a line from the cartoons.

## Disclaimer

This is an independent, non-commercial fan project. Tom and Jerry are characters
of Turner Entertainment Co. and Warner Bros. Entertainment Inc. It is not
affiliated with or endorsed by Warner Bros. All artwork and code here are original;
no official stills or character art are used.
