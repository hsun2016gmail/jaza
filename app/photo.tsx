/** صورة منتج أو صنف. الاسم مكتوب جنبها دائماً، فما تحتاج وصفاً. */
export function Photo({ id, className }: { id: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/photo/${id}`} alt="" loading="lazy" className={`object-cover ${className}`} />;
}
