"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Upload, X, Loader2 } from "lucide-react";

export default function PhotoUploadInput({
  previewUrl,
  onFileChange,
  maxSizeMb = 3,
}: {
  previewUrl: string;
  onFileChange: (file: File | null) => void;
  maxSizeMb?: number;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [localError, setLocalError] = useState("");

  const handleFile = (file: File | null) => {
    setLocalError("");
    if (!file) {
      onFileChange(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setLocalError("Please select an image file (JPG/PNG).");
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      setLocalError(`Photo must be under ${maxSizeMb} MB.`);
      return;
    }
    onFileChange(file);
  };

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;
    setStarting(true);
    setCameraError("");
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError("Camera is not available or permission was denied. Please use 'Choose File' instead.");
          setCameraOpen(false);
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    })();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOpen]);

  const openCamera = () => {
    setLocalError("");
    setCameraError("");
    if (typeof navigator !== "undefined" && typeof navigator.mediaDevices !== "undefined" && typeof navigator.mediaDevices.getUserMedia === "function") {
      setCameraOpen(true);
    } else {
      captureInputRef.current?.click();
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setCameraError("Camera is still starting. Please try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `camera-photo-${Date.now()}.jpg`, { type: "image/jpeg" });
          handleFile(file);
        }
        setCameraOpen(false);
      },
      "image/jpeg",
      0.9
    );
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={openCamera}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-3 py-2 text-xs font-bold text-black hover:brightness-110"
        >
          <Camera size={15} /> Take Photo
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-600 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
        >
          <Upload size={15} /> Choose File
        </button>
        {previewUrl ? (
          <button
            type="button"
            onClick={() => handleFile(null)}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/60 px-3 py-2 text-xs font-semibold text-red-300"
          >
            <X size={15} /> Remove
          </button>
        ) : null}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0] || null);
          e.target.value = "";
        }}
      />
      <input
        ref={captureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0] || null);
          e.target.value = "";
        }}
      />
      {previewUrl ? (
        <div className="mt-3 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Photo preview" className="h-24 w-24 rounded-xl border border-zinc-700 object-cover" />
          <p className="text-xs text-zinc-400">Photo preview — confirm it looks clear before submitting.</p>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-zinc-500">Photo is required. Take a photo with your camera or choose an image file (JPG/PNG, max {maxSizeMb} MB).</p>
      )}
      {localError ? <p className="mt-2 text-xs text-red-400">{localError}</p> : null}
      {cameraError ? <p className="mt-2 text-xs text-amber-300">{cameraError}</p> : null}

      {cameraOpen ? (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm" onClick={() => setCameraOpen(false)}>
          <div className="w-full max-w-md rounded-3xl border border-zinc-700 bg-zinc-950 p-4 text-white" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wide text-brand-orange">Take Member Photo</h3>
              <button type="button" onClick={() => setCameraOpen(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800">
                <X size={18} />
              </button>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-black">
              <video ref={videoRef} autoPlay playsInline muted className="max-h-[60vh] w-full object-cover" />
              {starting ? (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm text-zinc-300">
                  <Loader2 size={18} className="mr-2 animate-spin" /> Starting camera...
                </div>
              ) : null}
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={capturePhoto} disabled={starting} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-black disabled:opacity-50">
                <Camera size={16} /> Capture Photo
              </button>
              <button type="button" onClick={() => setCameraOpen(false)} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
