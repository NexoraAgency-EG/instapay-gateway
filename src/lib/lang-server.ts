import { cookies } from "next/headers";
import { LANG_COOKIE, toLang, translator } from "./lang";

export async function getLang() {
  const lang = toLang((await cookies()).get(LANG_COOKIE)?.value);
  return { lang, t: translator(lang) };
}
