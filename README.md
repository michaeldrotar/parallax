# Parallax Ascension

An idle incremental game with real active play. It starts as a paddle and a ball in the dark and travels deep into a rich, vibrant universe. Each of its ten phases plays like a new game and builds on the ones before it. It runs in the browser on desktop and phone, and saves up the time it is closed for the player to spend.

## Run

```sh
npm install
npm run dev    # http://localhost:5291, and /play for the game
```

`npm run build` writes the front page and the game to `dist`. `npm start` previews that build at the local address above. [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing) publishes `main` to [parallaxascension.stayputgames.com](https://parallaxascension.stayputgames.com) every night.

Once `/play` has been open in a browser, it also opens and plays there without internet, from the [copy that Stubworks keeps](https://github.com/michaeldrotar/stubworks#play-without-internet). It holds the whole game except the clips in free play. Pictures whose names are put together in code are listed in [`vite.config.ts`](vite.config.ts).

## Preview any moment

Add `?dev` to the game's address for a bar that jumps between phases, or go straight to one: [`/play?dev&phase=7&at=0.6`](http://localhost:5291/play?dev&phase=7&at=0.6) is the seventh phase, 60% of the way through. Previews keep their own save, and a refresh carries on from there. On the website this works only while an admin is signed in, and does nothing for anyone else. They can open it from [`/admin`](https://github.com/michaeldrotar/stay-put-games#admin-pages).

## Controls

Mouse, touch, keyboard and controller can each do everything, and the hints on the screen follow whichever was used last. Arrow keys or WASD play the scene; Enter or Space presses. `E` opens the star map, `R` the build panel, `J` the journal, `M` mutes everything, and `H` opens the guide, which lists the rest. Wherever there are tabs, Tab and Shift+Tab move between them like a controller's shoulder buttons, the arrow keys move inside one, and Escape closes or goes back. With nothing to close, Escape opens the settings. On the rings of The Loop and The Reactor, left and right go round, up and down move through the choices, and number keys pick one at once. In the star map, up and down move through a list, left and right change tabs, Enter lights the selected star or uses the selected power, and WASD moves over the map. Clicking a star on the map selects it. In the first three phases the paddle follows the mouse, which Settings can turn off.

On a controller, by its Xbox names:

| Button | What it does |
| --- | --- |
| Left stick | Play the scene; on the star map, go from star to star |
| D-pad | Play the scene; in a panel or list, move through it |
| A | The scene's action; confirm in menus |
| B | Cancel; back in menus |
| X | Open the build panel; swap on the reactor's ring |
| Y | Open the star map |
| LB, RB | Previous and next tab |
| LT | Hold to speed up time |
| RT | The scene's action while a panel is open |
| Right stick | Scroll; zoom the star map |
| View | Go to the other buttons on the screen, such as Help and Journal |
| Menu | Settings, where the sound can be muted |

In menus, Nintendo controllers confirm with A on the right and go back with B at the bottom. While playing, every controller has the scene's action at the bottom. `src/ui/face.ts` decides which of these a press means, and `src/ui/pad.ts` turns the buttons into what the keys do.

## Phases

| | Phase | The player's part |
| --- | --- | --- |
| 1 | The Dark | Meet the ball |
| 2 | The Court | Reach the ball, tire, recover, score, find the first motes |
| 3 | The Rally | Keep the ball going together, through motes |
| 4 | The Loop | Arrange beats into a loop, bend the balls with gravity |
| 5 | The Reactor | Build a ring of segments and set its drive |
| 6 | The Gathering | Grow matter by kind, time each collapse |
| 7 | The Sphere | Lay out panels, steer light with mirrors |
| 8 | The Red Giant | Share pressure between shells, breathe with the star |
| 9 | The Supernova | Shape gas into new stars |
| 10 | The Black Hole | Give up every constellation, in a chosen order |

Then the player falls in and wakes in the dark, with echoes to spend on dark stars. Each one adds a way to play and constellations of its own.

## How the numbers work

Energy per second is the phase's base price × the energy stat × the output of the phase's engine. Playing pays in seconds of progress, so an hour of good play is worth about a day away in every phase.

Prices are generated. `npm run balance` has a reference player live through five lives on the schedule in [`scripts/balance.ts`](scripts/balance.ts), and prices each star at what the player holds when it is due. Run it after changing stars or engines, then check it with `npm run pacing`, which plays the game as four kinds of people. `npm run pacing -- opening` does the same for the time at the paddle.

Each constellation is one way to play its phase, and a gate needs all of them with every star at full brightness. Its stars strengthen particular parts, layouts or timing, so what a star is worth depends on what the player has built. The game keeps the size and the power of a constellation to itself until its last star is lit. Plain energy is rare and small. `npm run choices -- 5` buys every star within reach at several moments of a phase and shows what each does to the output. New parts and slots are priced higher, and help for playing by hand lower.

Choices between bonuses come from powers, in [`src/data/constellations.ts`](src/data/constellations.ts), and can be switched at any time in the star map:

- A finished constellation gives a **star power** for the rest of its phase: one of two options, or of three in many later ones. The first option is the default and must never upset what the player has built.
- Leaving a phase folds its star powers into one **constellation power** that lasts for the rest of the life. From The Sphere on, and in every later life, each offers a third option.

Each option has its own icon and colour, in [`src/data/emblems.ts`](src/data/emblems.ts). The option in use colours its constellations on the map, so that a picture of the map shows how somebody plays.

Options are written so that the best one moves: some depend on how far the phase has come, on what else is chosen, or do something different in each phase. `npm run powers -- 5` ranks every option at several moments of a phase. Run it after `npm run balance`.

From The Loop on, time away is saved in full and never runs out. Holding `T`, or the button that shows it, runs the game forward faster and faster, and slows down whenever something new comes within reach. It runs the same engines in the same small steps as a game that was left open, so it earns the same: nothing in a scene pays while nobody plays it.

Once The Loop has begun, the journal offers **free play** in any earlier phase, and in later lives in all of them. Everything in the phase is unlocked and nothing is bought. The star map turns stars, constellations and powers on and off, and the build panel sets how far along the scene looks. The player's own game stands still and counts the time as time away. Only achievements reach it from free play.

Feats, in [`src/data/feats.ts`](src/data/feats.ts), are goals for playing by hand. Each adds 10% to all energy in its own phase only.

Achievements, in [`src/data/firsts.ts`](src/data/firsts.ts), each add 2% to all energy for good. The journal groups them by phase. Those for playing by hand count across every life, and one that was missed can still be earned in free play.

## Code

| Path | Contents |
| --- | --- |
| `src/core` | Rules, time, saves; free of the DOM |
| `src/data` | Stars and their effects, story, achievements, generated sky and prices |
| `src/phases` | One folder per phase: engine, scene and panel |
| `src/scenes`, `src/gfx` | Scene host and the WebGL 2 renderer |
| `src/ui` | Interface, star map and story |
| `src/audio` | Synthesised sound, and what each phase's music is made of |
| `src/site`, `index.html`, `privacy/index.html` | The front page and the privacy page |

`npm test` runs the tests, `npm run engine -- 5` prints how one phase's engine grows, `npm run sky` rebuilds the map from `scripts/figures.json`, and `npm run media` records the front page's videos and `public/media/demo.mp4`, the demo that the [Stay Put Games](https://www.stayputgames.com) homepage plays.

## Counting visits and play

[count.js](https://github.com/michaeldrotar/stay-put-games#count-visits-and-play) from stayputgames.com counts visits, play time, frame rate and errors without cookies, on the live site only. [`vercel.json`](vercel.json) passes `/ingest` on to PostHog, which keeps the counts. [`privacy/index.html`](privacy/index.html) tells players what is counted, so update it whenever that changes.

The game adds these events through [`src/core/report.ts`](src/core/report.ts). Each also says how many seconds had been `played` since the page opened. Never send a name, a save or anything typed.

| Event | When | Properties |
| --- | --- | --- |
| `game_started` | The game opens | `phase`, `life`, `returning` |
| `phase_reached` | A new phase begins | `phase`, `life`, `days` since the save began, `powers` in use in the phase before, as constellation and option |
| `constellation_finished` | Its last star is lit | `constellation`, `phase`, `life` |
| `feat_reached` | A feat is reached | `feat`, `phase`, `life` |
| `life_started` | The player falls in and wakes | `phase`, `life` |
| `free_play_started` | Free play opens | `phase` |
| `game_left` | Leaving, from count.js | adds `phase`, `life`, `progress` through the phase, `free_play`, `opened` |

## Saves

One save in the browser's local storage. Settings has a code to back it up or move it to another device. Free play is kept beside it.

Players who sign in, in Settings or on the homepage, also keep the save in their [Stay Put Games account](https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account), through [`src/ui/online.tsx`](src/ui/online.tsx). Free play and the settings stay on the device. The game is put away when its player signs out and comes back when they sign in again. Settings says so.

- **Time is not progress.** A save earns the same whichever device it waits on, so `deeds` in [`src/core/save.ts`](src/core/save.ts) leaves out everything that time alone changes. A device that only waited goes on with the newer save without a question. Something new that players can change has to show up in `deeds`. Whatever they work in a panel counts through `moves`.
- **A first life that is still in The Dark is not a game yet**, so it never takes the place of one.
- **A save that replaces another**, such as from a code, an old address or after damage, calls `apart`, so that the player is asked before it replaces the one in the account.

A game that starts without a connection keeps trying to reach the account, and goes on from there once it can. Until then, a line under the energy tells players who have an account that their game is safe on this device. If their sign-in ran out, it tells them to sign in again to save online. Whatever else needs a connection goes through [`src/ui/out.ts`](src/ui/out.ts), so that the game says so instead of leaving for a page that isn't there.

To try it locally, run the studio site and its save store as that link describes, then start the game with `VITE_ACCOUNT` set to the address of the local `account.js`.

The game has been at michaeldrotar.com/parallax and then at parallax.stayputgames.com. Old links still work and bring the save along, one address at a time. When someone opens `/play` here, the game also asks parallax.stayputgames.com for its save in a hidden frame, until it has had an answer. A first game waits two seconds at most. [`vercel.json`](vercel.json) answers parallax.stayputgames.com with [`moved/index.html`](moved/index.html), which sends the player on, and every page here takes in what it sends. The rules are in [`src/moved.ts`](src/moved.ts).

Only the window that plays puts that save in place, in [`src/ui/older.tsx`](src/ui/older.tsx). If there is a game here already, the player chooses, and can go back to the other one in Settings.

Only one window plays at a time, so that a save cannot earn twice ([`src/ui/seat.ts`](src/ui/seat.ts)). Any other runs nothing until the first closes or the player chooses to play there, and only then reads the save. Previews with `?dev` are exempt.

Zoomed right in, a few lit stars come apart into the two that they really are. The second is only to look at, and selecting it explains the pair. They are in [`src/data/twins.ts`](src/data/twins.ts).

Star sizes and colours follow the real stars' brightness and colour. Constellation figures are from [d3-celestial](https://github.com/ofrohn/d3-celestial), under the BSD 3-Clause licence, and power icons are from [Lucide](https://lucide.dev), under the ISC licence.

## Copyright

© 2026 Michael Drotar. All rights reserved. You're welcome to read the code, but not to copy or reuse it. Third-party parts keep their own licenses, listed in [licences.txt](public/licences.txt).
