#!/bin/sh
''''python3 "$0" "$@"; exit $? #'''
# The two lines above let this file run even if started without python3 in front.
"""getsong: download songs (or videos) from YouTube into the current folder.

Made for a-Shell on iPhone, saving into VLC's folder.

Usage (in a-Shell, after `jump vlc`):
    python3 ~/Documents/getsong.py despacito luis fonsi
    python3 ~/Documents/getsong.py https://youtu.be/kJQP7kiw5Fk
    python3 ~/Documents/getsong.py -n 3 lofi beats         top 3 search results
    python3 ~/Documents/getsong.py -v despacito            video (mp4) instead of audio
    python3 ~/Documents/getsong.py --plain despacito       skip cover art and tags

Anything that isn't a link is searched on YouTube. A playlist link downloads the
whole playlist. Songs already downloaded are skipped (see the archive files in
~/Documents). Update the downloader with:  pip install -U yt-dlp
"""
import argparse
import os
import sys

HOME_DOCS = os.path.expanduser("~/Documents")
AUDIO_ARCHIVE = os.path.join(HOME_DOCS, "ytdlp-archive.txt")
VIDEO_ARCHIVE = os.path.join(HOME_DOCS, "ytdlp-archive-video.txt")

# Plain AAC audio (itag 140) first: it needs no converting and plays everywhere.
AUDIO_FORMAT = "140/bestaudio[ext=m4a]/bestaudio"
# H.264 video up to 1080p plus AAC audio, merged into an mp4 that iOS and VLC play.
VIDEO_FORMAT = (
    "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]"
    "/b[ext=mp4]"
    "/bv*[height<=1080]+ba/b"
)
TAG_ARGS = ["--embed-metadata", "--embed-thumbnail", "--convert-thumbnails", "jpg"]


def parse_args(argv):
    p = argparse.ArgumentParser(
        prog="getsong",
        description="Download songs or videos from YouTube into the current folder.",
    )
    p.add_argument("query", nargs="+", help="song name, or one or more YouTube links")
    p.add_argument("-v", "--video", action="store_true", help="download video (mp4) instead of audio")
    p.add_argument("-n", type=int, default=1, metavar="N", help="download the top N search results (default 1)")
    p.add_argument("--plain", action="store_true", help="skip cover art and tags")
    p.add_argument("--to", metavar="DIR", help="save into DIR instead of the current folder")
    p.add_argument("--dry-run", action="store_true", help=argparse.SUPPRESS)
    return p.parse_args(argv)


def targets(words, n):
    """Links are downloaded as given; anything else becomes one YouTube search."""
    links = [w for w in words if w.startswith(("http://", "https://"))]
    if links:
        return links
    query = " ".join(words).strip()
    return [f"ytsearch{max(1, n)}:{query}"]


def build_argv(opts, with_tags=True):
    argv = [
        "-f", VIDEO_FORMAT if opts.video else AUDIO_FORMAT,
        "--no-mtime",
        "--download-archive", VIDEO_ARCHIVE if opts.video else AUDIO_ARCHIVE,
        "-o", "%(title)s [%(id)s].%(ext)s",
        "--trim-filenames", "150",
    ]
    if opts.video:
        argv += ["--merge-output-format", "mp4"]
    if opts.to:
        argv += ["-P", os.path.expanduser(opts.to)]
    if with_tags and not opts.plain:
        argv += TAG_ARGS
    return argv + ["--"] + targets(opts.query, opts.n)


def run_ytdlp(argv):
    import yt_dlp  # imported late so --help works even before yt-dlp is installed

    try:
        yt_dlp.main(argv)
    except SystemExit as e:
        return e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
    return 0


def main(argv=None):
    opts = parse_args(sys.argv[1:] if argv is None else argv)
    if not " ".join(opts.query).strip():
        print("Give a song name or a YouTube link.")
        return 2
    first = build_argv(opts, with_tags=True)
    if opts.dry_run:
        print(first)
        return 0
    try:
        import yt_dlp  # noqa: F401
    except ImportError:
        print("yt-dlp isn't installed. Run:  pip install yt-dlp")
        return 3

    where = os.path.expanduser(opts.to) if opts.to else os.getcwd()
    print(f"Saving to: {where}")
    code = run_ytdlp(first)
    if code != 0 and not opts.plain:
        print("\nSomething failed. Trying once more without cover art and tags...")
        code = run_ytdlp(build_argv(opts, with_tags=False))
    if code == 0:
        print("\nDone. Open VLC to play it.")
    else:
        print(f"\nDownload failed (code {code}). If this keeps happening, run:  pip install -U yt-dlp")
    return code


if __name__ == "__main__":
    sys.exit(main())
