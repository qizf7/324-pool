# 324 Pool

[简体中文](README.md) · **English**

Play 3D eight-ball in a browser or as a WeChat Mini Game. Take on the computer, share a screen with a friend, or invite someone to an online match with a six-digit room code. The game interface is in Chinese. The controls below include the labels you'll see on screen.

![A low-angle view of an online match, lining up a stripe near the top-left corner pocket at 70% power](docs/screenshots/online.png)

| Opening break | Pre-match lobby | Draw with right spin |
| :---: | :---: | :---: |
| ![The cue ball lined up with the rack in a game against the computer](docs/screenshots/break.png) | ![Both seats filled, with one player ready and buttons to copy the code or invitation link](docs/screenshots/room.png) | ![Contact point below and to the right of the cue ball's center](docs/screenshots/draw.png) |

## Take your first shot

1. Clone the repository or download and unzip it. Open the local `index.html` in a WebGL browser. Offline play needs no installation. On a phone held upright, the table rotates to fit the screen.
2. Keep the default aim for the break. Drag the cue on the right down and release to shoot. Drag farther for more power, or slide back to the start before releasing to cancel.
3. Tap the mode name at the bottom left to play against the computer (人机对战), take turns on one screen (同屏双人), or practice (自由练习). In practice, drag the cue ball anywhere and pocket the balls in any order.

## Play with a friend online

### Start the game server on a Mac

Install [Bun](https://bun.sh/), then double-click [启动联机.command](启动联机.command) or run the following command from the project root.

```sh
./启动联机.command
```

Open the HTTPS address printed in the terminal. Your friend can join from a phone browser using the invitation link. Opening the local HTML file directly only enables offline play.

### Invite a player

1. Choose **好友对战** (Play a friend) → **创建房间** (Create room) → **复制邀请链接** (Copy invite link). Send the link to your friend. They can also open the same game URL, select **好友对战** → **输入房间码加入** (Join by code), and enter the six digits.
2. Both players tap **准备** (Ready). The host breaks first. Each turn lasts **60 seconds**, including any time spent placing the cue ball. Running out of time gives the opponent ball in hand.
3. Both players can choose **再来一局** (Rematch) to play again. Players alternate breaks. Online matches disable undo, the options menu keeps the clock running, and leaving an active match counts as a loss.

**If you disconnect, return to the same tab and refresh if needed.** The server holds your seat for **90 seconds** after detecting a disconnect. A shot in motion finishes normally, and the turn clock pauses while the server waits for you. If your opponent is still connected when the grace period ends, you lose the match.

Browsers keep the reconnect token in the tab's `sessionStorage`. WeChat stores it by server address. Share the invitation or room code only with your opponent and keep the token private.

### How long the link works

Keep the Mac awake, online, and running the server. The current address is also in `.runtime/url`. Press Ctrl+C to stop hosting. Restarting clears all rooms and may change the URL.

The launcher tries Cloudflare Quick Tunnel first and falls back to localhost.run if Cloudflare returns HTTP 429. The tunnel forwards only the dedicated game port. If `cloudflared` is missing, the launcher downloads and verifies the Apple Silicon build. On an Intel Mac, install the matching version of `cloudflared` first.

## Controls

| Action | How to play |
| --- | --- |
| Aim | Tap a target ball or drag across the table. The white circle marks the predicted center of the cue ball at impact. A red circle warns that you may hit the wrong ball first. |
| Fine-tune | Drag the scale along the bottom or tap the arrows at either end. |
| Apply spin | Open **击球点** (Contact point). Move the red dot up for follow, down for draw, or sideways for left or right spin. |
| Change the camera | Tap **视角** (View) to cycle through perspective, overhead, and low-angle views. |
| Undo and settings | Against the computer, **撤销** (Undo) takes you back to before your last shot, up to 30 times. In offline play, pause at the top right to restart, toggle aiming aids, or review the rules. |

## Eight-ball rules

- The first legal pot assigns solids and stripes. Keep shooting when you legally pocket a ball from your group.
- A scratch, missing all object balls, or hitting the wrong ball first is a foul. After contact, at least one ball must reach a rail or fall into a pocket. A foul gives the opponent ball in hand. Tap the table to place the cue ball and confirm its position.
- You can play the eight ball on the shot after clearing your group. Pocket it legally to win. You lose if you pocket it early or commit a foul while pocketing it.

The game saves your mode, computer difficulty, sound, camera, and aiming preferences locally. Closing the game discards unfinished offline matches. Online play is limited to games with friends. The game has no random matchmaking or cloud match history.

## WeChat DevTools

Import the project root as a Mini Game (小游戏). Choose your own test AppID and select 不使用云服务 to run without WeChat cloud services. The launcher writes the game URL to `minigame/endpoint.js`. Recompile after the address changes to join the same rooms as browser players.

For local debugging with a temporary domain, you can set `setting.urlCheck` to `false` in your local `project.private.config.json`. This bypasses domain, TLS version, and certificate checks in DevTools. Only connect to your own server while those checks are disabled. Before release, restore validation, use your own Mini Game AppID, and configure an approved WSS domain.

The DevTools simulator has been used to check loading, spin controls, the break, and alternating shots with a browser player. Touch input, frame rate, sound, and safe areas still need testing on physical devices.

## Development and tests

The project has been tested with Node.js 24 and Bun 1.4. After editing the source, rebuild the standalone HTML file and sound effects, then start the server from the project root.

```sh
node build.js
bun server/main.js
```

Open the [local game](http://127.0.0.1:4186/). The server listens on the loopback interface only. To try multiplayer on one computer, create a room in one tab and join from a second tab.

```sh
node --test --test-concurrency=1 tests/*.test.js
```

Tests cover physics, rules, coordinate transforms, turns, room state, reconnection, and WebSocket communication. Network integration tests run on loopback only.

| Module | Responsibility |
| --- | --- |
| [pool.js](minigame/src/pool.js) | Fixed-step physics, collisions, rules, and computer shot selection. Collisions use a 2D plane, quaternions track rolling, and spin effects are approximate. Jump and massé shots are unsupported. |
| [game.js](minigame/src/game.js) | Turns, input, undo, and pause. |
| [gl.js](minigame/src/gl.js) and [ui.js](minigame/src/ui.js) | WebGL rendering of the table, cue, and balls, along with projection, controls, overlays, and scoring. |
| [Browser entry point](browser.js) and [WeChat entry point](minigame/game.js) | Canvas, input, audio, and lifecycle integration. |
| [online.js](minigame/src/online.js) | Shared connection handling, reconnects, aim interpolation, and state synchronization. |
| [main.js](server/main.js) and [rooms.cjs](server/rooms.cjs) | Serve the game and WebSocket endpoint. The server manages seats and clocks, validates actions, resolves shots and fouls, and restores match state on reconnect. |
