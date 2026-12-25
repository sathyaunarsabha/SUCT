from pydub import AudioSegment

def convert_mp3_to_wav(mp3_file, wav_file):
    # Loading MP3 file
    audio = AudioSegment.from_mp3(mp3_file)

    # Exporting as WAV file
    audio.export(wav_file, format='wav')

#usage
mp3_file = 'C:/Users/HP/Downloads/bankst.mp3'
wav_file = 'C:/Users/HP/Downloads/output.wav'
convert_mp3_to_wav(mp3_file, wav_file)
