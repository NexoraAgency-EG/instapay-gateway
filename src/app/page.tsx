import { ArrowRight, Check } from "lucide-react";
import { InstaPayLogo } from "@/components/BrandLogos";
import { GITHUB_URL, NEXORA_URL, SiteFooter, SiteHeader } from "@/components/Shell";
import { ButtonLink } from "@/components/ui";
import type { Translate } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { isHosted } from "@/lib/mode";

const panel = "rounded-panel bg-white p-6 shadow-panel ring-1 ring-ink/5 sm:p-10 lg:p-14";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 flex items-center gap-3 text-sm font-extrabold text-brand">
      <span aria-hidden className="h-0.5 w-7 rounded bg-brand" />
      {children}
    </p>
  );
}

function PaymentStory({ t }: { t: Translate }) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="rounded-panel bg-white p-6 shadow-[0_30px_70px_-30px_#0f3e9e66] ring-1 ring-ink/5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-muted">{t("أوردر 1050", "Order 1050")}</p>
          <InstaPayLogo />
        </div>
        <p className="mt-4 text-sm font-bold text-muted">{t("حوّل المبلغ ده بالظبط", "Transfer exactly")}</p>
        <p className="font-latin text-5xl font-extrabold tracking-tight rtl:text-right" dir="ltr">
          450<span className="text-brand">.17</span>
          <span className="ms-2 text-lg text-subtle">EGP</span>
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          {t(
            "الـ17 قرش دول بتوع الأوردر ده لوحده.",
            "Those 17 piasters belong to this order only."
          )}
        </p>
      </div>
      <div className="relative -mt-3 ms-6 rounded-card bg-ink p-5 text-white shadow-2xl">
        <p className="text-xs font-bold text-white/70">{t("رسالة البنك على موبايلك", "Bank message on your phone")}</p>
        <p className="mt-1.5 text-sm leading-relaxed">
          {t("تم إضافة مبلغ ", "Your account was credited with ")}
          <strong className="font-latin text-[#a9ccff]" dir="ltr">450.17</strong>
          {t(" جم إلى حسابك عبر InstaPay", " EGP via InstaPay")}
        </p>
      </div>
      <p className="relative -mt-2 me-10 ms-auto flex w-fit items-center gap-2 rounded-full bg-good px-5 py-2.5 text-sm font-extrabold text-white shadow-lg">
        <Check aria-hidden className="h-4 w-4" />
        {t("أوردر 1050 اتدفع", "Order 1050 is paid")}
      </p>
    </div>
  );
}

export default async function HomePage() {
  const { t } = await getLang();
  const hosted = isHosted();

  const steps = [
    [
      t("العميل يفتح صفحة الدفع", "The customer opens the payment page"),
      t(
        "بيلاقي المبلغ بالقروش وعنوانك ورمز QR، ويحوّل من تطبيق InstaPay بتاعه.",
        "It shows the amount to the piaster, your address and a QR code. They transfer from their own InstaPay app."
      ),
    ],
    [
      t("البنك يبعتلك رسالة", "Your bank sends you a message"),
      t(
        "تطبيق أندرويد على موبايلك بيقرا رسائل البنك اللي اخترته بس، ويبعتها للبوابة.",
        "An Android app on your phone reads messages from the bank you chose, and nothing else, and passes them on."
      ),
    ],
    [
      t("البوابة تعرف الأوردر من القروش", "The piasters identify the order"),
      t(
        "الأوردر يتأكد وموقعك يوصله إشعار. أي رسالة مش واضحة بتستنى موافقتك.",
        "The order is confirmed and your site is notified. Anything unclear waits for your approval."
      ),
    ],
  ];

  const connections = [
    [t("رابط دفع", "Payment link"), t("تعمله من لوحة التحكم وتبعته على واتساب.", "Make one in the dashboard and send it on WhatsApp.")],
    [t("زرار في أي موقع", "A button on any site"), t("سطر واحد تلزقه في الصفحة، والسعر محفوظ عندك.", "Paste one line into the page. The price stays on the server.")],
    [t("ووكومرس", "WooCommerce"), t("إضافة جاهزة بتغيّر حالة الأوردر لوحدها.", "A plugin that updates the order status for you.")],
    [t("API", "API"), t("لأي نظام تاني، ومعاه إشعارات موقّعة.", "For any other system, with signed webhooks.")],
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-[min(75rem,calc(100%-1.5rem))] space-y-4">
        <section className="relative -mt-20 pb-16 pt-32 sm:pb-24 sm:pt-40">
          <div
            aria-hidden
            className="absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 bg-[radial-gradient(50%_60%_at_85%_20%,#1f6fff22,transparent),radial-gradient(45%_45%_at_12%_60%,#3dd6f522,transparent)]"
          />
          <div className="grid items-center gap-14 px-2 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
            <div>
              <h1 className="text-[2.35rem] font-black sm:text-5xl lg:text-[3.6rem]">
                {t("تحويل InstaPay يوصل حسابك، والأوردر يتأكد لوحده", "InstaPay money lands in your account and the order confirms itself")}
              </h1>
              <p className="mt-6 max-w-xl text-lg text-muted">
                {t(
                  "البوابة بتربط كل تحويل بالأوردر بتاعه من رسالة البنك. الفلوس بتروح من العميل لحسابك على طول، ومش بتعدي علينا.",
                  "The gateway matches each transfer to its order using your bank’s message. Money goes from the customer to your account and never passes through us."
                )}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href={hosted ? "/signup" : "/dashboard"} size="lg">
                  {hosted ? t("اطلب حساب", "Request access") : t("افتح لوحة التحكم", "Open the dashboard")}
                  <ArrowRight aria-hidden className="flip-rtl h-5 w-5" />
                </ButtonLink>
                <ButtonLink href="/docs" size="lg" variant="secondary">
                  {t("اقرا الشرح", "Read the docs")}
                </ButtonLink>
              </div>
            </div>
            <PaymentStory t={t} />
          </div>
        </section>

        <section className={panel}>
          <Eyebrow>{t("إزاي بتشتغل", "How it works")}</Eyebrow>
          <h2 className="max-w-2xl text-3xl sm:text-4xl">
            {t("من التحويل للتأكيد من غير ما تراجع كشف الحساب", "From transfer to confirmation without checking your statement")}
          </h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title}>
                <span
                  aria-hidden
                  className="font-latin text-6xl font-black leading-none text-transparent [-webkit-text-stroke:1.5px_#7db4ff]"
                >
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-extrabold">{title}</h3>
                <p className="mt-2 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col rounded-panel bg-cta p-6 text-white shadow-panel sm:p-10 lg:p-12">
            <h2 className="text-3xl">{t("استخدمها من خلال نكسورا", "Use it through Nexora")}</h2>
            <p className="mt-4 text-white/90">
              {t(
                "حساب جاهز على سيرفرنا. تكتب عنوان InstaPay بتاعك وتربط موبايلك، والتحديثات والنسخ الاحتياطي علينا. الحساب بيشتغل بعد موافقة نكسورا.",
                "A ready account on our server. Add your InstaPay address and connect your phone; we take care of updates and backups. Accounts start after Nexora approves them."
              )}
            </p>
            <ButtonLink href={hosted ? "/signup" : NEXORA_URL} variant="secondary" className="mt-8 self-start">
              {hosted ? t("اطلب حساب", "Request access") : t("كلّم نكسورا", "Contact Nexora")}
            </ButtonLink>
          </div>
          <div className={`flex flex-col ${panel}`}>
            <h2 className="text-3xl">{t("أو ثبّتها عندك", "Or install it yourself")}</h2>
            <p className="mt-4 text-muted">
              {t(
                "الكود منشور على GitHub. شغّله على سيرفرك أو جهازك بـDocker أو Node.js، وبياناتك تفضل عندك. مجاني للاستخدام الشخصي وغير التجاري، والاستخدام التجاري بترخيص من نكسورا.",
                "The source is on GitHub. Run it on your server or computer with Docker or Node.js and keep your own data. Free for personal and non-commercial use; commercial use needs a licence from Nexora."
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/docs/install" variant="secondary">{t("خطوات التثبيت", "Installation steps")}</ButtonLink>
              <ButtonLink href={GITHUB_URL} variant="quiet">GitHub</ButtonLink>
            </div>
          </div>
        </section>

        <section className={`grid gap-12 lg:grid-cols-[1fr_1.1fr] ${panel}`}>
          <div>
            <Eyebrow>{t("الربط", "Connect")}</Eyebrow>
            <h2 className="text-3xl sm:text-4xl">{t("اربطها بالطريقة اللي تناسبك", "Connect it the way you work")}</h2>
            <dl className="mt-8 divide-y divide-line">
              {connections.map(([title, text]) => (
                <div key={title} className="py-4 sm:grid sm:grid-cols-[9rem_1fr] sm:gap-4">
                  <dt className="font-extrabold">{title}</dt>
                  <dd className="text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="min-w-0 self-center">
            <pre dir="ltr" className="overflow-x-auto rounded-card bg-ink p-6 font-mono text-[0.82rem] leading-7 text-[#dbe6f7]">
{`POST /api/v1/sessions
Authorization: Bearer ipg_live_...
Idempotency-Key: order-1050

{
  "amount": 450,
  "title": "Order 1050",
  "successUrl": "https://shop.example/thanks"
}`}
            </pre>
            <ButtonLink href="/docs/api" variant="quiet" className="mt-4">
              {t("مرجع الـAPI بالكامل", "Full API reference")}
              <ArrowRight aria-hidden className="flip-rtl h-4 w-4" />
            </ButtonLink>
          </div>
        </section>

        <section className={panel}>
          <h2 className="text-3xl">{t("قبل ما تبدأ", "Before you start")}</h2>
          <ul className="mt-6 grid gap-x-12 gap-y-5 text-muted md:grid-cols-2">
            {[
              t("التأكيد التلقائي محتاج موبايل أندرويد شغال ومتصل بالإنترنت وبيوصله رسائل البنك.", "Automatic confirmation needs an Android phone that is on, online and receives your bank’s messages."),
              t("من غير الموبايل، العميل يرفع الإيصال وأنت توافق من لوحة التحكم أو Telegram.", "Without the phone, customers upload a receipt and you approve it in the dashboard or on Telegram."),
              t("InstaPay مفيهوش API رسمي للتجار، والمشروع ده مستقل ومش تابع لـInstaPay.", "InstaPay has no official merchant API. This project is independent and not affiliated with InstaPay."),
              t("حدود التحويل والرسوم بتاعة InstaPay والبنك بتاعك زي ما هي.", "InstaPay’s and your bank’s own transfer limits and fees still apply."),
            ].map((text) => (
              <li key={text} className="border-s-2 border-line ps-4">{text}</li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
