# MiniBlox

A small Roblox-like multiplayer 3D world that runs in the browser (phone and computer).

## Run it on a computer
```
npm install
npm start
```
Open http://localhost:3000 in two tabs to see two players.

## Put it online (works from a phone)
Vercel cannot run the WebSocket server, so use a host that runs Node:
1. Upload this folder to a GitHub repo.
2. On Render (or Railway), create a new Web Service from that repo.
   - Build command: `npm install`
   - Start command: `npm start`
3. Open the URL it gives you. Share it so others can join.

The server serves the game page and the multiplayer connection from the same address, so nothing else needs setting up.

## Controls
- Phone: left stick moves, drag the screen to look, Jump button, chat button.
- Computer: WASD or arrows, Space to jump, drag mouse to look, scroll to zoom, Enter to chat.

## Files
- `server.js`: WebSocket server (players, positions, chat) and file hosting
- `public/index.html`: the whole client (world, avatars, controls, networking)

## Notes
Movement is client-trusted for now (the server only clamps positions to the map). Anti-cheat comes later.
