import { useState, type FormEvent } from "react";

export interface CaptureInput {
  file: File;
  heightCm: number;
}

type Unit = "cm" | "ftin";

export function CaptureForm({ onSubmit }: { onSubmit: (input: CaptureInput) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [unit, setUnit] = useState<Unit>("ftin");
  const [cm, setCm] = useState("");
  const [ft, setFt] = useState("");
  const [inches, setInches] = useState("");

  const heightCm = unit === "cm" ? Number(cm) : (Number(ft) * 12 + Number(inches || 0)) * 2.54;
  const heightOk = heightCm >= 100 && heightCm <= 230;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (file && heightOk) onSubmit({ file, heightCm });
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>1. Add a running video</h2>
      <div className="file-buttons">
        {/* On phones, `capture` opens the built-in camera, which can record at 60+ fps. */}
        <label className="button">
          Record video
          <input
            type="file"
            accept="video/*"
            capture="environment"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className="button secondary">
          Choose a file
          <input type="file" accept="video/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      {file && <p className="muted">Selected: {file.name}</p>}

      <details className="guide">
        <summary>How to film it</summary>
        <ul>
          <li>Phone still, at hip height, 3 to 5 m away, filming from the side.</li>
          <li>Whole body in frame for every stride. Good light, plain background.</li>
          <li>Treadmill is easiest. Record 15 to 30 seconds after warming up.</li>
          <li>Use 60 fps or higher if your camera allows it.</li>
        </ul>
      </details>

      <h2>2. Your height</h2>
      <p className="muted">Used to turn pixels into centimetres.</p>
      <div className="height-row">
        {unit === "cm" ? (
          <label>
            <input inputMode="numeric" value={cm} onChange={(e) => setCm(e.target.value)} placeholder="175" aria-label="Height in centimetres" />{" "}
            cm
          </label>
        ) : (
          <>
            <label>
              <input inputMode="numeric" value={ft} onChange={(e) => setFt(e.target.value)} placeholder="5" aria-label="Feet" /> ft
            </label>
            <label>
              <input inputMode="numeric" value={inches} onChange={(e) => setInches(e.target.value)} placeholder="9" aria-label="Inches" /> in
            </label>
          </>
        )}
        <button type="button" className="link" onClick={() => setUnit(unit === "cm" ? "ftin" : "cm")}>
          Use {unit === "cm" ? "feet and inches" : "centimetres"}
        </button>
      </div>

      <button type="submit" disabled={!file || !heightOk}>
        Analyze my form
      </button>
    </form>
  );
}
