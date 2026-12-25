import app


def test_format_output_text_drops_summary_block_and_formats_transcript_text():
    raw = (
        "Hello world.\n"
        "This is a spoken sentence with no punctuation.\n"
        "Summary: This is a model-generated wrap-up.\n"
        "The transcript should be readable and not end with a summary."
    )

    result = app.format_output_text(raw, preserve_paragraphs=True)

    assert "Summary:" not in result
    assert "model-generated wrap-up" not in result
    assert "Hello world." in result
    assert "The transcript should be readable and not end with a summary." in result
