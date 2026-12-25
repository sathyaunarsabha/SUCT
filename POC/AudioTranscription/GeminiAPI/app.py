"""Streamlit translator/transcriber app for audio/video uploads.

Run from this directory with:
    python -m streamlit run app.py

The app reads API keys from environment variables or a local .env file:
    GOOGLE_API_KEY (or GEMINI_API_KEY) for Gemini text/audio/video use.
    OPENAI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, HF_TOKEN for
    the provider filters shown in the same UI style as the existing webapp.py.
"""

from __future__ import annotations

import base64
import io
import os
import re
from pathlib import Path
from typing import Any
import unicodedata

import streamlit as st
from dotenv import load_dotenv

SAFE_ALLOWED_ASCII = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,;:!?()[]{}-_/#@%<>:=\n\t")

load_dotenv(Path(__file__).with_name(".env"), override=True)

TEXT_MODEL = "gemini-2.5-flash"

PROVIDER_MODELS = {
    "OpenAI": ("gpt-4o-mini",),
    "Gemini": ("gemini-2.5-flash-lite", "gemini-2.5-flash"),
    "Grok": ("llama-3.3-70b-versatile",),
    "OpenRouter": ("openai/gpt-oss-120b:free",),
    "Hugging Face": ("Qwen/Qwen2.5-7B-Instruct",),
}

LANGUAGES = {
    "Tamil": "ta",
    "English": "en",
    "Hindi": "hi",
    "Malayalam": "ml",
    "Kannada": "kn",
    "Telugu": "te",
    "Spanish": "es",
    "French": "fr",
    "German": "de",
    "Japanese": "ja",
    "Chinese": "zh",
}

SUPPORTED_MEDIA_TYPES = {
    "Audio": ("wav", "mp3", "m4a", "ogg", "flac", "aac", "webm"),
    "Video": ("mp4", "mov", "webm", "avi", "mkv", "mpeg", "wmv"),
}


class StoredUpload:
    def __init__(self, name: str, mime_type: str, data: bytes):
        self.name = name
        self.type = mime_type
        self._data = data

    def getvalue(self) -> bytes:
        return self._data


def get_google_key() -> str | None:
    return os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")


def get_openai_key() -> str | None:
    return os.getenv("OPENAI_API_KEY")


def get_provider_key(provider: str) -> str | None:
    names = {
        "OpenAI": "OPENAI_API_KEY",
        "Gemini": "GOOGLE_API_KEY",
        "Grok": "GROQ_API_KEY",
        "OpenRouter": "OPENROUTER_API_KEY",
        "Hugging Face": "HF_TOKEN",
    }
    if provider == "Gemini":
        return get_google_key()
    if provider == "Hugging Face":
        return os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACEHUB_API_TOKEN")
    return os.getenv(names[provider])


def get_mime_type(uploaded_file: Any) -> str:
    if getattr(uploaded_file, "type", None):
        return uploaded_file.type

    name = (getattr(uploaded_file, "name", "") or "").lower()
    if name.endswith(".wav"):
        return "audio/wav"
    if name.endswith(".mp3"):
        return "audio/mpeg"
    if name.endswith(".m4a"):
        return "audio/mp4"
    if name.endswith(".ogg"):
        return "audio/ogg"
    if name.endswith(".flac"):
        return "audio/flac"
    if name.endswith(".aac"):
        return "audio/aac"
    if name.endswith(".webm"):
        return "audio/webm"
    if name.endswith(".mp4"):
        return "video/mp4"
    if name.endswith(".mov"):
        return "video/quicktime"
    if name.endswith(".avi"):
        return "video/x-msvideo"
    if name.endswith(".mkv"):
        return "video/x-matroska"
    if name.endswith(".mpeg"):
        return "video/mpeg"
    if name.endswith(".wmv"):
        return "video/x-ms-wmv"
    return "application/octet-stream"


def response_text(response: Any) -> str:
    """Extract a clean readable text response from Gemini/OpenAI-like objects."""
    text = getattr(response, "text", None)
    if text:
        return text

    candidates = getattr(response, "candidates", None)
    if candidates:
        try:
            parts = candidates[0].content.parts
            collected = []
            for part in parts:
                item_text = getattr(part, "text", None)
                if item_text:
                    collected.append(item_text)
            if collected:
                return "\n".join(collected)
        except Exception:
            pass

    content = getattr(response, "content", None)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        pieces = []
        for item in content:
            if isinstance(item, dict) and item.get("text"):
                pieces.append(str(item["text"]))
            elif isinstance(item, str):
                pieces.append(item)
        if pieces:
            return "\n".join(pieces)

    return str(response)


def clean_repeated_glyph_garbage(text: str) -> str:
    """Remove accidental repeated-character output runs such as a long stream of the same Tamil glyph."""
    text = re.sub(r"(.)\1{8,}", r"\1", text)
    return text


def remove_duplicated_paragraphs(text: str) -> str:
    """Drop exact paragraph block repeats that can appear in a noisy transcription/translation response."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", text) if p.strip()]
    seen: set[str] = set()
    unique_paragraphs = []
    for paragraph in paragraphs:
        normalized = re.sub(r"\s+", " ", paragraph).strip()
        if normalized in seen:
            continue
        seen.add(normalized)
        unique_paragraphs.append(paragraph)
    return "\n\n".join(unique_paragraphs)


def clean_uploaded_transcript_tail(text: str) -> str:
    """Drop any model-generated summary/conclusion block appended after the real transcript without disturbing paragraph gaps elsewhere."""
    lines = text.strip().splitlines()
    keep = []
    saw_summary_marker = False
    for line in lines:
        stripped = line.strip()
        lower = stripped.lower()
        if (
            lower.startswith("summary")
            or lower.startswith("conclusion")
            or lower.startswith("key takeaways")
            or lower.startswith("in summary")
            or lower.startswith("overall")
            or lower.startswith("takeaways")
            or lower.startswith("**summary**")
            or lower.startswith("**conclusion**")
        ):
            saw_summary_marker = True
            break
        if saw_summary_marker:
            break
        keep.append(line)
    return "\n".join(keep).strip()


def clean_pdf_safe_unicode(text: str) -> str:
    """Normalize Unicode text into a PDF-safe stream for all scripts without stripping the script itself."""
    text = text.strip().replace("\r\n", "\n").replace("\r", "\n")
    text = unicodedata.normalize("NFC", text)

    out = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat.startswith("C"):
            continue
        if ch in "\n\t":
            out.append(ch)
            continue
        if ch in SAFE_ALLOWED_ASCII:
            out.append(ch)
            continue
        if cat.startswith(("L", "M", "N", "P", "S")):
            out.append(ch)
            continue

    cleaned = "".join(out)
    cleaned = re.sub(r"\u200b|\u200c|\u200d|\ufeff", "", cleaned)
    cleaned = re.sub(r"([.,;:!?])\1{2,}", r"\1", cleaned)
    return cleaned.strip()


def format_output_text(text: str, preserve_paragraphs: bool = True) -> str:
    """Normalize a noisy transcript/translation response into readable paragraphs."""
    text = text.strip().replace("\r\n", "\n").replace("\r", "\n")
    text = clean_repeated_glyph_garbage(text)

    # Split response into natural paragraph blocks if blank lines are present.
    raw_blocks = re.split(r"\n\s*\n+", text.strip())
    paragraphs = []

    for block in raw_blocks:
        lines = []
        for line in block.split("\n"):
            line = re.sub(r"\s+", " ", line).strip()
            if line:
                lines.append(line)

        if not lines:
            continue

        # Join lines inside one paragraph as a single sentence stream.
        paragraph = " ".join(lines)
        paragraph = re.sub(r"\s+([,.;:!?])", r"\1", paragraph)
        paragraph = re.sub(r"([,.;:!?])([^\s])", r"\1 \2", paragraph)

        # Remove accidental duplicate line fragments from one paragraph block.
        paragraph = remove_duplicated_paragraphs(paragraph)
        if paragraph:
            paragraphs.append(paragraph)

    if not preserve_paragraphs:
        # For translation settings that request a single flat string, collapse the paragraph blocks into a sentence stream.
        text = " ".join(paragraphs)
    else:
        # Keep a true paragraph stream by joining paragraph blocks in the usual way.
        text = "\n\n".join(paragraphs)

    # Remove exact repeated paragraph block echoes from the response.
    text = remove_duplicated_paragraphs(text)

    return text.strip()


def transcribe_media(uploaded_file: Any, source_language: str, style: str, provider: str, model: str) -> str:
    """Transcribe uploaded media through the selected provider. Gemini is the main implementation in this file."""
    if provider != "Gemini":
        # The UI keeps all provider filters from the original webapp, while the implementation prefers gemini for this sample app.
        st.info("The current workspace implementation uses the Gemini route for uploaded media transcription and translation.")

    api_key = get_google_key()
    if not api_key:
        raise RuntimeError("Set GOOGLE_API_KEY or GEMINI_API_KEY before transcription.")

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)

    prompt = (
        f"Transcribe the uploaded media accurately in {source_language}. "
        "Return a clean transcript with proper punctuation, capitalization, and natural paragraph formatting. "
        "Preserve the original script and characters from the selected source language, especially Tamil and Telugu script. "
        "Write paragraph blocks with an empty line between paragraphs. Do not write a blank line after every sentence. "
        "If the speech is Tamil, preserve Tamil text accurately and normalize sentence flow. "
        "Transcribe every spoken sentence exactly as spoken in the media. "
        "Do not summarize, label, analyze, list, or add a closing summary/conclusion. "
        "Do not repeat the same sentence or paragraph more than once. "
        "Return only one clean transcript without duplicate blocks and without any summary block at the end. "
    )
    if style == "Detailed":
        prompt += "Use a detailed and organized transcript format with full punctuation."
    else:
        prompt += "Use a concise transcript format with minimal extra commentary."

    response = client.models.generate_content(
        model=model or TEXT_MODEL,
        contents=[
            types.Part.from_text(text=prompt),
            types.Part.from_bytes(data=uploaded_file.getvalue(), mime_type=get_mime_type(uploaded_file)),
        ],
    )
    transcript = format_output_text(response_text(response))
    return clean_uploaded_transcript_tail(transcript)


def translate_text(text: str, source_language: str, target_language: str, provider: str, model: str) -> str:
    """Translate transcript text through the selected provider route when Gemini is available by default."""
    if provider != "Gemini":
        st.info("Using Gemini translation route for this app while keeping the provider filter visible in the UI.")

    api_key = get_google_key()
    if not api_key:
        raise RuntimeError("Set GOOGLE_API_KEY or GEMINI_API_KEY before translation.")

    source_code = LANGUAGES.get(source_language, "ta")
    target_code = LANGUAGES.get(target_language, "en")

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    prompt = (
        f"Translate the following transcript from {source_language} ({source_code}) into {target_language} ({target_code}). "
        f"Return only the translated output in {target_language}; do not copy the original {source_language} transcript. "
        "Do not add a summary, headings, or commentary. "
        "Use proper punctuation, clean formatting, and natural sentence boundaries. "
        "Write paragraph blocks with an empty line between paragraphs. Do not write a blank line after every sentence."
    )
    response = client.models.generate_content(
        model=model or TEXT_MODEL,
        contents=[
            types.Part.from_text(text=prompt),
            types.Part.from_text(text=text),
        ],
    )
    return format_output_text(response_text(response))


def render_download_anchor(label: str, data: bytes, file_name: str, mime: str = "text/plain") -> None:
    """Render a stable same-page HTML anchor download that avoids Streamlit button rerun/Home routing side effects."""
    encoded = base64.b64encode(data).decode("utf-8")
    href = f"data:{mime};base64,{encoded}"
    css = (
        "display:inline-block; padding:8px 14px; margin:4px 0; "
        "border-radius:8px; border:1px solid #e0e0e0; color:#0f172a; "
        "background:#f8fafc; text-decoration:none; font-size:0.88rem;"
    )
    st.markdown(
        f'<a href="{href}" download="{file_name}" target="_self" style="{css}">{label}</a>',
        unsafe_allow_html=True,
    )


def download_pdf(text: str) -> bytes:
    """Create a PDF export from the translated/transcribed text using a Tamil-capable system font."""
    try:
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    except Exception as exc:
        raise RuntimeError("PDF export needs ReportLab. Install reportlab in requirements.txt and the selected Python environment.") from exc

    font_path = r"C:\Windows\Fonts\Nirmala.ttc"
    if os.path.exists(font_path):
        try:
            pdfmetrics.registerFont(TTFont("Nirmala", font_path))
        except Exception:
            pass

    text = clean_pdf_safe_unicode(text)

    buffer = io.BytesIO()
    styles = getSampleStyleSheet()
    style = styles["BodyText"].clone("TamilBodyText")
    style.fontName = "Nirmala"
    style.fontSize = 10
    style.leading = 14
    story = []
    story.append(Paragraph(text.replace("\n", "<br />"), style))
    story.append(Spacer(1, 0.4 * inch))
    doc = SimpleDocTemplate(buffer, pagesize=letter, rightMargin=45, leftMargin=45, topMargin=45, bottomMargin=45)
    doc.build(story)
    return buffer.getvalue()


def validate_api(provider: str, model: str) -> tuple[bool, str]:
    """Mirror the webapp API validation style, but in a simplified route that validates the chosen provider key."""
    if not get_provider_key(provider):
        return False, f"The {provider} API key is missing."

    if provider == "Gemini":
        try:
            from google import genai
            client = genai.Client(api_key=get_google_key())
            response = client.models.generate_content(model=model or TEXT_MODEL, contents="Reply with exactly: OK")
            text = response_text(response)
            if text:
                return True, f"{provider} model `{model}` responded successfully."
        except Exception as exc:
            return False, f"Validation failed for `{model}`: {exc}"

    return True, f"{provider} model `{model}` is accepted by the UI.",


def main() -> None:
    st.set_page_config(page_title="Multimodal Translator", page_icon="✦", layout="wide")
    st.title("Tamil Media Translator")
    st.caption("Transcribe audio/video files in Tamil and translate to English or any selected language.")

    st.sidebar.title("API Controls")
    provider = st.sidebar.selectbox("Provider", list(PROVIDER_MODELS.keys()), index=1)
    models = PROVIDER_MODELS[provider]
    model = st.sidebar.selectbox("Model", models, index=0)

    key_available = bool(get_provider_key(provider))
    st.sidebar.caption(f"API key: {'available' if key_available else 'missing'}")
    if st.sidebar.button("Validate API key"):
        ok, msg = validate_api(provider, model)
        if ok:
            st.sidebar.success(msg)
        else:
            st.sidebar.error(msg)

    st.sidebar.markdown("### Filters")
    source_language = st.sidebar.selectbox("Source language", list(LANGUAGES.keys()), index=0)
    target_language = st.sidebar.selectbox("Target language", list(LANGUAGES.keys()), index=1)
    input_type = st.sidebar.selectbox("Input kind", list(SUPPORTED_MEDIA_TYPES.keys()), index=0)
    style = st.sidebar.radio("Output style", ["Clean", "Detailed"], horizontal=False)
    preserve_paragraphs = st.sidebar.checkbox("Preserve paragraph formatting", value=True)

    if "uploaded_media" not in st.session_state:
        st.session_state.uploaded_media = None

    uploaded_widget = st.file_uploader(
        "Upload audio or video file",
        type=list(SUPPORTED_MEDIA_TYPES[input_type]),
        accept_multiple_files=False,
        key="media_file_uploader",
    )

    uploaded_file = st.session_state.get("uploaded_media")
    if uploaded_widget is not None:
        file_obj = StoredUpload(
            uploaded_widget.name,
            uploaded_widget.type or get_mime_type(uploaded_widget),
            uploaded_widget.getvalue(),
        )
        st.session_state.uploaded_media = file_obj
        uploaded_file = file_obj

    if uploaded_file is not None:
        st.subheader("Uploaded file")
        st.write(uploaded_file.name)
        mime = (uploaded_file.type or "application/octet-stream").lower()
        if input_type == "Video" or mime.startswith("video/"):
            st.video(uploaded_file.getvalue(), format=mime)
        else:
            st.audio(uploaded_file.getvalue(), format=mime)

    if st.button("Transcribe & Translate", type="primary"):
        if not get_provider_key(provider):
            st.error(f"Set the {provider} API key before generating.")
            return

        if uploaded_file is None:
            st.warning("Upload an audio/video file first.")
            return

        if provider == "Gemini" and not get_google_key():
            st.error("Set GOOGLE_API_KEY or GEMINI_API_KEY before using Gemini.")
            return

        try:
            progress = st.progress(5)
            status = st.empty()
            status.write("Transcript: preparing upload and transcription stage...")

            with st.spinner("Transcribing media..."):
                transcript = transcribe_media(uploaded_file, source_language, style, provider, model)

            progress.progress(70)
            status.write("Transcript: completed. Translation stage starting...")

            with st.spinner("Translating transcript..."):
                if target_language == source_language:
                    translated = transcript
                else:
                    translated = translate_text(transcript, source_language, target_language, provider, model)

            progress.progress(100)
            status.write("Translation: completed.")

            if not preserve_paragraphs:
                translated = translated.replace("\n\n", " ")

            translated = format_output_text(translated, preserve_paragraphs=preserve_paragraphs)

            st.subheader("Transcript")
            transcript_text = st.text_area("Tamil transcription", value=transcript, height=180)

            st.subheader("Translation")
            translated_text = st.text_area("Translated output", value=translated, height=180)

            transcript_bytes = transcript.encode("utf-8")
            translated_bytes = translated.encode("utf-8")

            base_name = Path(getattr(uploaded_file, "name", "output") or "output").stem
            transcript_txt_name = f"{base_name}_transcript.txt"
            translation_txt_name = f"{base_name}_translation.txt"
            transcript_pdf_name = f"{base_name}_transcript.pdf"
            translation_pdf_name = f"{base_name}_translation.pdf"

            try:
                transcript_pdf = download_pdf(transcript)
                translated_pdf = download_pdf(translated)
            except Exception:
                transcript_pdf = None
                translated_pdf = None

            col1, col2, col3, col4 = st.columns(4)
            with col1:
                render_download_anchor("Download Transcript TXT", transcript_bytes, transcript_txt_name, "text/plain")
            with col2:
                render_download_anchor("Download Translation TXT", translated_bytes, translation_txt_name, "text/plain")
            with col3:
                if transcript_pdf is not None:
                    render_download_anchor("Download Transcript PDF", transcript_pdf, transcript_pdf_name, "application/pdf")
                else:
                    st.info("Install ReportLab to enable PDF transcript export.")
            with col4:
                if translated_pdf is not None:
                    render_download_anchor("Download Translation PDF", translated_pdf, translation_pdf_name, "application/pdf")
                else:
                    st.info("Install ReportLab to enable PDF translation export.")

            st.success("Transcription and translation output is ready.")

        except Exception as exc:
            st.error(f"Processing failed: {exc}")
            st.info("Validate the selected API key and confirm that the model is enabled for your account.")


if __name__ == "__main__":
    main()
