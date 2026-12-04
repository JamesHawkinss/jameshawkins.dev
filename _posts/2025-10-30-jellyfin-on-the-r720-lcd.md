---
title: putting jellyfin on the front of my r720
description: a small python script that shows active jellyfin streams on a dell poweredge r720's front lcd
image: /assets/img/posts/r720-jellyfin-lcd.jpg
---

my homelab runs on a dell poweredge r720, and the front of the server has a small lcd that usually shows the hostname or service tag. it can display any text you give it, so i made it show how many people are watching something on my jellyfin server.

![the r720's front lcd showing "Jellyfin: 1 active"](/assets/img/posts/r720-jellyfin-lcd.jpg)

the whole thing is [one python script](https://gist.github.com/JamesHawkinss/a3202fb0f955e2ac06ae50da15a25702){:target="_blank" rel="noopener"}.

## counting streams

jellyfin's api has a `/Sessions` endpoint that lists every connected client. a session with a `NowPlayingItem` has something loaded, and `PlayState.IsPaused` tells you whether it's paused. counting the sessions that are playing and not paused gives the number of active streams:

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

you'll need an api key, which you can create in the jellyfin dashboard under api keys.

## writing to the lcd

dell's ipmi extensions let you set the lcd to a user-defined string, and `ipmitool` exposes that as `delloem lcd`:

```sh
ipmitool delloem lcd set mode userdefined "Jellyfin: 2 active"
```

with no `-H` flag, `ipmitool` talks to the local bmc (the idrac), so the script has to run on the r720 itself with the ipmi kernel modules loaded. the script wraps that command in `subprocess.run`, and shows `Jellyfin: N/A` when it can't reach jellyfin, so an api failure doesn't leave an old count on the screen.

## running it

the script runs once and exits, which makes it a good fit for cron or a systemd timer. fill in `JELLYFIN_URL` and `JELLYFIN_API_KEY`, install `requests` and `ipmitool`, and schedule it as often as you want the display to refresh.

now a glance at the front of the server tells me whether anyone's watching something.
