"""Builds the recorded music and sound effects of the "show" layer and of the games that had none of their own.

Every file comes from a CC0 (public domain) library on GitHub, so it is free to use and to ship:
  - Alvana Audio (https://github.com/seyedpouramir/alvana-audio): HoliznaCC0's music and Kenney's casino and jingle packs
  - Free SFX Library (https://github.com/Robj1925/free-sfx-library), a collection of CC0 packs with each license checked:
    SFX Kit by Wyzowl, Soundkit by Soundza, PlinkFX, sound-cc0 by Code for FUKUI, Ben Burnes' slide whistle pack and
    Kenney's two voice-over packs (from lavender.pet's CC0 collection)
None are recordings of a TV show or a board game. The credits are written beside the files (CREDITS.txt).

Usage, from the repository root (needs ffmpeg, numpy and the internet):

    python3 tv-app/Tools/make_show_sounds.py [names...]      e.g.  show/drumroll  overunder/lobby

Downloads go to a cache folder (GN_SOUND_CACHE, or the system temp folder). Each sound is trimmed, given a short fade,
made mono at 44.1 kHz and levelled (effects about -18 LUFS, announcer lines -16, music -20). Music that loops is cut on
the song's own bars and its end is cross-faded into its start, so the loop has no gap or click.
It writes public/builtin-sounds/<game>/<name>.mp3 (the website's TV page) and
tv-app/FamilyGameNight/GameNight/Sounds/<game>__<name>.m4a (the Apple TV app).
"""
import json
import os
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request

import numpy as np

SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MP3_ROOT = os.path.join(ROOT, "public", "builtin-sounds")
M4A_DIR = os.path.join(ROOT, "tv-app", "FamilyGameNight", "GameNight", "Sounds")
CACHE = os.environ.get("GN_SOUND_CACHE") or os.path.join(tempfile.gettempdir(), "gn-sound-cache")

ALVANA = "https://raw.githubusercontent.com/seyedpouramir/alvana-audio/main/"
FREESFX = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/HEAD/sounds/"
LAV = "lavender-cc0-sounds/"

# ---------------------------------------------------------------------------------------------------------------------
# Effects: name -> (source, options). Sources starting "a:" are Alvana Audio paths, "f:" Free SFX Library paths.
# Options: start (s), length (s, cut with a fade), fade (s), lufs, gain (dB after levelling).
EFFECTS = {
    # The show layer: every game uses these (public/show.js, tv-app GameNight/Display/ShowStage.swift).
    "show/drumroll": ("compose:drumroll", {}),                                        # a snare roll into a cymbal crash (2.2 s)
    "show/riser": ("f:sfx-kit/risers-and-fallers/riser-2s-strong.wav", {"lufs": -20}),
    "show/boom": ("f:sfx-kit/booms-and-bass/boom-hit-strong.wav", {"length": 1.4}),
    "show/slam": ("f:sfx-kit/cinematic-hits/cinematic-drum-big.wav", {"length": 1.8}),
    "show/whoosh": ("f:sfx-kit/whooshes/whoosh-fast-hard.wav", {"lufs": -20}),
    "show/swell": ("f:sfx-kit/reverse-whooshes/reverse-whoosh-medium-strong.wav", {"lufs": -20}),
    "show/cheer": ("f:soundkit/sfx/stadium-crowd-applause.wav", {"length": 3.6, "fade": 1.2}),
    "show/clap": ("f:sfx-kit/celebration/celebration-applause-small.wav", {}),
    "show/laugh": ("f:sound-cc0/wahaha.wav", {"lufs": -19}),
    "show/fail": ("f:" + LAV + "bb - Slide Whistle (Aug 2021)/Fast Drop.wav", {"lufs": -20}),
    "show/flop": ("f:" + LAV + "bb - Slide Whistle (Aug 2021)/Wobble Fall.wav", {"lufs": -20}),
    "show/zoom": ("f:" + LAV + "bb - Slide Whistle (Aug 2021)/Quick Rise.wav", {"lufs": -20}),
    "show/heartbeat": ("compose:heartbeat", {}),
    "show/hurry": ("f:sfx-kit/time/time-clock-fast.wav", {"length": 2.4, "lufs": -21}),
    "show/popper": ("f:sfx-kit/celebration/celebration-popper.wav", {}),
    "show/streak": ("a:sfx/jingle/hit-11.wav", {}),
    "show/leader": ("a:sfx/jingle/sax-03.wav", {}),
    "show/lonewolf": ("a:sfx/jingle/pizzicato-07.wav", {}),
    "show/jackpot": ("a:sfx/jingle/steel-drum-07.wav", {}),
    "show/boing": ("a:sfx/misc/spring-03.wav", {"lufs": -20}),
    "show/gong": ("a:sfx/impact/gong-01.wav", {}),
    "show/coins": ("a:sfx/casino/chips-handle-5.wav", {}),
    # The announcer (Kenney's voice-over packs).
    "show/vo-final-round": ("f:" + LAV + "kenney_voiceoverfighter/Audio/final_round.ogg", {"lufs": -16}),
    "show/vo-winner": ("f:" + LAV + "kenney_voiceoverfighter/Audio/winner.ogg", {"lufs": -16}),
    "show/vo-sudden-death": ("f:" + LAV + "kenney_voiceoverfighter/Audio/sudden_death.ogg", {"lufs": -16}),
    "show/vo-tie-breaker": ("f:" + LAV + "kenney_voiceoverfighter/Audio/tie_breaker.ogg", {"lufs": -16}),
    "show/vo-combo": ("f:" + LAV + "kenney_voiceoverfighter/Audio/combo.ogg", {"lufs": -16}),
    "show/vo-flawless": ("f:" + LAV + "kenney_voiceoverfighter/Audio/flawless_victory.ogg", {"lufs": -16}),
    "show/vo-ready": ("f:" + LAV + "kenney_voiceoverfighter/Audio/ready.ogg", {"lufs": -16}),
    "show/vo-begin": ("f:" + LAV + "kenney_voiceoverfighter/Audio/begin.ogg", {"lufs": -16}),
    "show/vo-tie": ("f:" + LAV + "kenney_voiceoverpack/Male/its_a_tie.ogg", {"lufs": -16}),
    "show/vo-hurry-up": ("f:" + LAV + "kenney_voiceoverpack/Male/hurry_up.ogg", {"lufs": -16}),
    "show/vo-time-over": ("f:" + LAV + "kenney_voiceoverpack/Male/time_over.ogg", {"lufs": -16}),
    "show/vo-congratulations": ("f:" + LAV + "kenney_voiceoverpack/Male/congratulations.ogg", {"lufs": -16}),
    "show/vo-new-record": ("f:" + LAV + "kenney_voiceoverpack/Male/new_highscore.ogg", {"lufs": -16}),
    # Connect Four and Reversi (they replace the synthesized chip, drop and flip): Kenney's casino chips.
    "shared/chip": ("a:sfx/casino/chip-lay-1.wav", {}),
    "shared/drop": ("a:sfx/casino/chips-stack-3.wav", {}),
    "shared/flip": ("a:sfx/casino/chips-handle-5.wav", {}),
    # Last Card: real cards.
    "lastcard/roundstart": ("a:sfx/casino/card-shuffle.wav", {"length": 2.2}),
    "lastcard/lock": ("a:sfx/casino/card-place-1.wav", {}),
    "lastcard/pick": ("a:sfx/casino/card-slide-3.wav", {}),
    "lastcard/strike": ("f:" + LAV + "bb - Slide Whistle (Aug 2021)/Tone Drop Fast.wav", {"lufs": -20}),
    "lastcard/fanfare": ("a:sfx/jingle/sax-07.wav", {}),
    "lastcard/join": ("a:sfx/casino/card-shove-2.wav", {}),
    # Card Golf: real cards.
    "cardgolf/roundstart": ("a:sfx/casino/card-shuffle.wav", {"length": 2.2}),
    "cardgolf/lock": ("a:sfx/casino/card-place-3.wav", {}),
    "cardgolf/pick": ("a:sfx/casino/card-slide-3.wav", {}),
    "cardgolf/reveal": ("a:sfx/casino/card-fan-1.wav", {}),
    "cardgolf/fanfare": ("a:sfx/jingle/steel-drum-07.wav", {}),
    "cardgolf/join": ("a:sfx/casino/card-shove-2.wav", {}),
    # Pie Chase: the die.
    "piechase/pick": ("compose:dice", {}),                                       # the die is rolled
}

# Music: name -> (Alvana id, first bar to use, bars in the loop, lufs). Lobby themes run longer than the beds under play.
MUSIC = {
    "overunder/lobby": ("music/funk/make-money", 4, 40, -20),           # "Make Money", groovy funk
    "overunder/think": ("music/hiphop/hard-mode", 4, 32, -22),          # "Hard Mode", a hip-hop beat under the guessing
    "nobrainer/lobby": ("music/chiptune/npc-theme", 4, 32, -20),        # "NPC Theme", a happy chiptune
    "nobrainer/think": ("music/chiptune/complications", 2, 24, -22),    # "Complications", a quiz-show chiptune
    "piechase/lobby": ("music/funk/eat", 2, 32, -20),                   # "Eat", funk for a bake-off
    "piechase/think": ("music/lofi/new-shoes", 0, 24, -22),             # "New Shoes", warm lo-fi under the questions
    "spynight/lobby": ("music/synthwave/night-life", 0, 32, -20),       # "Night Life", night-time synthwave
    "spynight/think": ("music/horror/floor-1", 0, 24, -23),             # "Floor 1", a creeping mystery bed
    "shared/tabletop": ("music/lofi/something-in-the-air", 4, 24, -23), # "Something In The Air", lo-fi for Connect Four and Reversi
    "lastcard/lobby": ("music/funk/breath", 0, 36, -20),                # "Breath", funk
    "lastcard/think": ("music/hiphop/coins", 0, 24, -22),               # "Coins", a laid-back beat under the card play
    "cardgolf/lobby": ("music/upbeat/earth", 0, 32, -20),               # "Earth", bright pop
    "cardgolf/think": ("music/lofi/creature-comforts", 0, 20, -23),     # "Creature Comforts", easy lo-fi for the course
}


def fetch(src):
    """The local copy of a library file, downloaded once into the cache."""
    kind, path = src.split(":", 1)
    url = (ALVANA if kind == "a" else FREESFX) + urllib.parse.quote(path)
    local = os.path.join(CACHE, kind, path)
    if not os.path.exists(local):
        os.makedirs(os.path.dirname(local), exist_ok=True)
        with urllib.request.urlopen(url) as r, open(local, "wb") as f:
            f.write(r.read())
    return local


def decode(path, start=0.0, length=None):
    """Mono float samples at 44.1 kHz."""
    cmd = ["ffmpeg", "-loglevel", "error", "-ss", str(start), "-i", path]
    if length:
        cmd += ["-t", str(length)]
    cmd += ["-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, check=True, capture_output=True).stdout, dtype=np.float32).copy()


def trim_silence(x, floor_db=-50):
    floor = 10 ** (floor_db / 20)
    loud = np.nonzero(np.abs(x) > floor)[0]
    if not len(loud):
        return x
    return x[max(0, loud[0] - int(0.004 * SR)): loud[-1] + int(0.02 * SR)]


def fade(x, fade_in=0.004, fade_out=0.03):
    x = x.copy()
    a, b = int(fade_in * SR), int(fade_out * SR)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b and b < len(x):
        x[-b:] *= np.linspace(1, 0, b) ** 2
    return x


def mix(parts, total):
    """parts: [(samples, at seconds, gain)] laid out on one track."""
    out = np.zeros(int(total * SR), dtype=np.float32)
    for s, at, g in parts:
        i = int(at * SR)
        n = min(len(s), len(out) - i)
        out[i:i + n] += s[:n] * g
    return out


def compose(name):
    if name == "drumroll":
        roll = fade(decode(fetch("f:soundkit/sfx/snare-drumroll.wav"), 0.0, 2.25), 0.01, 0.06)
        crash = trim_silence(decode(fetch("f:soundkit/sfx/short-crash-cymbal.wav")))
        hit = trim_silence(decode(fetch("f:sfx-kit/booms-and-bass/boom-hit-strong.wav")))[: int(1.2 * SR)]
        # The roll swells toward the hit: the moment of the reveal is 2.2 s in.
        roll *= np.linspace(0.55, 1.0, len(roll)) ** 1.5
        return fade(mix([(roll, 0, 1.0), (crash, 2.2, 0.9), (fade(hit), 2.2, 0.7)], 3.6), 0.005, 0.8)
    if name == "heartbeat":
        beat = trim_silence(decode(fetch("f:plinkfx/alert/heartbeat-1.wav")))
        return mix([(beat, 0.0, 1.0), (beat, 0.26, 0.7), (beat, 0.95, 1.0), (beat, 1.21, 0.7)], 1.85)
    if name == "dice":
        shake = trim_silence(decode(fetch("a:sfx/casino/dice-shake-1.wav")))[: int(0.7 * SR)]
        throw = trim_silence(decode(fetch("a:sfx/casino/dice-throw-1.wav")))
        return mix([(fade(shake, 0.01, 0.1), 0, 0.8), (throw, 0.62, 1.0)], 0.62 + len(throw) / SR + 0.05)
    raise SystemExit(f"nothing to compose called {name}")


def bar_loop(track_id, first_bar, bars):
    """A loop of whole bars, its tail cross-faded into its head so it repeats without a seam."""
    path = fetch("a:" + track_id + ".mp3")
    cues = json.load(open(fetch("a:" + track_id + ".json")))
    marks = cues["bars"]
    bar_len = float(np.median(np.diff(marks)))
    start = marks[min(first_bar, len(marks) - 1)]
    end_bar = first_bar + bars
    end = marks[end_bar] if end_bar < len(marks) else start + bars * bar_len
    xf = min(1.0, bar_len / 2)
    x = decode(path, start, end - start + xf)
    n, k = int((end - start) * SR), int(xf * SR)
    x = x[: n + k]
    if len(x) < n + k:
        x = np.pad(x, (0, n + k - len(x)))
    loop = x[:n].copy()
    ramp = np.linspace(0, 1, k, dtype=np.float32)
    # The first xf seconds hear the tail (what follows the loop's end in the song) fading out under the head fading in.
    loop[:k] = x[:k] * np.sqrt(ramp) + x[n:n + k] * np.sqrt(1 - ramp)
    return loop


def write(name, x, lufs, gain=0.0):
    game, base = name.split("/")
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, "x.f32")
        x.astype(np.float32).tofile(raw)
        wav = os.path.join(tmp, "x.wav")
        level = f"loudnorm=I={lufs}:TP=-1.5:LRA=11" + (f",volume={gain}dB" if gain else "")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", raw,
                        "-af", level, "-ar", str(SR), wav], check=True)
        os.makedirs(os.path.join(MP3_ROOT, game), exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "96k",
                        os.path.join(MP3_ROOT, game, f"{base}.mp3")], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "aac", "-b:a", "96k",
                        os.path.join(M4A_DIR, f"{game}__{base}.m4a")], check=True)
    print(f"{name}: {len(x) / SR:.2f} s")


def build(name):
    if name in MUSIC:
        track, first, bars, lufs = MUSIC[name]
        write(name, bar_loop(track, first, bars), lufs)
        return
    src, o = EFFECTS[name]
    if src.startswith("compose:"):
        x = compose(src.split(":", 1)[1])
    else:
        x = trim_silence(decode(fetch(src), o.get("start", 0.0)))
        if o.get("length"):
            x = x[: int(o["length"] * SR)]
        x = fade(x, 0.003, o.get("fade", 0.03 if not o.get("length") else 0.25))
    write(name, x, o.get("lufs", -18), o.get("gain", 0.0))


if __name__ == "__main__":
    names = sys.argv[1:] or [*EFFECTS, *MUSIC]
    for n in names:
        if n not in EFFECTS and n not in MUSIC:
            raise SystemExit(f"Unknown sound {n}")
        build(n)
