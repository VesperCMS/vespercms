/*
 * `vespercms/components`: `<Img>`, and `getImg()` for the places an
 * `<img>` can't go, such as `og:image` (spec §6.6.5); `<Search>` and
 * `<SearchHead>` (spec §6.19); `<Form>` (spec §6.13); `<Seo>`. Shipped as source, like the `/admin` page,
 * for the site's own Astro to compile.
 */
import type { GetImageResult } from 'astro';
import { getImage, imageConfig } from 'astro:assets';
import { imageContext, planImg, type CroppedImageProps } from 'vespercms/images';
import { csp, ratios } from 'virtual:vesper/images';
import { resolveRootImage } from './root-images.ts';

export { default as Img } from './Img.astro';
export { default as Search } from './Search.astro';
export { default as SearchHead } from './SearchHead.astro';
export { default as Form } from './Form.astro';
export { default as Seo } from './Seo.astro';
export type { SeoFieldValue, SeoProps } from './seo.ts';
export type { CroppedImageProps, ImageFieldValue, ImgProps, RatioInput } from 'vespercms/images';

/**
 * One image field's image, cropped like `<Img>` would crop it, as Astro's
 * `getImage()` result:
 *
 * ```astro
 * const og = await getImg({ image: post.data.hero, ratio: 'og', width: 1200 });
 * <meta property="og:image" content={new URL(og.src, Astro.site)} />
 * ```
 */
export async function getImg(props: CroppedImageProps): Promise<GetImageResult> {
  const image = await resolveRootImage(props.image);
  const context = imageContext(imageConfig, ratios, csp);
  const options = planImg({ ...props, image }, context, 'getImg()');
  return getImage(options as Parameters<typeof getImage>[0]);
}
