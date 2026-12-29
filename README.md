<img src="static/img/logo.png" alt="Dominosito" width="180" />

# Dominosito

Domino P2P for 2-4 players. No ads, no sign-up, nothing else.

## Commands

Run `make help` to list the available targets.

## Run locally

```bash
make container-up
```

Open `http://localhost:8090` and play.

Without Docker:

```bash
make serve
```

## How players connect without an account

- One player creates a room and tells the others its name. The rest pick Join and type the same name.
- The browsers talk to each other directly. No server stores or relays the game.
- To meet, they only need a public switchboard that introduces players and a Google service that helps them find each other behind their routers. Nothing else leaves the room.
- The player who created the room keeps the game state and decides what is valid. Everyone else sends moves and gets the updated board.
- No accounts, no database. Name, avatar emoji and language stay in this browser.

Everyone needs internet access. Nothing to install.

## Privacy and telemetry

No telemetry or analytics today. If added later, it will only count how many people use the app, with no game data or profiles.

## Tests

```bash
make test
```

## Publishing

`.github/workflows/pages.yml` deploys `static/` to GitHub Pages on each push to `main`.

---

From Canary Islands 🇮🇨 with love ❤️
