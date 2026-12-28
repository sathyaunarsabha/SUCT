# Tamil voice to text

Turns Tamil audio (also Tamil mixed with English) into text, on your own computer.

- Free. No API key and no graphics card needed.
- Your audio stays on your computer. The internet is needed only for the setup.
- Input: mp3, wav, m4a, ogg, flac and other common audio files, and video files such as mp4.
- Output: a text file with full stops, commas and question marks. Each line starts with its time in the audio.

```
[07:01] இரவு பொழுது பன்னிரண்டு மணி நேரம் உங்க கையில் இருக்குது.
[07:23] எப்படி நேரம் இல்லைன்னு சொல்றீங்க? பகல் பொழுது லௌகீகம், இரவு பொழுது ஆத்மீகம், எப்ப இருட்டி போச்சோ, அப்ப நீங்க உள்ள போயிடலாம்.
```

## What you need
- Windows or Linux, 64-bit, with 8 GB of memory or more
- About 7 GB of free disk space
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

The first run downloads the speech model (2.5 GB) and the punctuation model (1.1 GB). After that it works without internet.

## Use
Activate the environment each time you open a new terminal (the second line of step 1), then:
```
python transcribe.py talk.mp3
```
The text is saved as `transcripts/talk.txt`. You can also give several files, or a whole folder:
```
python transcribe.py my_audio_folder --out results
```
To leave out the punctuation, which also needs less memory, add `--no-punctuation`.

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
- Punctuation: compared with the corrected text, it scored about 0.75 out of 1 for full stops, commas and question marks (0.45 without using the length of the pauses). It never changes the words.
- Speed: a 73-minute recording took 5 to 6 minutes on a fast laptop (Intel i7-14650HX). Older computers will be slower.

## Where it falls short
- It mishears some words, often as a similar-sounding word: ராஞ்சியம் for ராஜ்ஜியம். **Always read through the result.**
- Some full stops and commas are missing or in the wrong place.
- It doesn't show who is speaking. We tried a free speaker-detection model, but it couldn't pick out people sitting far from the microphone.
- English words come out in Tamil script: டோட்டலி, அக்செப்ட்.
- Songs, background music and several people talking at once give poor results.

## Getting better results
- Use the clearest recording you have, with the microphone close to the speaker.
- Correct the text with an AI assistant, as shown below.
- Later: training the model on the speaker's own voice. That needs a few hours of hand-corrected text.

## Correct the text with an AI assistant
The tool writes what it hears, so some words come out wrong. An AI assistant that works on files in your terminal can fix many of them. You don't need to write code or set up an API for this.

1. Open the assistant in the folder that has your `transcripts` folder.
2. Paste this, with your own file name:

```
Read transcripts/talk.txt. It is speech-to-text output of a spoken Tamil talk, and some words were misheard.
Save a corrected copy as transcripts/talk_corrected.txt. Don't change the original.
- Fix only misheard words: words that don't exist, or make no sense there, where a similar-sounding word clearly fits.
- Keep the spoken style (இல்ல, நீங்க, சொல்றீங்க). Don't make it formal and don't rewrite sentences.
- Keep every line, its [mm:ss] time and its order. Don't add, remove or summarise anything.
- Never change a number.
- Where you are not sure, keep the word and add your guess after it, like this: ராஞ்சியம் [? ராஜ்ஜியம்]
Work through the whole file in parts. At the end, list the changes you were least sure about.
```

3. Listen to the audio at the places marked `[? ...]`, keep the right word and delete the mark.

- In our test, AI correction brought the letters that differ from 5.3% down to 3.7%. That test also gave the AI the text of two other speech engines, so with this tool's text alone the gain may be smaller.
- A strong model matters. A small one running on a laptop gave no real gain and suggested wrong numbers.
- The text goes to the company that runs the AI model, but the audio does not. Don't use this for private talks without permission.

## Problems
| Message | What to do |
|---|---|
| `Could not download the speech model` | Do step 2 of the setup again and check your internet. |
| `DLL load failed` (Windows) | Install the [Microsoft Visual C++ Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe). |
| `No module named ...` | Activate the environment first (step 1, second line). |

## Credits
Speech model: [IndicConformer](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) by AI4Bharat (MIT licence).
Punctuation model: [Cadence-Fast](https://huggingface.co/ai4bharat/Cadence-Fast) by AI4Bharat (MIT licence).
Speech detection: [Silero VAD](https://github.com/snakers4/silero-vad) (MIT licence).
