/** خدمات الإشعارات المعروفة فقط: Apple وGoogle وMozilla وMicrosoft. عشان الخادم ما يراسل عنواناً يختاره أحد. */
export function isPushEndpoint(value: string) {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port, username } = new URL(value);
  return protocol === "https:" && !port && !username && /^(fcm\.googleapis\.com|[a-z0-9.-]+\.(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))$/.test(hostname);
}
