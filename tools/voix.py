"""Enregistre les voix de l'application avec VoxCPM2 (OpenBMB, licence Apache-2.0), sur processeur.
pip install voxcpm faster-whisper num2words ; python tools/voix.py dire MODELE EXTRAITS CLIPS f1 m1 m2     (long : environ 1 h 30 par voix, reprend où il s'est arrêté)
puis                 python tools/voix.py ranger CLIPS DOSSIER f1 m1 m2, et node tools/voix-paquets.mjs DOSSIER public/voix f1 m1 m2
EXTRAITS contient un court exemple de chaque voix (f1.wav...). Un mp3 par morceau, mis bout à bout, et un index [début, taille]."""
import difflib, hashlib, json, re, subprocess, sys, time, unicodedata
from pathlib import Path
import numpy as np, soundfile as sf

ROOT, SR = Path(__file__).resolve().parent.parent, 48000
js = "import(process.argv[1]).then(v=>console.log(JSON.stringify([v.PHRASES,Object.fromEntries(v.NAMES.map(n=>['@'+v.slug(n),n]))])))"
phrases, names = json.loads(subprocess.run(['node', '-e', js, str(ROOT / 'public/voice.js')], capture_output=True, check=True, text=True).stdout)
said = lambda t: t if t[-1] in '.!?' else t + '.'
file = lambda box, t: Path(box) / (hashlib.sha1(said(t).encode()).hexdigest()[:20] + '.wav')


def trim(w):
    env = np.convolve(np.abs(w), np.ones(480) / 480, 'same'); on = np.where(env > max(.003, env.max() * .025))[0]
    return w[max(0, on[0] - 700):on[-1] + 2200] if len(on) else w[:0]


def odd(t, w):  # durée invraisemblable : mot avalé ou bavardage en trop
    d = len(trim(w)) / SR; return max(.25 + len(t) * .042 - d, d - .75 - len(t) * .105, 0)


def flat(t):  # à l'oreille, « décroché » et « décrocher » ou « 200 » et « deux cents » sont pareils
    from num2words import num2words
    t = re.sub(r'(\d+)\s*h\s*(\d*)', lambda m: m[1] + ' heures ' + m[2], t.lower()); t = re.sub(r'\bkm\b', 'kilometres', re.sub(r'\bmin\b', 'minutes', re.sub(r'\bm\b', 'metres', t)))
    t = re.sub(r'\d+', lambda m: num2words(int(m[0]), lang='fr'), t); t = re.sub(r"[^a-z ]", ' ', ''.join(c for c in unicodedata.normalize('NFD', t) if unicodedata.category(c) != 'Mn'))
    return ''.join(re.sub(r'(er|ez|es|ent|s|t|e)$', '', w) or w for w in t.split())


def listener():
    from faster_whisper import WhisperModel
    m = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
    def likeness(t, w):
        w = trim(w); pad = np.zeros(SR // 2, 'f4'); b = np.concatenate([pad, w / max(np.abs(w).max(), 1e-3) * .7, pad]).astype('f4'); b = b[:len(b) // 3 * 3].reshape(-1, 3).mean(1)
        return difflib.SequenceMatcher(None, flat(t), flat(''.join(x.text for x in m.transcribe(b, beam_size=3, language='fr')[0]))).ratio()
    return likeness


def load(model):
    import torch
    if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f
    from voxcpm import VoxCPM
    from voxcpm.model.utils import get_dtype
    m = VoxCPM.from_pretrained(model, load_denoiser=False, optimize=False); T, memo = m.tts_model, {}; encode = T._encode_wav
    def once(p, **k):  # l'exemple de voix n'est lu qu'une fois
        if p not in memo: memo[p] = encode(p, **k)
        return memo[p]
    T._encode_wav = once
    for l in (T.base_lm, T.residual_lm): l.setup_cache(1, 400, 'cpu', get_dtype(T.config.dtype))  # phrases courtes : petite mémoire, bien plus rapide
    def speak(text, ref, seed):
        torch.manual_seed(seed); return np.asarray(m.generate(text='(slow pace, calm, clearly articulated)' + text, reference_wav_path=str(ref), cfg_value=2.0, inference_timesteps=8, max_len=130))
    return speak


def dire(model, refs, clips, *ids):
    speak, likeness = load(model), listener()
    for part in (phrases, names):
        for v in ids:
            box = Path(clips) / v; box.mkdir(parents=True, exist_ok=True); n = 0
            for t in dict.fromkeys(part.values()):
                f = file(box, t)
                if f.exists(): continue
                best = None
                for seed in range(3, 7):
                    w = speak(said(t), Path(refs) / f'{v}.wav', seed); o = odd(t, w) + (0 if part is names else max(0, .86 - likeness(t, w)) * 3)
                    if best is None or o < best[0]: best = (o, w)
                    if not o: break
                if best[0]: print('à réécouter', v, t, round(best[0], 2), flush=True)
                tmp = f.with_suffix('.part'); sf.write(tmp, best[1], SR, format='WAV'); tmp.rename(f); n += 1
                if n % 20 == 0: print(time.strftime('%H:%M'), v, n, flush=True)
    print('fini', flush=True)


def ranger(clips, out, *ids):
    Path(out).mkdir(parents=True, exist_ok=True)
    for v in ids:
        index, data = {}, bytearray()
        for k, t in {**phrases, **names}.items():
            f = file(Path(clips) / v, t)
            if not f.exists(): print('manque', v, k); continue
            w = trim(sf.read(f, dtype='float32')[0]); loud = np.sqrt(np.mean(w[np.abs(w) > .02] ** 2)) if (np.abs(w) > .02).any() else 1
            w = np.tanh(w * .16 / loud); n = 240; w[:n] *= np.linspace(0, 1, n); w[-n:] *= np.linspace(1, 0, n)
            w = np.concatenate([w, np.zeros(int(SR * (.1 if t[-1] in '.!?' else .015)))])
            b = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], input=w.astype('f4').tobytes(), capture_output=True, check=True).stdout
            index[k] = [len(data), len(b)]; data += b
        (Path(out) / f'{v}.mp3').write_bytes(data); (Path(out) / f'{v}.json').write_text(json.dumps(index, separators=(',', ':'))); print(v, len(index), len(data))


if __name__ == '__main__': {'dire': dire, 'ranger': ranger}[sys.argv[1]](*sys.argv[2:])
