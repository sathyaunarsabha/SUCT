import speech_recognition as sr
from pydub import AudioSegment
from pydub.silence import split_on_silence

# Set the path to the FLAC file
flac_file = "E:/SUSW/LWMaudio.flac"

# Load the FLAC audio file
audio = AudioSegment.from_file(flac_file, format='flac')

# Split the audio on silence
chunks = split_on_silence(audio, min_silence_len=1000, silence_thresh=-45, keep_silence=200)

# Initialize the speech recognizer
r = sr.Recognizer()

# Define a function to transcribe each audio chunk
def transcribe_audio_chunk(chunk):
    # Convert the audio chunk to WAV format (required by SpeechRecognition)
    chunk.export('temp.wav', format='wav')
    
    # Use the speech recognizer to transcribe the audio chunk
    with sr.AudioFile('temp.wav') as source:
        r.adjust_for_ambient_noise(source, duration = 0.5)  # Adjust for ambient noise
        audio_data = r.record(source)  # Read the audio file
        
    # Transcribe the audio to text using the Tamil language model
    transcription = r.recognize_google(audio_data, language='ta-IN', show_all=True)
    
    # Extract the actual transcribed text from the dictionary
    if 'alternative' in transcription:
        alternatives = transcription['alternative']
        if alternatives:
            transcription_text = alternatives[0]['transcript']
            return transcription_text
    
    return ''

# Iterate over each audio chunk and transcribe
full_transcription = ''
for chunk in chunks:
    transcription = transcribe_audio_chunk(chunk)
    full_transcription += transcription + ' '

# Save the full transcription to a Tamil text file
output_file = "E:/SUSW/LWMaudiotest2.txt"
with open(output_file, 'w', encoding='utf-8') as file:
    file.write(full_transcription)

print('Transcription saved to', output_file)
