import { NexoraLogo } from "@/components/BrandLogos";
import { CenteredPage } from "@/components/Shell";
import { ButtonLink } from "@/components/ui";
import { getLang } from "@/lib/lang-server";

export default async function NotFound() {
  const { t } = await getLang();
  return (
    <CenteredPage>
      <NexoraLogo />
      <h1 className="mt-8 text-2xl">{t("الصفحة دي مش موجودة", "This page does not exist")}</h1>
      <p className="mt-3 text-muted">
        {t(
          "راجع الرابط. لو كان رابط دفع، اطلب رابط جديد من التاجر.",
          "Check the address. If it was a payment link, ask the seller for a new one."
        )}
      </p>
      <ButtonLink href="/" className="mt-7 w-full">{t("الصفحة الرئيسية", "Go to the home page")}</ButtonLink>
    </CenteredPage>
  );
}
