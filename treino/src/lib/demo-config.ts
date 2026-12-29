/** An explicitly enabled local preview; normal and production builds stay on the API.
 * This flag is never enabled by committed configuration. */
export const DEMO_WORLD = process.env.EXPO_PUBLIC_MUNTU_DEMO_WORLD==='1' && (__DEV__ || process.env.EXPO_PUBLIC_MUNTU_DESIGN_PREVIEW==='1');
export const DEMO_CENTER={latitude:-8.9118,longitude:13.2017};
export const DEMO_ID='019a0000-0000-7000-8000-000000000001';
export const DEMO_SESSION={accessToken:'muntu-local-demo',refreshToken:'muntu-local-demo-refresh',userId:DEMO_ID,telefone:'923100001'};
