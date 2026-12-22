import { handle, ok } from "@/lib/api";
import { claimUpload } from "@/lib/hosted-limits";
import { ABOUT_LIMITS, saveAbout } from "@/lib/profile/about";
import { readFileText } from "@/lib/profile/upload";

/** POST multipart { file }: saves the text of your general cover letter. The file itself isn't kept. */
export const POST = handle(async (req: Request) => {
  claimUpload();
  const file = (await req.formData()).get("file");
  const { text } = await readFileText(file, "cover letter");
  // PDFs lose the blank lines between paragraphs, so put one after the greeting and after each finished paragraph.
  const letter = text.replace(/[ \t]+\n/g, "\n").replace(/^(dear\b.*)\n(?!\n)/im, "$1\n\n").replace(/([.!?])\n(?!\n)/g, "$1\n\n").replace(/\n{3,}/g, "\n\n").trim();
  if (letter.length > ABOUT_LIMITS.letter) throw new Error("That file is too long for a cover letter. Check that it's the right one.");
  await saveAbout({ letter, letterFile: (file as File).name });
  return ok({ letter });
});
