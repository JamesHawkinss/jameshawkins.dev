---
title: Putting Jellyfin on the front of my R720
description: A small Python script that shows active Jellyfin streams on a Dell PowerEdge R720's front LCD
image: /assets/img/posts/r720-jellyfin-lcd.jpg
---

My homelab runs on a Dell PowerEdge R720, and the front of the server has a small LCD that usually shows the hostname or service tag. It can display any text you give it, so I made it show how many people are watching something on my Jellyfin server.

![The R720's front LCD showing "Jellyfin: 1 active"](/assets/img/posts/r720-jellyfin-lcd.jpg)

The whole thing is [one Python script](https://gist.github.com/JamesHawkinss/a3202fb0f955e2ac06ae50da15a25702).

## Counting streams

Jellyfin's API has a `/Sessions` endpoint that lists every connected client. A session with a `NowPlayingItem` has something loaded, and `PlayState.IsPaused` tells you whether it's paused. Counting the sessions that are playing and not paused gives the number of active streams:

```python
def get_active_sessions():
    url = f"{JELLYFIN_URL}/Sessions"
    headers = {"Authorization": f"MediaBrowser Token={JELLYFIN_API_KEY}"}
    try:
        response = requests.get(url, headers=headers, timeout=5)
        response.raise_for_status()
        sessions = response.json()
        active_sessions = [
            s for s in sessions
            if s.get("PlayState", {}).get("IsPaused") == False and s.get("NowPlayingItem")
        ]
        return len(active_sessions)
    except Exception as e:
        print(f"Error getting Jellyfin sessions: {e}")
        return None
```

You'll need an API key, which you can create in the Jellyfin dashboard under API Keys.

## Writing to the LCD

Dell's IPMI extensions let you set the LCD to a user-defined string, and `ipmitool` exposes that as `delloem lcd`:

```sh
ipmitool delloem lcd set mode userdefined "Jellyfin: 2 active"
```

With no `-H` flag, `ipmitool` talks to the local BMC (the iDRAC), so the script has to run on the R720 itself with the IPMI kernel modules loaded. The script wraps that command in `subprocess.run`, and shows `Jellyfin: N/A` when it can't reach Jellyfin, so an API failure doesn't leave an old count on the screen.

## Running it

The script runs once and exits, which makes it a good fit for cron or a systemd timer. Fill in `JELLYFIN_URL` and `JELLYFIN_API_KEY`, install `requests` and `ipmitool`, and schedule it as often as you want the display to refresh.

Now a glance at the front of the server tells me whether anyone's watching something.
