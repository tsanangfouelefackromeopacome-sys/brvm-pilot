import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { robotsFor } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

/** robots.txt : pages publiques ouvertes, espaces membres et administration fermés. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host");
  return robotsFor(host, siteUrl());
}
