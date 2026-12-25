"""Streamlit multimodal web app based on the day18 notebook.

Run from this directory with:
    streamlit run webapp.py

The app reads API keys from environment variables or a local .env file:
    GOOGLE_API_KEY (or GEMINI_API_KEY) for Gemini text, vision, audio, and TTS
    OPENAI_API_KEY for text-to-image generation
"""

from __future__ import annotations

import base64
import io
import os
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import streamlit as st
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"), override=True)

TEXT_MODEL = "gemini-2.5-flash"
IMAGE_MODEL = "gpt-image-1"
TTS_MODEL = "gemini-2.5-flash-preview-tts"


@dataclass(frozen=True)
class TabConfig:
    input_kind: str
    output_kind: str
    providers: dict[str, tuple[str, ...]]
    prompt_hint: str
    upload_types: tuple[str, ...] = ()


TAB_CONFIGS = {
    "Text to text": TabConfig("text", "text", {
        "OpenAI": ("gpt-4o-mini",), "Gemini": ("gemini-2.5-flash-lite", "gemini-2.5-flash"),
        "Grok": ("llama-3.3-70b-versatile",), "OpenRouter": ("openai/gpt-oss-120b:free",),
        "Hugging Face": ("Qwen/Qwen2.5-7B-Instruct",),
    }, "Ask a question or give an instruction."),
    "Text to image": TabConfig("text", "image", {"OpenAI": ("gpt-image-1",)}, "Describe the image to create."),
    "Image to text": TabConfig("image", "text", {
        "OpenAI": ("gpt-4o-mini",), "Gemini": ("gemini-2.5-flash",),
        "Grok": ("meta-llama/llama-4-scout-17b-16e-instruct",),
        "OpenRouter": ("qwen/qwen2.5-vl-32b-instruct:free",),
    }, "Describe, extract, translate, or analyze the image.", ("png", "jpg", "jpeg", "webp")),
    "Image to video": TabConfig("image", "video", {"Gemini": ("veo-3.1-generate-preview",)}, "Describe the motion and scene for the video.", ("png", "jpg", "jpeg", "webp")),
    "Video to image": TabConfig("video", "image", {"Gemini": ("gemini-2.5-flash",)}, "Describe the image to create from this video.", ("mp4", "mov", "webm", "avi")),
    "Text to video": TabConfig("text", "video", {"Gemini": ("veo-3.1-generate-preview",)}, "Describe the video to create."),
    "Video to text": TabConfig("video", "text", {"Gemini": ("gemini-2.5-flash",)}, "Transcribe, summarize, or analyze this video.", ("mp4", "mov", "webm", "avi")),
}


def get_google_key() -> str | None:
    return os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")


def get_openai_key() -> str | None:
    return os.getenv("OPENAI_API_KEY")


def get_provider_key(provider: str) -> str | None:
    names = {
        "OpenAI": "OPENAI_API_KEY", "Gemini": "GOOGLE_API_KEY", "Grok": "GROQ_API_KEY",
        "OpenRouter": "OPENROUTER_API_KEY", "Hugging Face": "HF_TOKEN",
    }
    if provider == "Gemini":
        return get_google_key()
    if provider == "Hugging Face":
        return os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACEHUB_API_TOKEN")
    return os.getenv(names[provider])


def get_langchain_model(provider: str, model: str):
    if provider == "OpenAI":
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(model=model)
    if provider == "Gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(model=model, google_api_key=get_google_key())
    if provider == "Grok":
        from langchain_groq import ChatGroq
        return ChatGroq(model=model)
    if provider == "OpenRouter":
        from langchain_openrouter import ChatOpenRouter
        return ChatOpenRouter(model=model)
    from langchain_huggingface import ChatHuggingFace, HuggingFaceEndpoint
    return ChatHuggingFace(
        llm=HuggingFaceEndpoint(
            repo_id=model,
            task="text-generation",
            provider="featherless-ai",
            huggingfacehub_api_token=get_provider_key("Hugging Face"),
            max_new_tokens=512,
        )
    )


def validate_model(provider: str, model: str) -> tuple[bool, str]:
    try:
        if not get_provider_key(provider):
            return False, f"The {provider} API key is missing."
        get_langchain_model(provider, model).invoke("Reply with exactly: OK")
        return True, f"{provider} model `{model}` responded successfully; the API key is valid."
    except Exception as error:
        return False, f"Validation failed for `{model}`: {error}"


@st.cache_resource(show_spinner=False)
def get_gemini_client(api_key: str):
    from google import genai

    return genai.Client(api_key=api_key)


def response_text(response: Any) -> str:
    """Extract text from the Gemini/OpenAI response shape."""
    text = getattr(response, "text", None)
    if text:
        return text

    content = getattr(response, "content", None)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and item.get("text"):
                parts.append(item["text"])
            elif isinstance(item, str):
                parts.append(item)
        if parts:
            return "\n".join(parts)
    return str(content or response)


def build_gemini_input(input_modality: str, prompt: str, uploaded_file: Any) -> list[Any]:
    from google.genai import types

    if input_modality == "Image":
        instruction = prompt.strip() or "Describe this image in detail."
    elif input_modality == "Audio":
        instruction = prompt.strip() or "Transcribe this audio accurately."
    else:
        instruction = prompt.strip()

    parts = [types.Part.from_text(text=instruction)]

    if input_modality == "Image":
        parts.append(
            types.Part.from_bytes(
                data=uploaded_file.getvalue(),
                mime_type=uploaded_file.type or "image/png",
            )
        )
    elif input_modality == "Audio":
        parts.append(
            types.Part.from_bytes(
                data=uploaded_file.getvalue(),
                mime_type=uploaded_file.type or "audio/mpeg",
            )
        )
    return parts


def understand_input(provider: str, input_modality: str, prompt: str, uploaded_file: Any, model: str = TEXT_MODEL) -> str:
    """Use the selected LangChain model for text or image understanding."""
    message_content: Any = prompt.strip()
    if input_modality == "image":
        raw = base64.b64encode(uploaded_file.getvalue()).decode("utf-8")
        mime = uploaded_file.type or "image/png"
        message_content = [
            {"type": "text", "text": prompt.strip() or "Describe this image in detail."},
            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{raw}"}},
        ]
    from langchain_core.messages import HumanMessage
    return response_text(get_langchain_model(provider, model).invoke([HumanMessage(content=message_content)]))


def understand_video(model: str, prompt: str, uploaded_file: Any) -> str:
    from google.genai import types

    response = get_gemini_client(get_google_key()).models.generate_content(
        model=model,
        contents=[
            types.Part.from_text(text=prompt.strip() or "Describe this video in detail."),
            types.Part.from_bytes(data=uploaded_file.getvalue(), mime_type=uploaded_file.type),
        ],
    )
    return response_text(response)


def generate_video(model: str, prompt: str, uploaded_file: Any = None) -> bytes:
    from google.genai import types

    client = get_gemini_client(get_google_key())
    config = types.GenerateVideosConfig(number_of_videos=1, duration_seconds=8, aspect_ratio="16:9")
    arguments: dict[str, Any] = {"model": model, "prompt": prompt, "config": config}
    if uploaded_file is not None:
        arguments["image"] = types.Image.from_bytes(
            data=uploaded_file.getvalue(), mime_type=uploaded_file.type
        )
    operation = client.models.generate_videos(**arguments)
    while not operation.done:
        operation = client.operations.get(operation)
    return operation.response.generated_videos[0].video.video_bytes


def generate_image(prompt: str, model: str = IMAGE_MODEL) -> bytes:
    from openai import OpenAI

    client = OpenAI(api_key=get_openai_key())
    result = client.images.generate(model=model, prompt=prompt, size="1024x1024")
    image_data = result.data[0]
    if getattr(image_data, "b64_json", None):
        return base64.b64decode(image_data.b64_json)
    if getattr(image_data, "url", None):
        import requests

        download = requests.get(image_data.url, timeout=60)
        download.raise_for_status()
        return download.content
    raise RuntimeError("The image provider returned no image data.")


def generate_audio(text: str, voice_name: str) -> bytes:
    from google.genai import types

    client = get_gemini_client(get_google_key())
    response = client.models.generate_content(
        model=TTS_MODEL,
        contents=text,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                )
            ),
        ),
    )
    audio_data = response.candidates[0].content.parts[0].inline_data.data
    return pcm_to_wav(audio_data)


def pcm_to_wav(pcm_data: bytes, sample_rate: int = 24000) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(pcm_data)
    return output.getvalue()


def validate_inputs(input_modality: str, prompt: str, uploaded_file: Any) -> bool:
    if input_modality == "Text" and not prompt.strip():
        st.warning("Enter a text prompt first.")
        return False
    if input_modality != "Text" and uploaded_file is None:
        st.warning(f"Upload an {input_modality.lower()} file first.")
        return False
    return True


def render_output(output_modality: str, source_text: str, voice_name: str) -> None:
    if output_modality == "Text":
        st.subheader("Text output")
        st.write(source_text)
        return

    if output_modality == "Image":
        if not get_openai_key():
            raise RuntimeError("Set OPENAI_API_KEY to generate images.")
        with st.spinner("Generating image..."):
            image_bytes = generate_image(source_text)
        st.image(image_bytes, use_container_width=True)
        st.download_button("Download image", image_bytes, "generated.png", "image/png")
        return

    if not get_google_key():
        raise RuntimeError("Set GOOGLE_API_KEY or GEMINI_API_KEY to generate audio.")
    with st.spinner("Generating audio..."):
        audio_bytes = generate_audio(source_text, voice_name)
    st.audio(audio_bytes, format="audio/wav")
    st.download_button("Download audio", audio_bytes, "generated.wav", "audio/wav")


def render_tab_input(tab_name: str, config: TabConfig) -> tuple[str, Any]:
    prompt = ""
    uploaded_file = None
    if config.input_kind == "text":
        prompt = st.text_area(
            "Prompt",
            height=180,
            placeholder=config.prompt_hint,
            key=f"prompt_{tab_name}",
        )
    else:
        uploaded_file = st.file_uploader(
            "Upload file",
            type=list(config.upload_types),
            key=f"upload_{tab_name}",
        )
        prompt = st.text_area(
            "Instruction",
            height=120,
            placeholder=config.prompt_hint,
            key=f"instruction_{tab_name}",
        )
        if uploaded_file and config.input_kind == "image":
            st.image(uploaded_file, use_container_width=True)
        elif uploaded_file:
            st.video(uploaded_file)
    return prompt, uploaded_file


def render_tab_result(config: TabConfig, provider: str, model: str, prompt: str, uploaded_file: Any) -> None:
    if config.output_kind == "text":
        with st.spinner("Analyzing input..."):
            text = understand_video(model, prompt, uploaded_file) if config.input_kind == "video" else understand_input(provider, config.input_kind, prompt, uploaded_file, model)
        st.write(text)
        return

    if config.output_kind == "image":
        if config.input_kind == "video":
            with st.spinner("Analyzing video..."):
                prompt = understand_video(model, prompt, uploaded_file)
            prompt += "\nCreate a single representative image based on this video description."
        with st.spinner("Generating image..."):
            image = generate_image(prompt)
        st.image(image, use_container_width=True)
        st.download_button("Download image", image, "generated.png", "image/png")
        return

    with st.spinner("Generating video... This can take a few minutes."):
        video = generate_video(model, prompt, uploaded_file)
    st.video(video)
    st.download_button("Download video", video, "generated.mp4", "video/mp4")


def main() -> None:
    st.set_page_config(page_title="Multimodal Studio", page_icon="✦", layout="wide")
    st.title("Multimodal Studio")
    st.caption("Seven workflows for text, image, and video generation and understanding.")

    tabs = st.tabs(list(TAB_CONFIGS))
    for tab, (tab_name, config) in zip(tabs, TAB_CONFIGS.items()):
        with tab:
            left, right = st.columns([1, 1], gap="large")
            with left:
                st.subheader(f"{tab_name} model")
                provider = st.selectbox("Provider", list(config.providers), key=f"provider_{tab_name}")
                model = st.selectbox("Model", config.providers[provider], key=f"model_{tab_name}")
                st.session_state.active_provider = provider
                if st.button("Validate API key", key=f"validate_{tab_name}", disabled=not bool(model)):
                    valid, message = validate_model(provider, model)
                    (st.success if valid else st.error)(message)
                st.caption(f"API key: {'available' if get_provider_key(provider) else 'missing'}")
                st.divider()
                prompt, uploaded_file = render_tab_input(tab_name, config)
                generate = st.button("Generate", type="primary", use_container_width=True, key=f"generate_{tab_name}")
            with right:
                st.subheader("Output")
                if generate:
                    if not get_provider_key(provider):
                        st.error(f"Set the {provider} API key before generating.")
                    elif config.input_kind == "text" and not prompt.strip():
                        st.warning("Enter a prompt first.")
                    elif config.input_kind != "text" and uploaded_file is None:
                        st.warning("Upload a file first.")
                    elif config.output_kind == "image" and not get_openai_key():
                        st.error("Image output requires OPENAI_API_KEY for the image-generation step.")
                    else:
                        try:
                            render_tab_result(config, provider, model, prompt, uploaded_file)
                        except Exception as error:
                            st.error(f"Generation failed: {error}")
                            st.info("Validate the selected API key and confirm that the model is enabled for your account.")
                else:
                    st.info("Your result will appear here.")


if __name__ == "__main__":
    main()
