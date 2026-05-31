"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";

type Mode = "url" | "text" | "wifi" | "vcard";

const PRESET_FG = ["#000000", "#1e293b", "#667eea", "#764ba2", "#f5576c", "#f093fb", "#00b894", "#0984e3", "#fdcb6e", "#e17055"];
const PRESET_BG = ["#ffffff", "#f8fafc", "#fef3c7", "#dbeafe", "#fce7f3", "#dcfce7", "#fae8ff", "#fff7ed", "#e0f2fe", "#f0fdf4"];

function escapeWifi(s: string) {
  return s.replace(/([\\;,":])/g, "\\$1");
}

function buildVCard(v: {
  firstName: string; lastName: string; org: string; title: string;
  phone: string; email: string; url: string; address: string;
}) {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${v.lastName};${v.firstName};;;`,
    `FN:${v.firstName} ${v.lastName}`.trim(),
  ];
  if (v.org) lines.push(`ORG:${v.org}`);
  if (v.title) lines.push(`TITLE:${v.title}`);
  if (v.phone) lines.push(`TEL;TYPE=CELL:${v.phone}`);
  if (v.email) lines.push(`EMAIL:${v.email}`);
  if (v.url) lines.push(`URL:${v.url}`);
  if (v.address) lines.push(`ADR:;;${v.address};;;;`);
  lines.push("END:VCARD");
  return lines.join("\n");
}

export default function QRGenerator() {
  const [mode, setMode] = useState<Mode>("url");

  // basic
  const [urlText, setUrlText] = useState("https://www.anthropic.com");
  const [plainText, setPlainText] = useState("Hello, world!");

  // wifi
  const [wifi, setWifi] = useState({ ssid: "MyWiFi", password: "secret123", encryption: "WPA", hidden: false });

  // vcard
  const [vcard, setVcard] = useState({
    firstName: "John", lastName: "Doe", org: "Acme Inc.", title: "Engineer",
    phone: "+1234567890", email: "john@example.com", url: "https://example.com", address: "123 Main St",
  });

  // style
  const [fg, setFg] = useState("#1e293b");
  const [bg, setBg] = useState("#ffffff");
  const [size, setSize] = useState(320);
  const [margin, setMargin] = useState(2);
  const [ecLevel, setEcLevel] = useState<"L" | "M" | "Q" | "H">("M");

  // frame
  const [frameTop, setFrameTop] = useState("");
  const [frameBottom, setFrameBottom] = useState("SCAN ME");
  const [frameColor, setFrameColor] = useState("#764ba2");
  const [frameTextColor, setFrameTextColor] = useState("#ffffff");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [svgString, setSvgString] = useState("");
  const [error, setError] = useState("");

  const payload = useMemo(() => {
    switch (mode) {
      case "url": return urlText.trim();
      case "text": return plainText;
      case "wifi":
        return `WIFI:T:${wifi.encryption};S:${escapeWifi(wifi.ssid)};P:${escapeWifi(wifi.password)};${wifi.hidden ? "H:true;" : ""};`;
      case "vcard": return buildVCard(vcard);
    }
  }, [mode, urlText, plainText, wifi, vcard]);

  useEffect(() => {
    if (!payload) {
      setError("Enter content to generate QR code");
      return;
    }
    setError("");
    const opts = {
      errorCorrectionLevel: ecLevel,
      margin,
      width: size,
      color: { dark: fg, light: bg },
    };

    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, payload, opts).catch((e) => setError(e.message));
    }
    QRCode.toString(payload, { ...opts, type: "svg" })
      .then(setSvgString)
      .catch((e) => setError(e.message));
  }, [payload, fg, bg, size, margin, ecLevel]);

  const downloadPNG = () => {
    if (!canvasRef.current) return;
    const composed = composeWithFrame("png");
    if (!composed) return;
    const link = document.createElement("a");
    link.download = "qrcode.png";
    link.href = composed;
    link.click();
  };

  const downloadSVG = () => {
    const composed = composeWithFrame("svg");
    if (!composed) return;
    const blob = new Blob([composed], { type: "image/svg+xml" });
    const link = document.createElement("a");
    link.download = "qrcode.svg";
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const composeWithFrame = (kind: "png" | "svg"): string | null => {
    const hasFrame = Boolean(frameTop || frameBottom);
    const pad = 20;
    const labelH = 40;

    if (kind === "png") {
      const src = canvasRef.current;
      if (!src) return null;
      if (!hasFrame) return src.toDataURL("image/png");
      const w = src.width + pad * 2;
      const topH = frameTop ? labelH : 0;
      const botH = frameBottom ? labelH : 0;
      const h = src.height + pad * 2 + topH + botH;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = frameColor;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(pad, pad + topH, src.width, src.height);
      ctx.drawImage(src, pad, pad + topH);
      ctx.fillStyle = frameTextColor;
      ctx.font = "bold 20px -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (frameTop) ctx.fillText(frameTop, w / 2, topH / 2 + 4);
      if (frameBottom) ctx.fillText(frameBottom, w / 2, h - botH / 2 - 4);
      return c.toDataURL("image/png");
    }

    if (!svgString) return null;
    if (!hasFrame) return svgString;
    const match = svgString.match(/viewBox="([^"]+)"/);
    if (!match) return svgString;
    const [, , vbW, vbH] = match[1].split(" ").map(Number);
    const innerSvg = svgString.replace(/<\?xml[^>]*\?>/, "");
    const fpad = 4;
    const flabel = 8;
    const topH = frameTop ? flabel : 0;
    const botH = frameBottom ? flabel : 0;
    const totalW = vbW + fpad * 2;
    const totalH = vbH + fpad * 2 + topH + botH;
    const fontSize = 5;
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${size}" height="${size * totalH / totalW}">
  <rect width="${totalW}" height="${totalH}" fill="${frameColor}"/>
  <g transform="translate(${fpad}, ${fpad + topH})">
    ${innerSvg.replace(/<svg[^>]*>/, "").replace(/<\/svg>/, "")}
  </g>
  ${frameTop ? `<text x="${totalW / 2}" y="${topH / 2 + fpad / 2}" fill="${frameTextColor}" font-size="${fontSize}" font-family="sans-serif" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${frameTop}</text>` : ""}
  ${frameBottom ? `<text x="${totalW / 2}" y="${totalH - botH / 2 - fpad / 2}" fill="${frameTextColor}" font-size="${fontSize}" font-family="sans-serif" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${frameBottom}</text>` : ""}
</svg>`;
  };

  return (
    <div className="grid">
      <div className="card">
        <div className="tabs">
          {(["url", "text", "wifi", "vcard"] as Mode[]).map((m) => (
            <button key={m} className={`tab ${mode === m ? "active" : ""}`} onClick={() => setMode(m)}>
              {m === "url" ? "URL" : m === "text" ? "Text" : m === "wifi" ? "WiFi" : "vCard"}
            </button>
          ))}
        </div>

        {mode === "url" && (
          <div className="field">
            <label>URL</label>
            <input type="url" value={urlText} onChange={(e) => setUrlText(e.target.value)} placeholder="https://example.com" />
          </div>
        )}

        {mode === "text" && (
          <div className="field">
            <label>Text</label>
            <textarea value={plainText} onChange={(e) => setPlainText(e.target.value)} placeholder="Any text..." />
          </div>
        )}

        {mode === "wifi" && (
          <>
            <div className="field">
              <label>Network name (SSID)</label>
              <input value={wifi.ssid} onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} />
            </div>
            <div className="row cols-2">
              <div className="field">
                <label>Password</label>
                <input value={wifi.password} onChange={(e) => setWifi({ ...wifi, password: e.target.value })} />
              </div>
              <div className="field">
                <label>Encryption</label>
                <select value={wifi.encryption} onChange={(e) => setWifi({ ...wifi, encryption: e.target.value })}>
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">None</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>
                <input type="checkbox" checked={wifi.hidden} onChange={(e) => setWifi({ ...wifi, hidden: e.target.checked })} /> Hidden network
              </label>
            </div>
          </>
        )}

        {mode === "vcard" && (
          <>
            <div className="row cols-2">
              <div className="field"><label>First name</label><input value={vcard.firstName} onChange={(e) => setVcard({ ...vcard, firstName: e.target.value })} /></div>
              <div className="field"><label>Last name</label><input value={vcard.lastName} onChange={(e) => setVcard({ ...vcard, lastName: e.target.value })} /></div>
            </div>
            <div className="row cols-2">
              <div className="field"><label>Organization</label><input value={vcard.org} onChange={(e) => setVcard({ ...vcard, org: e.target.value })} /></div>
              <div className="field"><label>Title</label><input value={vcard.title} onChange={(e) => setVcard({ ...vcard, title: e.target.value })} /></div>
            </div>
            <div className="row cols-2">
              <div className="field"><label>Phone</label><input value={vcard.phone} onChange={(e) => setVcard({ ...vcard, phone: e.target.value })} /></div>
              <div className="field"><label>Email</label><input value={vcard.email} onChange={(e) => setVcard({ ...vcard, email: e.target.value })} /></div>
            </div>
            <div className="field"><label>Website</label><input value={vcard.url} onChange={(e) => setVcard({ ...vcard, url: e.target.value })} /></div>
            <div className="field"><label>Address</label><input value={vcard.address} onChange={(e) => setVcard({ ...vcard, address: e.target.value })} /></div>
          </>
        )}

        <div className="section-title">Colors</div>
        <div className="row cols-2">
          <div className="field">
            <label>Foreground</label>
            <div className="color-row">
              <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} />
              <input type="text" value={fg} onChange={(e) => setFg(e.target.value)} />
            </div>
            <div className="swatches">
              {PRESET_FG.map((c) => (
                <button key={c} className="swatch" style={{ background: c }} onClick={() => setFg(c)} aria-label={c} />
              ))}
            </div>
          </div>
          <div className="field">
            <label>Background</label>
            <div className="color-row">
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
              <input type="text" value={bg} onChange={(e) => setBg(e.target.value)} />
            </div>
            <div className="swatches">
              {PRESET_BG.map((c) => (
                <button key={c} className="swatch" style={{ background: c }} onClick={() => setBg(c)} aria-label={c} />
              ))}
            </div>
          </div>
        </div>

        <div className="section-title">Frame</div>
        <div className="row cols-2">
          <div className="field"><label>Top text</label><input value={frameTop} onChange={(e) => setFrameTop(e.target.value)} placeholder="(optional)" /></div>
          <div className="field"><label>Bottom text</label><input value={frameBottom} onChange={(e) => setFrameBottom(e.target.value)} placeholder="(optional)" /></div>
        </div>
        <div className="row cols-2">
          <div className="field">
            <label>Frame color</label>
            <div className="color-row">
              <input type="color" value={frameColor} onChange={(e) => setFrameColor(e.target.value)} />
              <input type="text" value={frameColor} onChange={(e) => setFrameColor(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Frame text color</label>
            <div className="color-row">
              <input type="color" value={frameTextColor} onChange={(e) => setFrameTextColor(e.target.value)} />
              <input type="text" value={frameTextColor} onChange={(e) => setFrameTextColor(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="section-title">Advanced</div>
        <div className="row cols-3">
          <div className="field">
            <label>Size: {size}px</label>
            <input type="range" min={128} max={640} step={16} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          </div>
          <div className="field">
            <label>Margin: {margin}</label>
            <input type="range" min={0} max={8} value={margin} onChange={(e) => setMargin(Number(e.target.value))} />
          </div>
          <div className="field">
            <label>Error correction</label>
            <select value={ecLevel} onChange={(e) => setEcLevel(e.target.value as "L" | "M" | "Q" | "H")}>
              <option value="L">Low (~7%)</option>
              <option value="M">Medium (~15%)</option>
              <option value="Q">Quartile (~25%)</option>
              <option value="H">High (~30%)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="preview-wrap">
          <div className="qr-frame" style={{ background: frameTop || frameBottom ? frameColor : "#fff" }}>
            {frameTop && <div className="frame-text-top" style={{ background: frameColor, color: frameTextColor }}>{frameTop}</div>}
            <div style={{ background: bg, padding: 8, borderRadius: 4 }}>
              <canvas ref={canvasRef} />
            </div>
            {frameBottom && <div className="frame-text-bottom" style={{ background: frameColor, color: frameTextColor }}>{frameBottom}</div>}
          </div>
          {error && <div className="error">{error}</div>}
          <div className="btn-row">
            <button className="btn btn-png" onClick={downloadPNG}>⬇ Download PNG</button>
            <button className="btn btn-svg" onClick={downloadSVG}>⬇ Download SVG</button>
          </div>
        </div>
      </div>
    </div>
  );
}
