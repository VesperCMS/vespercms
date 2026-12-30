import bindingService from '@astrojs/cloudflare/image-service-binding';
import { withCrops } from './crop-service.ts';

/**
 * `vespercms/image-service-cloudflare`: the crop step around the service
 * Cloudflare's adapter makes a build's images with. Loaded only where the
 * adapter set that service, so the site has the package.
 */
export default withCrops(bindingService);
