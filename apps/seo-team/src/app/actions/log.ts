"use server";
import { rawOf } from "@/lib/log-data";

/** "Copy raw data" on the Log tab: the JSON goes to the clipboard, never onto the page. */
export async function rawData(id: number, clientId: string) {
  return rawOf(id, clientId);
}
