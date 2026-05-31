import QRGenerator from "./QRGenerator";

export default function Home() {
  return (
    <main className="app">
      <div className="title">
        <h1>Colorful QR Code Generator</h1>
        <p>URL · Text · WiFi · vCard — export PNG / SVG</p>
      </div>
      <QRGenerator />
    </main>
  );
}
