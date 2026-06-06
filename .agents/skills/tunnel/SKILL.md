---
name: tunnel
description: Start an Expo tunnel server and output the exp:// URL for remote device testing. Use when the user says "run tunnel", "start tunnel", "give me the tunnel link", or "/tunnel".
---

# tunnel

Start a tunnel server so Zey can test the native app on a real device via Expo Go.

## Usage

```
/tunnel
/tunnel 8082          # optional port (default 8082; 8081 is usually taken by web preview)
```

## How it works

The Expo web preview already holds port 8081. The tunnel runs on 8082.
The tunnel URL lives in the **native manifest** — not in the terminal TUI output.
After the server starts, query `http://localhost:PORT/` with `Expo-Platform: ios`
to get JSON containing `hostUri`. The exp:// URL is `exp://` + hostUri.

## Steps

### 1 — Pick port

Default to `8082`. If the user passed a port argument, use that.

### 2 — Start tunnel in background

```bash
cd "C:\Users\ZEY\Desktop\tempo\mobile" && npx expo start --tunnel --port 8082
```

Run with `run_in_background: true`. The process will log "Tunnel ready." when up.

### 3 — Wait for tunnel to be ready

Sleep ~20 seconds, then read the background task output file and confirm
"Tunnel ready." appears. If not ready after 30s, sleep another 10s and check again.
Do not poll in a tight loop — one or two checks is enough.

### 4 — Extract the URL

```bash
curl -s -H "Expo-Platform: ios" http://localhost:PORT/ | python3 -c "
import json, sys
d = json.load(sys.stdin)
host = d.get('extra', {}).get('expoClient', {}).get('hostUri', '')
if not host:
    host = d.get('extra', {}).get('expoGo', {}).get('debuggerHost', '')
print('exp://' + host)
"
```

### 5 — Output to user

Give the user exactly two things:
1. The `exp://` URL to paste into Expo Go → Enter URL manually
2. A one-liner reminder: "Open Expo Go → tap Enter URL manually → paste the URL above"

If the manifest curl returns HTML instead of JSON, the bundler isn't ready yet —
wait another 10s and retry once.

## Failure modes

| Symptom | Fix |
|---------|-----|
| "Port 8082 is being used" | Use `--port 8083` (or kill the process holding 8082) |
| `curl` returns HTML | Bundler still starting — wait 10s and retry |
| "Tunnel failed: remote gone away" | Ngrok outage — check https://status.ngrok.com/ and retry |
| hostUri is empty string | Try the `debuggerHost` field in `extra.expoGo` instead |

## Notes

- The tunnel URL changes every session — it is not stable across restarts.
- Metro HMR works over the tunnel, so saved file changes will hot-reload on device.
- The web preview at port 8099 runs independently; both can be alive at once.
- `pointerEvents` deprecation warnings in the console are harmless — ignore them.
