# Tamil voice to text

Turns Tamil audio (also Tamil mixed with English) into text, on your own computer.

- Free. No API key and no graphics card needed.
- Your audio stays on your computer. The internet is needed only for the setup.
- Input: mp3, wav, m4a, ogg, flac and other common audio files, and video files such as mp4.
- Output: a text file where each line starts with its time in the audio.

```
[07:24] எப்படி நேரம் இல்லைன்னு சொல்றீங்க பகல் பொழுது லௌகீகம் இரவு பொழுது ஆத்மீகம்
```

## What you need
- Windows or Linux, 64-bit, with 8 GB of memory or more
- About 5 GB of free disk space
- [Python](https://www.python.org/downloads/) 3.11 or newer. On Windows, tick **Add python.exe to PATH** while installing.

It has been tested on Linux with Python 3.12. It should work on Windows too, but nobody has tried it there yet.

## Setup (once)
Open a terminal in this folder. On Windows: open the folder, type `cmd` in the address bar and press Enter.

**1. Install the packages**

Windows:
```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```
Linux:
```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**2. Get access to the speech model.** It is free, but its makers ask you to accept their terms.
1. Make a free account at [huggingface.co](https://huggingface.co).
2. Open the [model page](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) and accept the terms.
3. Run `hf auth login` and follow the steps.

The first run downloads the model (2.5 GB). After that it works without internet.

## Use
Activate the environment each time you open a new terminal (the second line of step 1), then:
```
python transcribe.py talk.mp3
```
The text is saved as `transcripts/talk.txt`. You can also give several files, or a whole folder:
```
python transcribe.py my_audio_folder --out results
```

## Test results
One 10-minute part of a Tamil talk was corrected by ear, and each engine's text was compared with it. Lower is better.

| Free engine, running on a laptop | Letters that differ | Words that differ |
|---|---|---|
| **This tool** | **5.3%** | **20.8%** |
| Same model with 30-second pieces and no second try | 7.4% | 28.2% |
| Whisper large-v2 trained on Tamil | 15.6% | 36.9% |
| Qwen3-ASR trained on Tamil (two versions) | 16.4% and 21.9% | 48.7% and 49.2% |

- Many of the differing words are only spelling style, such as இல்ல / இல்லை.
- This is one speaker and one clear recording, and the settings were tuned on it. Expect more mistakes on other audio.
- Speed: a 73-minute recording took under 4 minutes on a fast laptop (Intel i7-14650HX). Older computers will be slower.

## Where it falls short
- It mishears some words, often as a similar-sounding word: ராஞ்சியம் for ராஜ்ஜியம். **Always read through the result.**
- It adds no punctuation and doesn't show who is speaking.
- English words come out in Tamil script: டோட்டலி, அக்செப்ட்.
- Songs, background music and several people talking at once give poor results.

## Getting better results
- Use the clearest recording you have, with the microphone close to the speaker.
- Correct the text with a strong AI model, then check it by ear. In our test, an AI model that was given this tool's text plus two other engines' texts brought the letters that differ from 5.3% down to 3.7%. Ask it to fix only misheard words, keep the spoken style and never change numbers. This sends the text (not the audio) to that company.
- Later: training the model on the speaker's own voice. That needs a few hours of hand-corrected text.

## Problems
| Message | What to do |
|---|---|
| `Could not download the speech model` | Do step 2 of the setup again and check your internet. |
| `DLL load failed` (Windows) | Install the [Microsoft Visual C++ Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe). |
| `No module named ...` | Activate the environment first (step 1, second line). |

## Credits
Speech model: [IndicConformer](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) by AI4Bharat (MIT licence).
Speech detection: [Silero VAD](https://github.com/snakers4/silero-vad) (MIT licence).
