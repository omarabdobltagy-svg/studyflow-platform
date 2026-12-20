import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Speaking instead of typing.
 *
 * The words land in the composer as they are recognised, so the student watches
 * his sentence being written and can fix a word before sending — a recording
 * that only becomes text after he stops gives him nothing to trust until the
 * end. The microphone level drives the bars, which is the only honest sign that
 * the phone is hearing him.
 *
 * Arabic recognition is the browser's own (`ar-EG`); nothing is uploaded from
 * here beyond what the browser already does for its speech service.
 */

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } } & ArrayLike<{ transcript: string }>>;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const holder = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return holder.SpeechRecognition ?? holder.webkitSpeechRecognition ?? null;
}

const MAX_RECORDING_MS = 90_000;

export interface VoiceState {
  supported: boolean;
  recording: boolean;
  level: number;
  elapsedMs: number;
  errorAr: string | null;
  start: () => Promise<void>;
  stop: () => void;
  clearError: () => void;
}

export function useVoice(onText: (text: string, isFinal: boolean) => void): VoiceState {
  const [supported] = useState(() => Boolean(recognitionCtor()));
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorAr, setErrorAr] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const startedAtRef = useRef(0);
  const finalRef = useRef("");
  const stoppedByUs = useRef(false);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const teardown = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = 0;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
    setLevel(0);
    setRecording(false);
  }, []);

  const stop = useCallback(() => {
    stoppedByUs.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recognitionRef.current = null;
    teardown();
    if (finalRef.current.trim()) onTextRef.current(finalRef.current.trim(), true);
  }, [teardown]);

  const start = useCallback(async () => {
    if (recording) return;
    setErrorAr(null);
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setErrorAr("المتصفح ده مش بيدعم الكتابة بالصوت. استخدم كروم على أندرويد، أو اكتب عادي.");
      return;
    }
    finalRef.current = "";
    stoppedByUs.current = false;

    // The meter first: if the microphone is refused, the student is told before
    // the recogniser starts listening to nothing.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const ctx = new AudioCtor();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        const buffer = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(buffer);
          let sum = 0;
          for (let index = 0; index < buffer.length; index += 1) {
            const deviation = (buffer[index] - 128) / 128;
            sum += deviation * deviation;
          }
          const rms = Math.sqrt(sum / buffer.length);
          setLevel((previous) => previous * 0.6 + Math.min(1, rms * 3.2) * 0.4);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    } catch {
      setErrorAr("مش قادر أفتح الميكروفون. لازم تسمح للمتصفح يستخدمه من الإعدادات.");
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "ar-EG";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result?.[0]?.transcript ?? "";
        if (!text) continue;
        if (result.isFinal) finalRef.current = `${finalRef.current} ${text}`.trim();
        else interim = `${interim} ${text}`.trim();
      }
      const combined = `${finalRef.current} ${interim}`.trim();
      if (combined) onTextRef.current(combined, false);
    };
    recognition.onerror = (event) => {
      const code = event?.error ?? "";
      if (code === "not-allowed" || code === "service-not-allowed") {
        setErrorAr("المتصفح رفض الميكروفون. سمّح له من الإعدادات وجرب تاني.");
      } else if (code === "network") {
        setErrorAr("التعرف على الصوت محتاج نت. جرب تاني وانت متصل.");
      } else if (code === "no-speech") {
        setErrorAr("مسمعتش حاجة. قرّب الميكروفون وجرب تاني.");
      }
    };
    recognition.onend = () => {
      if (stoppedByUs.current) return;
      // The browser ends recognition on its own after a pause: keep the words
      // that were said and stop cleanly instead of pretending to still listen.
      teardown();
      if (finalRef.current.trim()) onTextRef.current(finalRef.current.trim(), true);
    };

    try {
      recognition.start();
    } catch {
      teardown();
      setErrorAr("مش قادر أبدأ التسجيل. جرب تاني.");
      return;
    }
    recognitionRef.current = recognition;
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setRecording(true);
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      setElapsedMs(elapsed);
      if (elapsed >= MAX_RECORDING_MS) stop();
    }, 120);
  }, [recording, stop, teardown]);

  useEffect(() => {
    return () => {
      stoppedByUs.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        /* nothing to abort */
      }
      teardown();
    };
  }, [teardown]);

  return {
    supported,
    recording,
    level,
    elapsedMs,
    errorAr,
    start,
    stop,
    clearError: () => setErrorAr(null),
  };
}

export function recordingClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
