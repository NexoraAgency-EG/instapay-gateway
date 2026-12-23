import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import hljs from "highlight.js/lib/common";
import { Marked, type Tokens } from "marked";
import { GITHUB_URL, SiteFooter, SiteHeader } from "@/components/Shell";
import { CopyButton } from "@/components/ui";
import { DOC_GROUPS, readDoc } from "@/lib/docs";
import { getLang } from "@/lib/lang-server";

type Props = { params: Promise<{ slug?: string[] }> };

const LANGUAGES: Record<string, string> = { js: "Node.js", ini: ".env", bash: "Terminal", http: "HTTP", json: "JSON", php: "PHP", python: "Python", html: "HTML" };

const anchor = (text: string) =>
  text.toLowerCase().replace(/<[^>]+>|[`*]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${anchor(text)}">${this.parser.parseInline(tokens)}</h${depth}>`;
    },
    link({ href, tokens }) {
      const target = href.replace(/^([a-z]+)\.md(#.*)?$/, "/docs/$1$2");
      return `<a href="${target}">${this.parser.parseInline(tokens)}</a>`;
    },
  },
});

const load = async ({ params }: Props) => {
  const { slug = ["start"] } = await params;
  const { lang, t } = await getLang();
  const host = (await headers()).get("host") ?? "localhost:3000";
  const gatewayUrl = (process.env.APP_URL || `http://${host}`).replace(/\/+$/, "");
  const text = slug.length === 1 ? await readDoc(slug[0], lang, gatewayUrl) : null;
  return { slug: slug[0], lang, t, text };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { text } = await load(props);
  return { title: text?.match(/^# (.+)$/m)?.[1] };
}

function CodeBlock({ code, language, copy }: { code: string; language?: string; copy: string }) {
  const html = language && hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : null;
  return (
    <figure dir="ltr" className="overflow-hidden rounded-card bg-ink text-[#dbe6f7]">
      <figcaption className="flex items-center justify-between border-b border-white/10 py-1 pe-2 ps-5 font-latin text-xs font-bold text-white/70">
        {(language && LANGUAGES[language]) ?? ""}
        <CopyButton text={code} label={copy} className="text-white/80 hover:bg-white/10" />
      </figcaption>
      <pre className="overflow-x-auto p-5 font-mono text-[0.82rem] leading-7">
        {html ? <code dangerouslySetInnerHTML={{ __html: html }} /> : <code>{code}</code>}
      </pre>
    </figure>
  );
}

export default async function DocsPage(props: Props) {
  const { slug, lang, t, text } = await load(props);
  if (!text) notFound();

  const tokens = marked.lexer(text);
  const title = (tokens.find((token) => token.type === "heading" && token.depth === 1) as Tokens.Heading | undefined)?.text;
  const sections = tokens.filter((token): token is Tokens.Heading => token.type === "heading" && token.depth === 2);
  const pages = DOC_GROUPS.flatMap((group) => group.pages);
  const position = pages.findIndex(([id]) => id === slug);
  const nameOf = (page: (typeof pages)[number]) => t(page[1], page[2]);

  const menu = DOC_GROUPS.map((group) => (
    <div key={group.en}>
      <p className="px-3 text-sm font-extrabold">{t(group.ar, group.en)}</p>
      <ul className="mt-1">
        {group.pages.map((page) => (
          <li key={page[0]}>
            <Link
              href={`/docs/${page[0]}`}
              aria-current={page[0] === slug ? "page" : undefined}
              className={`block rounded-xl px-3 py-1.5 ${
                page[0] === slug ? "bg-brand-tint font-bold text-brand-deep" : "text-muted hover:text-ink"
              }`}
            >
              {nameOf(page)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ));

  return (
    <>
      <SiteHeader />
      <div className="mx-auto mt-8 grid w-[min(75rem,calc(100%-1.5rem))] items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_13rem]">
        <nav aria-label={t("صفحات الشرح", "Documentation pages")} className="sticky top-28 hidden space-y-6 text-[0.95rem] lg:block">
          {menu}
        </nav>
        <details className="rounded-card bg-white p-4 shadow-panel ring-1 ring-ink/5 lg:hidden">
          <summary className="font-bold text-brand">{t("كل صفحات الشرح", "All documentation pages")}</summary>
          <nav aria-label={t("صفحات الشرح", "Documentation pages")} className="mt-4 grid gap-5 sm:grid-cols-3">{menu}</nav>
        </details>

        <main className="min-w-0 rounded-panel bg-white p-5 shadow-panel ring-1 ring-ink/5 sm:p-10 lg:p-12">
          <h1 className="text-4xl">{title}</h1>
          <article className="prose mt-6">
            {tokens.map((token, i) => {
              if (token.type === "space" || (token.type === "heading" && token.depth === 1)) return null;
              if (token.type === "code") {
                return <CodeBlock key={i} code={token.text} language={token.lang} copy={t("نسخ", "Copy")} />;
              }
              const html = marked.parser([token]).replaceAll("<table>", '<div class="table-wrap"><table>').replaceAll("</table>", "</table></div>");
              return <div key={i} dangerouslySetInnerHTML={{ __html: html }} />;
            })}
          </article>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 font-bold">
            {pages[position + 1] ? (
              <Link href={`/docs/${pages[position + 1][0]}`} className="text-brand hover:underline">
                {t("بعد كده: ", "Next: ")}{nameOf(pages[position + 1])}
              </Link>
            ) : <span />}
            <a href={`${GITHUB_URL}/edit/main/docs/${lang}/${slug}.md`} className="text-sm text-subtle hover:text-ink hover:underline">
              {t("عدّل الصفحة دي على GitHub", "Edit this page on GitHub")}
            </a>
          </div>
        </main>

        <nav aria-label={t("في الصفحة دي", "On this page")} className="sticky top-28 hidden max-h-[calc(100dvh-8rem)] overflow-y-auto pb-2 text-sm [scrollbar-width:none] xl:block">
          <p className="font-extrabold">{t("في الصفحة دي", "On this page")}</p>
          <ul className="mt-2 space-y-1.5">
            {sections.map((section) => (
              <li key={section.text}>
                <a href={`#${anchor(section.text)}`} className="text-muted hover:text-brand">{section.text.replace(/[`*]/g, "")}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <SiteFooter />
    </>
  );
}
