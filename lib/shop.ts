/** بيانات المحل على الإيصال. كلها ناقصة لين يتشغّل ملف بيانات المحل. */
export type Shop = {
  cr_number?: string;
  contact_phone?: string;
  contact_phone2?: string;
  address?: string;
  receipt_note?: string;
  logo_id?: string | null;
};

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
