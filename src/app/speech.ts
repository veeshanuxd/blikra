import { useEffect, useRef, useState } from "react";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechConstructor = new () => SpeechRecognitionLike;

function recognitionConstructor(): SpeechConstructor | null {
  if (typeof window === "undefined") return null;
  const candidate = window as Window & { webkitSpeechRecognition?: SpeechConstructor; SpeechRecognition?: SpeechConstructor };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

export function speechInputSupported(): boolean {
  return recognitionConstructor() != null;
}

export function useSpeechInput(onTranscript: (text: string) => void): {
  supported: boolean;
  listening: boolean;
  error: string | null;
  toggle: () => void;
} {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recognition, setRecognition] = useState<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const supported = speechInputSupported();

  useEffect(() => {
    const Ctor = recognitionConstructor();
    if (!Ctor) return;
    const next = new Ctor();
    next.lang = "en-US";
    next.interimResults = false;
    next.continuous = false;
    next.onresult = (event) => {
      const transcript = event.results[event.results.length - 1]?.[0]?.transcript?.trim();
      if (transcript) onTranscriptRef.current(transcript);
    };
    next.onerror = () => {
      setError("The microphone isn't available. You can type instead.");
      setListening(false);
    };
    next.onend = () => setListening(false);
    setRecognition(next);
    return () => {
      next.onresult = null;
      next.onerror = null;
      next.onend = null;
      try {
        next.stop();
      } catch {
        // Already stopped.
      }
    };
  }, []);

  const toggle = () => {
    if (!recognition) return;
    setError(null);
    if (listening) {
      recognition.stop();
      setListening(false);
      return;
    }
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError("The microphone isn't available. You can type instead.");
    }
  };

  return { supported, listening, error, toggle };
}
