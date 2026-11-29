"""Writes the shared tabletop sounds: the chip and disc effects of Connect Four and Reversi, and a gentle background loop.

Everything is synthesized from plain waves with the helpers in make_spynight_sounds.py, so it is original (CC0, like the
rest of the built-in sounds) and there is nothing to license. Usage, from the repository root (needs ffmpeg):

    python3 tv-app/Tools/make_tabletop_sounds.py [names...]

It writes public/builtin-sounds/shared/<name>.mp3 (the website's TV page) and
tv-app/FamilyGameNight/GameNight/Sounds/shared__<name>.m4a (the Apple TV app). The two copies are the same sounds.
  chip       a plastic chip tapped on the board: a column is picked (Connect Four), a disc is picked or placed (Reversi)
  drop       a chip landing at the bottom of its column, with a little bounce (Connect Four)
  flip       a run of discs turning over, one after another (Reversi)
  tabletop   the music that loops under a Connect Four or Reversi game (it can be switched off from the TV's menu)
"""
import os
import subprocess
import sys
import tempfile

from make_spynight_sounds import (SR, ROOT, M4A_DIR, Track, bell, echo, fade_edges, hat, hz, kick, midi, noise, normalize,
                                  pluck, room, tone, write_wav)

MP3_DIR = os.path.join(ROOT, "public", "builtin-sounds", "shared")


def clack(t, at, gain=1.0, pitch=1.0, seed=1):
    """One hard plastic knock: a short bright click on top of a hollow body."""
    t.add(at, noise(0.03, seed, 0.0005, 0.025, highpass=0.7), 0.55 * gain)
    t.add(at, tone(900 * pitch, 0.06, "sine", 0.0008, 0.05, 0.0, 0.01, slide=420 * pitch), 0.7 * gain)
    t.add(at, tone(2300 * pitch, 0.025, "sine", 0.0005, 0.02, 0.0, 0.005), 0.25 * gain)


def chip():
    """A chip tapped on the board: one short knock with a light rattle after it."""
    t = Track(0.22)
    clack(t, 0.0, 1.0, 1.15, 3)
    clack(t, 0.055, 0.35, 1.5, 4)
    return normalize(t.x, 0.8)


def drop():
    """A chip landing: a firm knock, then two smaller bounces and a settle."""
    t = Track(0.6)
    clack(t, 0.0, 1.0, 0.8, 11)
    t.add(0.0, kick(0.18, 150, 70), 0.35)
    clack(t, 0.11, 0.55, 0.9, 12)
    clack(t, 0.19, 0.3, 1.0, 13)
    clack(t, 0.25, 0.14, 1.1, 14)
    return normalize(t.x, 0.85)


def flip():
    """Discs turning over: a swish and then a quick run of five clicks, rising a little, like a row of discs falling."""
    t = Track(0.75)
    t.add(0.0, noise(0.12, 21, 0.01, 0.1, lowpass=0.35), 0.18)
    for k in range(5):
        clack(t, 0.05 + k * 0.085, 0.8 - k * 0.06, 1.0 + k * 0.06, 30 + k)
    t.add(0.0, noise(0.5, 22, 0.02, 0.4, highpass=0.8), 0.04)
    return normalize(t.x, 0.8)


def tabletop():
    """Twelve bars of an easy, warm groove at 92 beats a minute: an electric-piano chord on each bar, a soft walking
    bass, brushed hats and a sparse bell tune. Quiet enough to talk over, and wrapped so the end runs into the start."""
    bpm = 92
    beat = 60 / bpm
    bars = 12
    length = bars * 4 * beat
    tail = 2.5
    t = Track(length + tail)
    # (root MIDI note, chord tones above the root) for each bar: a gentle ii-V-I-vi turnaround.
    prog = [
        ("C3", (4, 7, 11, 14)), ("A2", (3, 7, 10, 14)), ("D3", (3, 7, 10, 14)), ("G2", (4, 7, 10, 14)),
        ("F2", (4, 7, 11, 14)), ("E3", (3, 7, 10, 14)), ("D3", (3, 7, 10, 14)), ("G2", (4, 7, 10, 14)),
        ("C3", (4, 7, 11, 14)), ("A2", (3, 7, 10, 14)), ("D3", (3, 7, 10, 14)), ("G2", (5, 7, 10, 14)),
    ]
    for bar, (root_name, tones) in enumerate(prog):
        r = midi(root_name)
        start = bar * 4 * beat
        # The chord, played twice a bar like a lazy comp: electric piano (a sine with soft partials).
        for k, off in enumerate((0.0, 2.5)):
            for n in tones:
                t.add(start + off * beat, tone(hz(r + 12 + n), 1.6 * beat, "sine", 0.01, 0.9, 0.15, 0.25, harmonics=[(2, 0.28), (3, 0.08)]), 0.05 if k == 0 else 0.04)
        # Bass: root, fifth, octave, fifth.
        for b, n in ((0, 0), (1, 7), (2, 12), (3, 7)):
            t.add(start + b * beat, pluck(hz(r + n - 12 if n else r - 12), 0.5, 0.2), 0.34)
        # Brushes: soft offbeat hats, a gentle kick on one and the "and" of three.
        for k in range(8):
            t.add(start + k * 0.5 * beat, hat(bar * 8 + k, 0.035), 0.06 if k % 2 == 0 else 0.1)
        t.add(start, kick(0.25, 100, 45), 0.28)
        t.add(start + 2.5 * beat, kick(0.2, 90, 45), 0.16)
    # A sparse tune in bells. (beat, note, length in beats)
    tune = [(0, "E5", 1.5), (2, "G5", 1), (3, "E5", 1), (4, "D5", 1.5), (6, "C5", 2), (8, "A4", 1), (9, "C5", 1),
            (10, "D5", 2), (12, "E5", 1.5), (14, "D5", 1), (15, "C5", 1), (16, "D5", 2), (20, "G5", 1.5), (22, "E5", 1),
            (23, "D5", 1), (24, "C5", 2), (28, "A4", 1.5), (30, "C5", 1), (31, "D5", 1), (32, "E5", 1.5), (34, "G5", 1),
            (35, "A5", 1), (36, "G5", 2), (40, "E5", 1.5), (42, "D5", 1), (43, "C5", 1), (44, "D5", 3)]
    for b, name, ln in tune:
        t.add(b * beat, bell(hz(midi(name)), ln * beat + 0.5), 0.1)
    x = room(t.x, 0.28)
    body = x[: int(length * SR)]
    for i, s in enumerate(x[int(length * SR):]):
        if i < len(body):
            body[i] += s
    return normalize(body, 0.7)


LIBRARY = {"chip": chip, "drop": drop, "flip": flip, "tabletop": tabletop}


def main():
    names = sys.argv[1:] or list(LIBRARY)
    os.makedirs(MP3_DIR, exist_ok=True)
    os.makedirs(M4A_DIR, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name in names:
            wav = os.path.join(tmp, f"{name}.wav")
            made = LIBRARY[name]()
            write_wav(wav, made if name == "tabletop" else fade_edges(made))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "96k", os.path.join(MP3_DIR, f"{name}.mp3")], check=True)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "aac", "-b:a", "96k", os.path.join(M4A_DIR, f"shared__{name}.m4a")], check=True)
            print("wrote", name)


if __name__ == "__main__":
    main()
