/** .txt / .md / .docx file se sada text nikalta hai. Sab kuch browser me hi hota hai. */
export async function readFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > 15 * 1024 * 1024) throw new Error("The file is larger than 15 MB.");
  const buffer = await file.arrayBuffer();
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ arrayBuffer: buffer })).value;
  }
  if (name.endsWith(".doc")) throw new Error("Old .doc files are not supported. Open it in Word and save it as .docx.");
  if (!/\.(txt|md|text)$/.test(name)) throw new Error("Only .txt, .md and .docx files are supported.");

  const head = new Uint8Array(buffer.slice(0, 2));
  const encoding = head[0] === 0xff && head[1] === 0xfe ? "utf-16le" : head[0] === 0xfe && head[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(buffer);
  } catch {
    throw new Error("This file could not be read. Open it in Notepad and save it as UTF-8.");
  }
}
