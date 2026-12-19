"""Synthesise the ambient beds (original, procedural) -> assets/sfx/amb_<name>__0.ogg (mono Opus).

  amb_rain   steady rain: hiss, close drops, patter on metal
  amb_city   the city far off: low rumble, traffic swells passing, distant horns, a train
  amb_drip   sewer tunnel: echoing drips, trickling water, a slow wet rumble
  amb_wind   high-altitude wind: gusting, whistling through railings
  amb_vent   industrial air handling: fan hum, duct roar, the odd rattle

The game loops them (Audio2.makeLoop crossfades the ends) under its live ambience in src/20_audio.js.
    python3 tools/amb_synth.py
"""
import os, subprocess, tempfile
import numpy as np
from scipy.signal import lfilter, butter, sosfilt
import scipy.io.wavfile as wf

SR = 22050
DUR = 24
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sfx')
rng = np.random.default_rng(7)
N = SR * DUR
t = np.arange(N) / SR


def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, order=2): return sosfilt(butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, order=2): return sosfilt(butter(order, f, 'highpass', fs=SR, output='sos'), x)
def white(n=N): return rng.standard_normal(n).astype(np.float32)
def brown(n=N):
    b = np.cumsum(white(n)); b = hp(b, 15); return b / (np.abs(b).max() + 1e-9)
def pink(n=N):  # Paul Kellet's filter
    return lfilter([0.049922035, -0.095993537, 0.050612699, -0.004408786], [1, -2.494956002, 2.017265875, -0.522189400], white(n))
def smooth_env(n_pts, lo, hi, n=N):
    e = np.interp(np.linspace(0, n_pts - 1, n), np.arange(n_pts), rng.uniform(lo, hi, n_pts)); return lp(e, 3, 1)
def reverb(x, sec=1.6, wet=0.35):
    L = int(SR * sec); ir = white(L) * np.exp(-np.arange(L) / (SR * sec / 6)); ir = lp(ir, 3000)
    y = np.convolve(x, ir)[:len(x)] if len(x) < 30000 else fftconv(x, ir)
    return x * (1 - wet) + y / (np.abs(y).max() + 1e-9) * np.abs(x).max() * wet
def fftconv(a, b):
    n = len(a) + len(b); f = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, f) * np.fft.rfft(b, f), f)[:len(a)]
def place(buf, ev, at):
    i = int(at * SR) % N; m = min(len(ev), N - i); buf[i:i + m] += ev[:m]; buf[:len(ev) - m] += ev[m:]  # wraps, so the loop is seamless
def norm(x, peak=0.8): return (x / (np.abs(x).max() + 1e-9) * peak).astype(np.float32)


def rain():
    x = bp(pink(), 500, 7000) * 0.5 + hp(white(), 5000) * 0.08
    x *= 0.85 + 0.15 * smooth_env(12, 0, 1)
    drops = np.zeros(N, np.float32)
    for _ in range(DUR * 70):  # close drops: tiny filtered clicks
        L = int(SR * rng.uniform(0.004, 0.02)); f = rng.uniform(1500, 6000)
        ev = bp(white(L), f * 0.7, min(f * 1.4, 10000)) * np.exp(-np.arange(L) / (L / 4)) * rng.uniform(0.2, 1)
        place(drops, ev, rng.uniform(0, DUR))
    for _ in range(DUR * 6):   # patter on sheet metal: short ringing pings
        L = int(SR * 0.12); f = rng.uniform(1800, 4200)
        ev = np.sin(2 * np.pi * f * np.arange(L) / SR) * np.exp(-np.arange(L) / (SR * 0.02)) * rng.uniform(0.1, 0.35)
        place(drops, ev, rng.uniform(0, DUR))
    return norm(x * 0.6 + drops * 0.5 + lp(brown(), 200) * 0.25)


def city():
    x = lp(brown(), 160) * 0.8 + bp(pink(), 80, 600) * 0.3
    for _ in range(9):          # traffic passing: a noise swell rising and falling, with a gentle filter sweep
        L = int(SR * rng.uniform(4, 8)); k = np.arange(L) / L
        env = np.sin(np.pi * k) ** 2 * rng.uniform(0.4, 1)
        ev = bp(white(L), 120, rng.uniform(700, 1400)) * env
        place(x, ev * 0.6, rng.uniform(0, DUR))
    for _ in range(4):          # distant horns: two detuned saws, muffled
        L = int(SR * rng.uniform(0.3, 0.9)); f = rng.uniform(300, 480); tt = np.arange(L) / SR
        ev = ((tt * f) % 1 - 0.5) + ((tt * f * 1.26) % 1 - 0.5)
        ev = lp(ev, 900) * np.minimum(1, np.minimum(tt / 0.04, (L / SR - tt) / 0.1)) * rng.uniform(0.05, 0.12)
        place(x, reverb(ev, 1.2, 0.6), rng.uniform(0, DUR))
    L = int(SR * 9); k = np.arange(L) / L   # a train on an overpass: rumble with a clack rhythm
    clack = (np.sin(2 * np.pi * 2.3 * np.arange(L) / SR) > 0.95).astype(np.float32)
    ev = (lp(brown(L), 220) + lp(clack, 400) * 0.6) * np.sin(np.pi * k) ** 1.5 * 0.7
    place(x, ev, rng.uniform(0, DUR))
    return norm(x)


def drip():
    x = lp(brown(), 120) * 0.4
    trickle = bp(white(), 600, 2400) * (0.5 + 0.5 * smooth_env(40, 0, 1)) * 0.12
    d = np.zeros(N, np.float32)
    for _ in range(DUR * 3):    # drips: a falling sine blip into water
        L = int(SR * 0.09); tt = np.arange(L) / SR; f0 = rng.uniform(900, 2200)
        ph = 2 * np.pi * np.cumsum(f0 * (1 + 1.5 * np.exp(-tt / 0.01))) / SR
        ev = np.sin(ph) * np.exp(-tt / 0.018) * rng.uniform(0.3, 1)
        place(d, ev, rng.uniform(0, DUR))
    d = reverb(d, 2.4, 0.55)
    return norm(x + trickle + d * 0.8)


def wind():
    x = np.zeros(N)
    for lo, hi, amt in ((150, 500, 0.6), (400, 1200, 0.35), (900, 2600, 0.15)):
        x += bp(pink(), lo, hi) * smooth_env(10, 0.1, 1) * amt
    g = smooth_env(7, 0, 1) ** 2
    whistle = np.sin(2 * np.pi * np.cumsum(900 + 300 * smooth_env(9, 0, 1)) / SR) * g * 0.05
    return norm(x * (0.5 + 0.8 * g) + whistle)


def vent():
    tt = t
    hum = sum(np.sin(2 * np.pi * f * tt) * a for f, a in ((50, 0.5), (100, 0.3), (150, 0.12), (237, 0.05)))
    fan = np.sin(2 * np.pi * 23 * tt)  # blade rate modulating the duct noise
    x = hum * 0.3 + bp(pink(), 200, 1800) * (0.7 + 0.3 * fan) * 0.6 + lp(brown(), 90) * 0.4
    r = np.zeros(N, np.float32)
    for _ in range(5):          # loose panel rattles
        L = int(SR * rng.uniform(0.2, 0.5)); tt2 = np.arange(L) / SR
        ev = bp(white(L), 800, 3000) * (np.sin(2 * np.pi * 31 * tt2) > 0.3) * np.exp(-tt2 / 0.2) * 0.25
        place(r, ev, rng.uniform(0, DUR))
    return norm(x + r)


if __name__ == '__main__':
    for name, fn in (('rain', rain), ('city', city), ('drip', drip), ('wind', wind), ('vent', vent)):
        y = fn()
        with tempfile.NamedTemporaryFile(suffix='.wav') as f:
            wf.write(f.name, SR, (y * 32767).astype(np.int16))
            out = os.path.join(OUT, f'amb_{name}__0.ogg')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-c:a', 'libopus', '-b:a', '28k', '-ac', '1', out], check=True)
        print(name, os.path.getsize(out) // 1024, 'KB')
