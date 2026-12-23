"""Enregistre les voix de l'application : pip install supertonic ; python tools/voix.py f1 public/voix
Modèle Supertonic 3 (Supertone, licence OpenRAIL-M). Un mp3 par morceau, mis bout à bout, et un index [début, taille]."""
import hashlib, json, subprocess, sys
from pathlib import Path
import numpy as np
from supertonic import TTS

SR, ROOT = 44100, Path(__file__).resolve().parent.parent
timbre, out = sys.argv[1], Path(sys.argv[2])
js = "import(process.argv[1]).then(v=>console.log(JSON.stringify([v.PHRASES,Object.fromEntries(v.NAMES.map(n=>['@'+v.slug(n),n]))])))"
phrases, names = json.loads(subprocess.run(['node', '-e', js, str(ROOT / 'public/voice.js')], capture_output=True, check=True, text=True).stdout)
tts = TTS(intra_op_num_threads=1); style = tts.get_voice_style(timbre.upper())


def trim(w):
    env = np.convolve(np.abs(w), np.ones(441) / 441, 'same'); on = np.where(env > max(.004, env.max() * .03))[0]
    return w[max(0, on[0] - 700):on[-1] + 1800] if len(on) else w[:0]


def record(key, text):
    said = text if text[-1] in '.!?' else text + '.'
    low, high = .14 + len(text) * .022, .7 + len(text) * .13
    best = None
    for seed in range(8):  # les textes très courts ratent parfois : on recommence
        np.random.seed(seed)
        w = trim(tts.synthesize(said, style, total_steps=8, speed=1.05, lang='fr')[0][0]); d = len(w) / SR
        off = max(low - d, d - high, 0)
        if best is None or off < best[0]: best = (off, w)
        if not off: break
    off, w = best
    if off: print('durée étrange', key, text, round(len(w) / SR, 2), flush=True)
    loud = np.sqrt(np.mean(w[np.abs(w) > .02] ** 2)) if (np.abs(w) > .02).any() else 1
    w = np.tanh(w * .16 / loud); n = 220
    w[:n] *= np.linspace(0, 1, n); w[-n:] *= np.linspace(1, 0, n)
    w = np.concatenate([w, np.zeros(int(SR * (.1 if text[-1] in '.!?' else .02)))])
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '32k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], input=w.astype('f4').tobytes(), capture_output=True, check=True).stdout


index, data = {}, bytearray(); cache = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/voix') / timbre; cache.mkdir(parents=True, exist_ok=True)
for i, (k, t) in enumerate({**phrases, **names}.items()):
    t = t.replace('dix-sept', 'disse-sète').replace('Dix-sept', 'Disse-sète')  # écrit normalement, on entend « dix et »
    c = cache / hashlib.sha1((k + t).encode()).hexdigest()  # reprise possible après une coupure
    if not c.exists(): c.write_bytes(record(k, t))
    b = c.read_bytes(); index[k] = [len(data), len(b)]; data += b
    if i % 100 == 0: print(timbre, i, flush=True)
out.mkdir(parents=True, exist_ok=True)
(out / f'{timbre}.mp3').write_bytes(data); (out / f'{timbre}.json').write_text(json.dumps(index, separators=(',', ':')))
print(timbre, 'fini', len(index), len(data))
