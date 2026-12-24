import type { ChunkSource, Reply } from "./types";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

export async function fetchAssistantReply(
  prompt: string,
  focusChapterId?: number,
  onToken?: (token: string) => void,
  onSources?: (sources: ChunkSource[]) => void,
): Promise<Reply> {
  const body: Record<string, unknown> = { query: prompt, top_k: 5 };
  if (focusChapterId != null) {
    body.chapter_slug = undefined;
  }

  const response = await fetch(`${BACKEND_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Chat request failed: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let content = "";
  let sources: ChunkSource[] = [];
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
      const raw = line.slice(6);
      try {
        const event = JSON.parse(raw);
        if (event.type === "metadata") {
          sources = event.sources ?? [];
          onSources?.(sources);
        } else if (event.token) {
          content += event.token;
          onToken?.(event.token);
        }
      } catch {
        // malformed SSE line — skip
      }
    }
  }

  return { content: content || "No response received.", sources };
}

export async function transcribeAudio(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("audio", blob, "recording.webm");

  const response = await fetch(`${BACKEND_URL}/transcribe`, {
    method: "POST",
    body: form,
  });

  if (!response.ok) {
    throw new Error(`Transcription failed: ${response.status}`);
  }

  const data = await response.json();
  return data.transcript as string;
}

export async function synthesizeSpeech(
  text: string,
  languageCode = "en-IN",
): Promise<Blob> {
  const response = await fetch(`${BACKEND_URL}/transcribe/speak`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language_code: languageCode }),
  });
  if (!response.ok) {
    throw new Error(`Speech synthesis failed: ${response.status}`);
  }
  return response.blob();
}
