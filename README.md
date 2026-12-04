# am.ry.gd

Public QR link to the live film, same as ma.ry.gd: the station-synced page whose three channels also play on the sculpture, so phones and the sculpture show the same frames at the same moment.

Currently forwards to: https://anthropicmoma-board.web.app/endless/

ma.ry.gd (repo Yure-witch/ma.ry.gd) forwards to the same page. If the live page ever moves, change the URL in `index.html` and `404.html` in both repos, then commit and push. The QR codes never need to change.

## /pres

am.ry.gd/pres/ is the MoMA x Anthropic pitch deck as one static page: the deck artifact's slides and
`deck.css` as they are, its pictures and opening film in `pres/a/`, the speaker notes left out. Arrow
keys, space, a click or a swipe change slides; F is full screen; `#n` opens slide n. `pres/analytics.js`
sends each slide's time to ricky.now's analytics (site `anthropicmoma`, views `/pres/<n>`), shown under
"The presentation" at ricky.now/admin/analytics. ricky.now trusts this origin in `svelte.config.js`.
Rebuilt from the artifact with `build_pres.py` (kept beside the deck's working files, not here).

## Other paths

- `/presentation` forwards to https://anthropicmoma-board.web.app/endless/?ch=1 (for now). Change it in `presentation/index.html`.
