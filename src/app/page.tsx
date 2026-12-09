import { publicContent } from '@/lib/content';
import { Website } from '@/components/website';
import { HomeEntrance } from '@/components/home-entrance';
import {
  businessStructuredData,
  homePageSeo,
  homePageSocialDescription,
  publicPageMetadata,
  serializeJsonLd,
} from '@/lib/seo';
export const revalidate = 60;
export const metadata = publicPageMetadata(
  homePageSeo.title,
  homePageSeo.description,
  '/',
  homePageSocialDescription,
);
export default async function Page() {
  const content = await publicContent();
  const structuredData = businessStructuredData(content.settings);
  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
        />
      )}
      <HomeEntrance>
        <Website content={content} />
      </HomeEntrance>
    </>
  );
}
