import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-xl font-bold">الصفحة غير موجودة</h1>
      <Link href="/home" className="mt-4 inline-grid min-h-11 place-items-center font-medium text-action underline">
        ارجع للرئيسية
      </Link>
    </>
  );
}
