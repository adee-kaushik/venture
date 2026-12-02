// Configuration readiness only: delivery still needs a live Meta round-trip test.
// Never return credentials or another business's phone-number mapping to a client.
export function whatsappReadiness(businessSlug: string, env = process.env) {
  const missing: string[] = [];
  for (const key of ['WHATSAPP_TOKEN', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN']) {
    if (!env[key]?.trim()) missing.push(key);
  }
  let mapped = false;
  try {
    const mapping: unknown = JSON.parse(env.WHATSAPP_BUSINESS_MAPPING || '{}');
    if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
      mapped = Object.entries(mapping).some(([phoneId, slug]) =>
        /^\d+$/.test(phoneId) && slug === businessSlug);
    }
  } catch { /* Invalid configuration is reported as incomplete, never as connected. */ }
  if (!mapped) missing.push('WHATSAPP_BUSINESS_MAPPING');
  return { configured: missing.length === 0, missing };
}
