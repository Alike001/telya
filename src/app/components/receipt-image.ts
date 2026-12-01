export type ReceiptFacts = {
  readonly amount: string;
  readonly to: string;
  readonly headline: string;
  /** The whole sentence, when it isn't "headline to someone". */
  readonly line?: string;
  readonly when: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
};

/** Draws a clean picture of facts already on screen. It adds none and sends nothing. */
export async function drawReceipt(facts: ReceiptFacts): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const W = 1080;
  const H = 820 + facts.rows.length * 72;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("The receipt picture couldn’t be made.");
  const style = getComputedStyle(document.body);
  const body = style.fontFamily || "sans-serif";
  const display = getComputedStyle(document.documentElement).getPropertyValue("--display").trim() || body;
  const fit = (text: string, width: number) => {
    if (c.measureText(text).width <= width) return text;
    let head = text.length;
    while (head > 4 && c.measureText(`${text.slice(0, head)}…`).width > width) head -= 1;
    return `${text.slice(0, head)}…`;
  };
  c.fillStyle = "#0f3d2e";
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(60, 60, W - 120, H - 190, 56);
  c.fill();
  // The mark, drawn from the same shapes as the logo.
  c.fillStyle = "#13211b";
  c.beginPath();
  c.roundRect(120, 116, 72, 72, 20);
  c.fill();
  c.strokeStyle = "#fff";
  c.lineWidth = 8;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(140, 139); c.lineTo(172, 139); c.moveTo(156, 139); c.lineTo(156, 158); c.quadraticCurveTo(156, 167, 169, 167);
  c.stroke();
  c.fillStyle = "#ff6a45";
  c.beginPath();
  c.arc(140, 167, 6, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#13211b";
  c.textBaseline = "middle";
  c.textAlign = "left";
  c.font = `700 46px ${display}`;
  c.fillText("Telya", 212, 154);
  c.fillStyle = "#10a36f";
  c.beginPath();
  c.arc(W / 2, 300, 62, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#fff";
  c.lineWidth = 12;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(W / 2 - 26, 302); c.lineTo(W / 2 - 6, 322); c.lineTo(W / 2 + 28, 280);
  c.stroke();
  c.textAlign = "center";
  c.fillStyle = "#13211b";
  c.font = `700 108px ${display}`;
  c.fillText(fit(`${facts.amount} USDC`, W - 220), W / 2, 448);
  c.font = `600 46px ${body}`;
  c.fillText(fit(facts.line ?? `${facts.headline} to ${facts.to}`, W - 220), W / 2, 536);
  c.fillStyle = "#5c6a62";
  c.font = `400 36px ${body}`;
  c.fillText(facts.when, W / 2, 596);
  c.strokeStyle = "#d5dcd8";
  c.lineWidth = 3;
  c.setLineDash([14, 12]);
  c.beginPath();
  c.moveTo(120, 650); c.lineTo(W - 120, 650);
  c.stroke();
  facts.rows.forEach(([label, value], index) => {
    const y = 706 + index * 72;
    c.textAlign = "left";
    c.fillStyle = "#5c6a62";
    c.font = `400 36px ${body}`;
    c.fillText(fit(label, 420), 120, y);
    c.textAlign = "right";
    c.fillStyle = "#13211b";
    c.font = `600 36px ${body}`;
    c.fillText(fit(value, 480), W - 120, y);
  });
  c.textAlign = "center";
  c.fillStyle = "#cfe3d7";
  c.font = `500 34px ${body}`;
  c.fillText("telya.vercel.app   Testnet. No real money moved.", W / 2, H - 64);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The receipt picture couldn’t be made.")), "image/png"));
}

/** Words for chat apps: short lines, then one link on its own line. */
export function receiptText(facts: Pick<ReceiptFacts, "amount" | "to" | "headline" | "when" | "line">, proofUrl: string | null): string {
  return [`Telya receipt`, ...(facts.line ? [`${facts.amount} USDC`, `${facts.line}, ${facts.when}`] : [`${facts.amount} USDC to ${facts.to}`, `${facts.headline}, ${facts.when}`]), ...(proofUrl ? ["", "Public proof:", proofUrl] : [])].join("\n");
}
