import sharpService from 'astro/assets/services/sharp';
import { withCrops } from './crop-service.ts';

/** `vespercms/image-service`: the crop step around Astro's own Sharp service (crop-service.ts). */
export default withCrops(sharpService);
