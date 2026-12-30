export type TextDocument = { id: string; name: string; content: string; trashed: boolean };
export function textFilename(value: string) {
  const cleaned = value.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/^\.+$/, "").slice(0, 120) || "untitled";
  return /\.txt$/i.test(cleaned) ? cleaned : cleaned + ".txt";
}
export function saveTextDocument(documents: TextDocument[], id: string | null, name: string, content: string) {
  const filename = textFilename(name);
  const previous = documents.find(document => document.id === id && !document.trashed) ?? documents.find(document => document.name === filename && !document.trashed);
  let counter = 1;
  while (documents.some(document => document.id === `text-${counter}`)) counter++;
  const document = { id: previous?.id ?? `text-${counter}`, name: filename, content, trashed: false };
  return { document, documents: previous ? documents.map(item => item.id === previous.id ? document : item) : [...documents, document] };
}
export function editorCommand(input: string): { type: "save" | "save-close"; name?: string } | { type: "close" | "help" | "unknown" } {
  const command = input.trim().replace(/^:/, "");
  const match = command.match(/^(wq|w|write)(?:\s+(.+))?$/);
  if (match) return { type: match[1] === "wq" ? "save-close" : "save", name: match[2]?.replace(/^(["'])(.*)\1$/, "$2") };
  if (command === "q" || command === "quit") return { type: "close" };
  return { type: command === "help" ? "help" : "unknown" };
}
