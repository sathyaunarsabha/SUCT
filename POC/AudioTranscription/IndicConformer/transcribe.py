"""
Tamil speech to text. Runs on your own computer; no graphics card needed.

  python transcribe.py talk.mp3                 one file
  python transcribe.py talk1.mp3 talk2.m4a      several files
  python transcribe.py my_audio_folder          every audio or video file in a folder
  python transcribe.py talk.mp3 --out results   choose where the text goes

The text is saved as transcripts/<file name>.txt, in lines that start with their time, [mm:ss].
See README.md for the one-time setup.

How it works: the audio is cut at pauses into pieces of about 10 seconds, with a small margin so
words at the edges aren't lost. AI4Bharat's IndicConformer model writes down each piece. Where
there is speech but no words came out, that bit is transcribed a second time on its own.
Punctuation comes from AI4Bharat's Cadence-Fast model together with the length of each pause.
"""

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

MODEL_ID = "ai4bharat/indic-conformer-600m-multilingual"
MODEL_VERSION = "e9b71b369c048e2c6b634d4c131061c34e441179"   # fixed, so results stay the same
LANG = "ta"

RATE = 16000            # samples per second the model expects
PIECE_S = 10            # longest piece, in seconds (one unbroken stretch of speech can be longer)
MARGIN_S = 0.5          # extra audio kept on both sides of a piece
MIN_SILENCE_MS = 300    # a pause this long is a possible cut
HOLE_S = 1.2            # this much speech without a word triggers a second try

# Fixed properties of the model
BLANK = 256
START = 5632            # not the 256 in the model's config.json, which its own code ignores
MAX_TOKENS_PER_STEP = 10
MODEL_FILES = 377       # files needed; fewer means an interrupted download
STATE_SHAPE = (2, 1, 640)

PUNCT_ID = "ai4bharat/Cadence-Fast"
PUNCT_VERSION = "8971c5011e4fba5dcfbcac52744587d7da605534"
PAUSE_WEIGHT = (1, 2)   # extra chance of a mark: 1 + 2 x pause in seconds (tuned on hand-corrected text)
MARKS = ["", ",", ".", "?"]

MEDIA = {".mp3", ".wav", ".m4a", ".ogg", ".opus", ".flac", ".aac", ".wma", ".webm", ".mp4", ".mkv", ".mov", ".avi"}

LOGIN_HELP = f"""
Could not download the speech model. It is free, but you must accept its terms once:
  1. Make a free account at https://huggingface.co
  2. Open https://huggingface.co/{MODEL_ID} and accept the terms
  3. Run:  hf auth login
Then run this again. Also check your internet connection.
"""


def download_model():
    from huggingface_hub import snapshot_download
    others = [f"joint_post_net_{x}.onnx" for x in
              "as bn brx doi gu hi kn kok ks mai ml mni mr ne or pa sa sat sd te ur".split()]
    want = dict(repo_id=MODEL_ID, revision=MODEL_VERSION, allow_patterns=["assets/*"],
                ignore_patterns=[f"assets/{x}" for x in others])
    try:
        folder = Path(snapshot_download(**want, local_files_only=True)) / "assets"
        if sum(f.name not in others for f in folder.iterdir()) >= MODEL_FILES:
            return folder
    except OSError:                                  # nothing downloaded yet
        pass
    print("Downloading the speech model (2.5 GB, first time only) ...", flush=True)
    try:
        return Path(snapshot_download(**want)) / "assets"
    except Exception as exc:
        sys.exit(f"{LOGIN_HELP}\nDetails: {type(exc).__name__}: {str(exc).splitlines()[0]}")


def load_audio(path):
    import imageio_ffmpeg
    run = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-i", str(path), "-vn",
                          "-ar", str(RATE), "-ac", "1", "-f", "s16le", "-"], capture_output=True)
    if run.returncode or not run.stdout:
        raise ValueError("cannot read audio from this file. " + run.stderr.decode(errors="replace").strip()[-200:])
    return torch.from_numpy(np.frombuffer(run.stdout, np.int16).astype("float32") / 32768)


class Engine:
    def __init__(self, folder):
        from silero_vad import get_speech_timestamps, load_silero_vad

        def part(name, threads=0):
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = threads      # 0 = use all processor cores
            return ort.InferenceSession(str(folder / f"{name}.onnx"), opts, providers=["CPUExecutionProvider"])

        self.features = torch.jit.load(str(folder / "preprocessor.ts"), map_location="cpu")
        self.encoder = part("encoder")
        # These parts are tiny: one core each is faster than sharing the work out.
        self.joint_enc, self.predictor, self.joint_pred, self.joint_pre, self.joint_post = (
            part(n, 1) for n in ("joint_enc", "rnnt_decoder", "joint_pred", "joint_pre_net", f"joint_post_net_{LANG}"))
        self.vocab = json.loads((folder / "vocab.json").read_text(encoding="utf-8"))[LANG]
        self.vad, self.find_speech = load_silero_vad(), get_speech_timestamps

    def speech(self, wav):
        """Where someone is speaking: [(start, end)] in seconds."""
        found = self.find_speech(wav, self.vad, sampling_rate=RATE, min_speech_duration_ms=200,
                                 min_silence_duration_ms=MIN_SILENCE_MS)
        return [(t["start"] / RATE, t["end"] / RATE) for t in found]

    def words(self, wav, start, end):
        """Transcribe wav from start to end (seconds): [(first time, word, last time)]."""
        start = max(0, start)
        piece = wav[int(start * RATE):int(end * RATE)]
        if len(piece) < RATE // 4:
            return []
        with torch.no_grad():
            signal, length = self.features(input_signal=piece[None], length=torch.tensor([len(piece)]))
        encoded = self.encoder.run(["outputs", "encoded_lengths"],
                                   {"audio_signal": signal.numpy(), "length": length.numpy()})[0]
        joint = self.joint_enc.run(["output"], {"input": encoded.transpose(0, 2, 1)})[0]
        step = len(piece) / RATE / joint.shape[1]
        zero = np.zeros(STATE_SHAPE, dtype=np.float32)
        state, last, pred, next_state, out = (zero, zero), START, None, None, []
        for t in range(joint.shape[1]):
            for _ in range(MAX_TOKENS_PER_STEP):
                if pred is None:                     # only changes after a new token
                    guess, _, s0, s1 = self.predictor.run(
                        ["outputs", "prednet_lengths", "states", "162"],
                        {"targets": np.array([[last]], np.int32), "target_length": np.array([1], np.int32),
                         "states.1": state[0], "onnx::Slice_3": state[1]})
                    pred = self.joint_pred.run(["output"], {"input": guess.transpose(0, 2, 1)})[0]
                    next_state = (s0, s1)
                mixed = self.joint_pre.run(["output"], {"input": joint[:, t:t + 1] + pred})[0]
                token = int(self.joint_post.run(["output"], {"input": mixed})[0].argmax())
                if token == BLANK:
                    break
                text, when = self.vocab[token], start + t * step
                if text.startswith("▁") or not out:  # "▁" marks the start of a word
                    out.append([when, text.replace("▁", ""), when])
                else:
                    out[-1][1] += text
                    out[-1][2] = when
                state, last, pred = next_state, token, None
        return [tuple(w) for w in out if w[1]]


def group(speech):
    """Join neighbouring stretches of speech into pieces of up to PIECE_S seconds."""
    pieces = []
    for start, end in speech:
        if pieces and end - pieces[-1][0][0] <= PIECE_S:
            pieces[-1].append((start, end))
        else:
            pieces.append([(start, end)])
    return pieces


def transcribe(engine, wav, progress=lambda done, total: None):
    """Returns every word in order: [(first time, word, last time)] in seconds."""
    pieces, result = group(engine.speech(wav)), []
    for i, spans in enumerate(pieces):
        before = pieces[i - 1][-1][1] if i else 0
        after = pieces[i + 1][0][0] if i + 1 < len(pieces) else len(wav) / RATE
        start, end = max(before, spans[0][0] - MARGIN_S), min(after, spans[-1][1] + MARGIN_S)
        words = engine.words(wav, start, end)

        marks, extra = [start] + [x for w in words for x in (w[0], w[2])] + [end], []
        for a, b in zip(marks, marks[1:]):
            if sum(max(0, min(e, b) - max(s, a)) for s, e in spans) >= HOLE_S:
                again = engine.words(wav, max(start, a - 0.2), min(end, b + 0.2))
                extra += [w for w in again if a + 0.15 < w[0] < b - 0.1]
        result += sorted(words + extra)
        progress(i + 1, len(pieces))
    return result


class Punctuation:
    def __init__(self):
        from huggingface_hub import snapshot_download
        from safetensors.torch import load_file
        from tokenizers import Tokenizer
        from transformers import Gemma3TextConfig, Gemma3TextModel
        from transformers.utils import logging
        logging.set_verbosity_error()

        want = dict(repo_id=PUNCT_ID, revision=PUNCT_VERSION, token=False,
                    allow_patterns=["config.json", "model.safetensors", "tokenizer.json"])
        try:
            folder = Path(snapshot_download(**want, local_files_only=True))
            if len(list(folder.iterdir())) < 3:
                raise OSError
        except OSError:
            print("Downloading the punctuation model (1.1 GB, first time only) ...", flush=True)
            try:
                folder = Path(snapshot_download(**want))
            except Exception as exc:
                sys.exit("Could not download the punctuation model. Check your internet connection, or add "
                         f"--no-punctuation.\nDetails: {type(exc).__name__}: {str(exc).splitlines()[0]}")

        config = json.loads((folder / "config.json").read_text(encoding="utf-8"))
        labels = [config["id2label"][str(i)] for i in range(len(config["id2label"]))]
        self.columns = [[labels.index(x) for x in marks] for marks in (("O",), (",", ";", ":", "-"),
                                                                       (".", "!", "...", "\u0964"), ("?",))]
        for key in ("auto_map", "architectures", "model_type", "id2label", "label2id"):
            config.pop(key, None)
        config = Gemma3TextConfig(**config)
        config.use_bidirectional_attention = True    # it looks at the words on both sides
        config.sliding_window = 100_000
        weights = load_file(folder / "model.safetensors")
        self.model = Gemma3TextModel(config).eval()
        self.model.load_state_dict({k[6:]: v for k, v in weights.items() if k.startswith("model.")},
                                   assign=True)      # use the loaded weights as they are, not a second copy
        self.weight, self.bias = weights["lm_head.1.weight"].float(), weights["lm_head.1.bias"].float()
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))

    def marks(self, words, size=120, context=30):
        """The mark to put after each word: "", ",", "." or "?". The words are never changed."""
        out = [""] * len(words)
        for i in range(0, len(words), size):
            a, b = max(0, i - context), min(len(words), i + size + context)
            text, ends = "", {}
            for k in range(a, b):
                text += words[k][1]
                ends[len(text)] = k
                text += " "
            code = self.tokenizer.encode(text.rstrip())
            with torch.no_grad():
                hidden = self.model(input_ids=torch.tensor([code.ids])).last_hidden_state[0].float()
                chance = (hidden @ self.weight.T + self.bias).softmax(-1).numpy()
            for (_, end), row in zip(code.offsets, chance):
                k = ends.get(end, -1)
                if i <= k < i + size:
                    pause = min(1.5, max(0, words[k + 1][0] - words[k][2])) if k + 1 < len(words) else 1.5
                    score = [np.log(row[c].sum() + 1e-6) for c in self.columns]
                    extra = PAUSE_WEIGHT[0] + PAUSE_WEIGHT[1] * pause
                    out[k] = MARKS[int(np.argmax([score[0]] + [x + extra for x in score[1:]]))]
        return out


def layout(words, marks=None):
    """Turn words into readable lines: a new line after a sentence or a long pause."""
    lines, line, began = [], [], 0
    for i, (start, word, end) in enumerate(words):
        if not line:
            began = start
        line.append(word + (marks[i] if marks else ""))
        last = i + 1 == len(words)
        pause = 0 if last else words[i + 1][0] - end
        ended = marks[i] in (".", "?") if marks else pause > 0.6
        if last or pause > 3 or (ended and len(line) >= 8) or len(line) >= 40:
            lines.append(f"[{stamp(began)}] {' '.join(line)}\n")
            line = []
    return "".join(lines)


def stamp(seconds):
    m, s = divmod(int(seconds), 60)
    return f"{m // 60}:{m % 60:02d}:{s:02d}" if m >= 60 else f"{m:02d}:{s:02d}"


def main():
    for stream in (sys.stdout, sys.stderr):          # Tamil file names on Windows consoles
        stream.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Tamil speech to text on your own computer")
    ap.add_argument("audio", nargs="+", type=Path, help="audio or video files, or folders of them")
    ap.add_argument("--out", type=Path, default=Path("transcripts"), help="folder for the text (default: transcripts)")
    ap.add_argument("--no-punctuation", action="store_true", help="leave out full stops, commas and question marks")
    args = ap.parse_args()

    files = []
    for path in args.audio:
        if path.is_dir():
            files += sorted(f for f in path.iterdir() if f.suffix.lower() in MEDIA)
        elif path.is_file():
            files.append(path)
        else:
            sys.exit(f"Not found: {path}")
    if not files:
        sys.exit("No audio files found.")

    global np, ort, torch
    import numpy as np
    import onnxruntime as ort
    import torch

    engine = Engine(download_model())
    punctuation = None if args.no_punctuation else Punctuation()
    args.out.mkdir(parents=True, exist_ok=True)
    failed = 0
    for path in files:
        print(path.name, flush=True)
        began = time.time()
        try:
            wav = load_audio(path)
            words = transcribe(engine, wav, lambda done, total: print(
                f"\r  {done * 100 // total}%", end="", flush=True))
        except ValueError as exc:
            print(f"  skipped: {exc}")
            failed += 1
            continue
        out = args.out / f"{path.stem}.txt"
        out.write_text(layout(words, punctuation.marks(words) if punctuation else None), encoding="utf-8")
        note = "" if words else "  (no speech found)"
        print(f"\r  {len(wav) / RATE / 60:.1f} min of audio done in {(time.time() - began) / 60:.1f} min -> {out}{note}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
