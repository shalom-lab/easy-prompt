"""Render the opening of J.S. Bach BWV 846 (BGA XIV, ed. Franz Kroll, 1866).
Run from the repository root with Python, numpy, scipy, ffmpeg and ffprobe.
No samples, recordings or soundfonts are used.
"""
from pathlib import Path
import subprocess
import json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io.wavfile import write

folder = Path(__file__).resolve().parent
tmp = folder.parents[1] / 'dist'
tmp.mkdir(exist_ok=True)
rate = 48000
rng = np.random.default_rng(846)
# Measures 1–11, ending at the G major cadence. Two half-bar figures per measure.
bars = [
    (60,64,67,72,76), (60,62,69,74,77), (59,62,67,74,77), (60,64,67,72,76),
    (60,64,69,76,81), (60,62,66,69,74), (59,62,67,74,79), (59,60,64,67,72),
    (57,60,64,67,72), (50,57,62,66,72), (55,59,62,67,71)
]
out = np.zeros((36*rate,2))
cache = {}

def key(n):
    if n in cache:
        return cache[n]
    f = 440 * 2**((n-69)/12)
    t = np.arange(int(rate*2.6)) / rate
    tone = np.zeros_like(t)
    # Slightly detuned unisons, stiff strings and a faster high partial decay.
    for h, gain in enumerate([1,.52,.29,.12,.09,.048,.019,.031,.017,.009,.005,.002], 1):
        freq = f*h*np.sqrt(1+.00017*(h*h-1))
        phase = 2*np.pi*freq*t
        detune = phase*.00072
        attack = (1-np.exp(-t*(270+48*h)))**2
        decay = np.exp(-t*(.94+.19*h+.0017*f))
        wave = np.sin(phase)+.72*np.sin(phase+detune)+.8*np.sin(phase-detune*.83)
        tone += gain*attack*decay*wave/2.52
    noise = sosfilt(butter(2,[320,3700],fs=rate,btype='bandpass',output='sos'),rng.standard_normal(len(t)))
    tone += .085*noise*np.exp(-t*90)
    cache[n] = tone
    return tone

def play(n, start, hold, level):
    i = round(start*rate)
    sound = key(n)[:len(out)-i]
    t = np.arange(len(sound))/rate
    damper = np.exp(-np.maximum(0,t-hold)*9)
    pan = .5 + (n-65)*.007
    out[i:i+len(t)] += (level*damper*sound)[:,None]*np.sqrt([1-pan,pan])

for m, bar in enumerate(bars):
    for k in range(16):
        j = k%8
        x = m+k/16
        start = .12 + 3.06*x + .69*max(0,x-10)**2
        pitch = bar[[0,1,2,3,4,2,3,4][j]]
        velocity = [.92,.71,.72,.73,.82,.67,.69,.76][j]
        velocity *= [1,.96,1.01,.91,1,1.03,.94,.96,1,1.06,.89][m]
        if m==10:
            velocity *= 1-.32*k/16
        play(pitch, start+rng.normal(0,.002), (8-j)*.19125 if j<2 else .32,
             velocity*rng.uniform(.975,1.025))
# Short stereo room reflections with a diffuse, dark tail.
mono = out.mean(axis=1)
for channel in range(2):
    t = np.arange(int(rate*1.7))/rate
    noise = rng.normal(size=len(t))*np.exp(-4.5*t)
    noise[t<.025] = 0
    ir = sosfilt(butter(2,3300,fs=rate,output='sos'),noise)
    ir *= .22/np.linalg.norm(ir)
    for dt, amp in [(.015,.12),(.024,.075),(.046,.065),(.061,.04)]:
        ir[int(rate*(dt+rng.uniform(-.003,.003)))] += amp
    out[:,channel] += fftconvolve(mono,ir)[:len(out)]
time = np.arange(len(out))/rate
out *= (.5-.5*np.cos(np.pi*np.clip((36-time)/1.9,0,1)))[:,None]
out *= .88/np.abs(out).max()
wav = tmp/'BWV846.wav'
write(wav,rate,(out*32767).astype(np.int16))
video = folder/'Easy-Prompt-EN.mp4'
def ff(*args):
    return subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*args],check=True,capture_output=True,text=True)
measure = ff('-i',wav,'-af','loudnorm=I=-21:TP=-2:LRA=8:print_format=json','-f','null','-').stderr
stats = json.loads(measure[measure.rfind('{'):measure.rfind('}')+1])
gain = min(-21-float(stats['input_i']),-2-float(stats['input_tp']))
ff('-i',video,'-i',wav,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k',
   '-af',f'volume={gain}dB','-metadata','comment=J.S. Bach, BWV 846, bars 1-11. BGA XIV (1866). Synthesized piano.',
   '-movflags','+faststart',folder/'Easy-Prompt-EN-Piano.mp4')
