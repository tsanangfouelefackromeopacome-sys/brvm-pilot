import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Markdown } from "@/components/common/markdown";
import { SharePage } from "@/components/inspiration/share-page";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";

type Params = Promise<{ id: string }>;

const getPost = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("inspiration_posts")
    .select("id, title, body, author_name, author_verified, source_label, source_url, publish_date, status, inspiration_categories(name)")
    .eq("id", id)
    .in("status", ["publie", "programme"])
    .lte("publish_date", todayISO())
    .maybeSingle();
  return data;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const post = await getPost((await params).id);
  if (!post) return { title: "Publication introuvable" };
  const description = post.body.replace(/[#*_>`]/g, "").slice(0, 160);
  return { title: post.title, description, openGraph: { title: `${post.title} · BRVM PILOT`, description, type: "article" } };
}

export default async function SharedPostPage({ params }: { params: Params }) {
  const post = await getPost((await params).id);
  if (!post) notFound();
  return (
    <SharePage eyebrow={post.inspiration_categories?.name ?? "BRVM Inspiration"}>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{post.title}</h1>
      <div className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
        <Markdown content={post.body} />
      </div>
      {post.author_verified && post.author_name && <p className="mt-4 text-sm text-muted-foreground">— {post.author_name}</p>}
    </SharePage>
  );
}
