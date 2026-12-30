"use server";

import { requireOwner } from "@/lib/auth";
import { findPlace } from "@/lib/find-place";
import type { Place } from "@/lib/place";

export async function lookupPlace(text: string): Promise<Place | null> {
  await requireOwner();
  return findPlace(String(text).slice(0, 2000));
}
