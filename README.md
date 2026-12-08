# FreeMusic

Download songs (or videos) from YouTube on an iPhone and play them in VLC, with the screen locked.
Uses [a-Shell](https://apps.apple.com/app/a-shell/id1473805438) (free) to run yt-dlp, and VLC (free) to play.
Personal use.

## One-time setup (in a-Shell)

```
pip install yt-dlp
curl -L -o ~/Documents/getsong.py https://raw.githubusercontent.com/realdoritomaster/FreeMusic/main/getsong.py
pickFolder
```
In the folder picker choose **On My iPhone → VLC**, then:
```
bookmark vlc
```

## Use it

```
jump vlc
python3 ~/Documents/getsong.py despacito luis fonsi
```

| Command | What it does |
|---|---|
| `python3 ~/Documents/getsong.py SONG NAME` | Top search result, as audio (m4a) with cover art |
| `python3 ~/Documents/getsong.py LINK` | That video's audio; a playlist link gets the whole playlist |
| `python3 ~/Documents/getsong.py -n 3 SONG NAME` | Top 3 results |
| `python3 ~/Documents/getsong.py -v SONG NAME` | Video (mp4, up to 1080p) instead of audio |
| `python3 ~/Documents/getsong.py --plain SONG NAME` | No cover art or tags |

Already-downloaded songs are skipped. When downloads start failing, run `pip install -U yt-dlp`.

## Shortcuts

**Get Song:** Shortcuts → **+** → name it **Get Song** → ⓘ → turn on **Show in Share Sheet** (accept URLs and Text).
If there's no input: **Ask For**. Then add a-Shell's **Execute Command** with two lines:
```
jump vlc
python3 ~/Documents/getsong.py "Shortcut Input"
```
(insert the **Shortcut Input** variable where it says Shortcut Input, keeping the quotes).
If it prints `Usage: jump bookmarkName`, change the first line to `cd ~vlc`.

**Get Video:** hold **Get Song** → **Duplicate** → rename to **Get Video**, and change the second line to
`python3 ~/Documents/getsong.py -v "Shortcut Input"`.

## Test page

`index.html` is the throwaway web-app feasibility test from earlier; it isn't needed for the above.
