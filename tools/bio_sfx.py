"""Synthesise the bio-mutant weapon sounds (original, procedural) -> assets/sfx/bio_<name>__<n>.ogg (mono Opus).

  bio_spit     Spit Gland shot: a wet hawk of acid, small throat thump, popping bubbles
  bio_glob     Gutburst shot: a heavy retching splurt, sub thump and a gurgle
  bio_pod      Spore Mortar shot: a hollow fleshy "thoonk" as the pod is launched
  bio_squirt   Hivelash stream: short pressurised squirts
  bio_claw     Chitin Claw swing: a whoosh with clicking chitin
  bio_reload   bio reload: slurp, gurgle, suction pop, a crack of chitin settling
  bio_sizzle   acid eating flesh: fizz and crackle
  bio_splat    goo / pod impact: a wet splat with bubbles

Three variations each (picked at random by the game). Run:  python3 tools/bio_sfx.py
"""
import os, subprocess, tempfile
import numpy as np
from scipy.signal import butter, sosfilt
import scipy.io.wavfile as wf

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sfx')
rng = np.random.default_rng(11)


def T(d): return np.arange(int(SR * d)) / SR
def white(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'highpass', fs=SR, output='sos'), x)
def env(n, a, d):  # attack (s), exponential decay time constant (s)
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def place(buf, x, at):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += x[:n]


def sweep_noise(d, f0, f1, q=0.35):
    """Noise through a band that slides from f0 to f1: the squelchy 'formant' of wet sounds (block-wise filter)."""
    n = int(SR * d); x = white(n); out = np.zeros(n); B = 512
    for i in range(0, n, B):
        f = f0 * (f1 / f0) ** (i / n); lo, hi = max(40, f * (1 - q)), min(SR / 2 - 100, f * (1 + q))
        out[i:i + B] = bp(x[max(0, i - 2048):i + B], lo, hi)[-len(x[i:i + B]):]
    return out


def bubble(f0, d=0.04, rise=2.2):
    """A bubble pop: a sine whose pitch shoots up as it decays (Minnaert-style)."""
    t = T(d); f = f0 * (1 + (rise - 1) * t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / (d * 0.35))


def thump(f0, f1, d, a=0.002):
    t = T(d); f = f1 + (f0 - f1) * np.exp(-t / (d * 0.2)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), a, d * 0.35)


def gurgle(d, rate=22, f=500):
    t = T(d); am = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * (rate + 6 * np.sin(2 * np.pi * 3 * t)) * t))
    return bp(white(len(t)), f * 0.5, f * 1.6) * lp(am, 60) * env(len(t), 0.01, d * 0.5)


def bubbles(buf, at, n, lo, hi, spread):
    for _ in range(n): place(buf, bubble(rng.uniform(lo, hi), rng.uniform(0.02, 0.06)) * rng.uniform(0.2, 0.5), at + rng.uniform(0, spread))


def fin(x, peak=0.9):
    x = np.tanh(x / (np.abs(x).max() + 1e-9) * 1.6); x = x / (np.abs(x).max() + 1e-9) * peak
    fade = int(SR * 0.01); x[-fade:] *= np.linspace(1, 0, fade); return x


def spit(v):
    b = np.zeros(int(SR * 0.45)); p = 1 + v * 0.08
    place(b, sweep_noise(0.16, 2800 * p, 700 * p) * env(int(SR * 0.16), 0.004, 0.06) * 1.2, 0)
    place(b, thump(220 * p, 90, 0.09) * 0.7, 0)
    bubbles(b, 0.04, 5, 500, 1300, 0.2)
    return fin(b)


def glob(v):
    b = np.zeros(int(SR * 0.7)); p = 1 + v * 0.06
    place(b, lp(white(int(SR * 0.3)), 1400) * env(int(SR * 0.3), 0.005, 0.1) * 1.3, 0)
    place(b, sweep_noise(0.25, 1200 * p, 300 * p, 0.5) * env(int(SR * 0.25), 0.01, 0.09), 0.01)
    place(b, thump(140 * p, 55, 0.25) * 1.2, 0)
    place(b, gurgle(0.35, 26, 420) * 0.6, 0.12)
    bubbles(b, 0.08, 9, 250, 900, 0.4)
    return fin(b)


def pod(v):
    b = np.zeros(int(SR * 0.6)); p = 1 + v * 0.07
    place(b, thump(260 * p, 70, 0.3) * 1.3, 0)
    place(b, bp(white(int(SR * 0.12)), 300, 900) * env(int(SR * 0.12), 0.002, 0.04) * 0.7, 0)
    place(b, sweep_noise(0.2, 600 * p, 1800 * p) * env(int(SR * 0.2), 0.02, 0.06) * 0.5, 0.05)
    bubbles(b, 0.12, 4, 200, 500, 0.3)
    return fin(b)


def squirt(v):
    b = np.zeros(int(SR * 0.16)); p = 1 + v * 0.1
    place(b, sweep_noise(0.1, 3600 * p, 1500 * p, 0.3) * env(int(SR * 0.1), 0.003, 0.035), 0)
    place(b, thump(300 * p, 140, 0.05) * 0.4, 0)
    place(b, bubble(rng.uniform(700, 1200), 0.03) * 0.4, 0.03)
    return fin(b, 0.8)


def claw(v):
    b = np.zeros(int(SR * 0.4)); p = 1 + v * 0.08; n = int(SR * 0.22)
    w = sweep_noise(0.22, 500 * p, 2600 * p, 0.6); e = np.sin(np.linspace(0, np.pi, n)) ** 2
    place(b, w * e * 0.9, 0)
    for k in range(4): place(b, bp(white(int(SR * 0.012)), 3000, 6500) * env(int(SR * 0.012), 0.0005, 0.003) * 1.2, 0.03 + k * rng.uniform(0.02, 0.04))
    place(b, sweep_noise(0.12, 1500, 500) * env(int(SR * 0.12), 0.003, 0.04) * 0.4, 0.17)
    return fin(b)


def reload(v):
    b = np.zeros(int(SR * 1.1)); p = 1 + v * 0.05
    place(b, sweep_noise(0.3, 400 * p, 1600 * p, 0.45) * env(int(SR * 0.3), 0.06, 0.15) * 0.8, 0)    # slurp in
    place(b, gurgle(0.4, 18, 380) * 0.7, 0.22)
    bubbles(b, 0.25, 7, 220, 700, 0.35)
    pop = bubble(900 * p, 0.06, 0.35); place(b, pop * 0.8, 0.68)                                       # suction pop (falling)
    for k in range(3): place(b, bp(white(int(SR * 0.015)), 2500, 6000) * env(int(SR * 0.015), 0.0005, 0.004) * 1.1, 0.82 + k * 0.025)  # chitin settles
    place(b, thump(180, 80, 0.1) * 0.5, 0.82)
    return fin(b, 0.85)


def sizzle(v):
    d = 0.6; b = np.zeros(int(SR * d))
    place(b, hp(white(len(b)), 3000) * env(len(b), 0.01, 0.2) * 0.35, 0)
    for _ in range(40):
        at = rng.uniform(0, d * 0.8) ** 1.4; c = hp(white(int(SR * 0.004)), 2000) * env(int(SR * 0.004), 0.0002, 0.0012)
        place(b, c * rng.uniform(0.3, 1.0) * np.exp(-at * 3), at)
    bubbles(b, 0.0, 4, 900, 1800, 0.3)
    return fin(b, 0.7)


def splat(v):
    b = np.zeros(int(SR * 0.5)); p = 1 + v * 0.08
    place(b, lp(white(int(SR * 0.2)), 1800) * env(int(SR * 0.2), 0.001, 0.05) * 1.3, 0)
    place(b, sweep_noise(0.2, 900 * p, 250 * p, 0.5) * env(int(SR * 0.2), 0.003, 0.07), 0)
    place(b, thump(160 * p, 60, 0.15), 0)
    bubbles(b, 0.05, 8, 300, 1100, 0.35)
    return fin(b)


SOUNDS = {'spit': spit, 'glob': glob, 'pod': pod, 'squirt': squirt, 'claw': claw, 'reload': reload, 'sizzle': sizzle, 'splat': splat}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        for name, fn in SOUNDS.items():
            for v in range(3):
                x = fn(v - 1); w = os.path.join(td, f'{name}{v}.wav'); wf.write(w, SR, (x * 32767).astype(np.int16))
                dst = os.path.join(OUT, f'bio_{name}__{v}.ogg')
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-ac', '1', '-c:a', 'libopus', '-b:a', '40k', dst], check=True)
                print(dst, os.path.getsize(dst))
