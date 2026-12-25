"""import speech_recognition as sr

# obtain path to "english.wav" in the same folder as this script
from os import path
 AUDIO_FILE = path.join(path.dirname(path.realpath(_file_)), "/home/kalaiselvan/Downloads/test2.wav")
 # AUDIO_FILE = path.join(path.dirname(path.realpath(_file_)), "french.aiff")
 # AUDIO_FILE = path.join(path.dirname(path.realpath(_file_)), "chinese.flac")

 # use the audio file as the audio source
 r = sr.Recognizer()
 with sr.AudioFile(AUDIO_FILE) as source:
     audio = r.record(source)  # read the entire audio file
 try:
     print("Google Speech Recognition thinks you said " + r.recognize_google(audio))
 except sr.UnknownValueError:
     print("Google Speech Recognition could not understand audio")
 except sr.RequestError as e:
     print("Could not request results from Google Speech Recognition service; {0}".format(e))"""

import speech_recognition as sr

# obtain path to the Tamil audio file
from os import path
__file__ = 'pr1b.py'
AUDIO_FILE = path.join(path.dirname(path.realpath(__file__)), "C:/Users/Durga Rathinasamy/Desktop/SUS/VTT/ayya_sample.wav")

print(AUDIO_FILE)
# use the audio file as the audio source
r = sr.Recognizer()
with sr.AudioFile(AUDIO_FILE) as source:
    audio = r.record(source)  # read the entire audio file

try:
    recognized_text = r.recognize_google(audio, language='ta-IN')
    print("Google Speech Recognition thinks you said: " + recognized_text)
except sr.UnknownValueError:
    print("Google Speech Recognition could not understand audio")
except sr.RequestError as e:
    print("Could not request results from Google Speech Recognition service: {0}".format(e))
