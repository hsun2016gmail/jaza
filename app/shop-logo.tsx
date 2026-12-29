/** شعار المحل. الصورة صغيرة ومجهزة وقت الرفع، فما تحتاج معالجة. */
export function ShopLogo({ id, className }: { id: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/logo/${id}`} alt="" className={`object-contain ${className}`} />;
}
