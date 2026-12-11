import { Markdown } from "@/components/common/markdown";
import { formatDate } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { ContentActions } from "./content-actions";

export interface PostCardData {
  id: string;
  title: string;
  body: string;
  author_name: string | null;
  author_verified: boolean;
  publish_date: string;
  inspiration_categories: { code: string; name: string };
}

export function plainText(markdown: string) {
  return markdown.replace(/[#*_>`]/g, "").replace(/\n{2,}/g, "\n").trim();
}

export function PostCard({ post, isFavorite }: { post: PostCardData; isFavorite: boolean }) {
  return (
    <article className="flex flex-col rounded-xl border bg-card p-5">
      <p className="text-[11px] font-medium tracking-[0.14em] text-gold-text uppercase">
        {post.inspiration_categories.name} · <span className="text-muted-foreground normal-case">{formatDate(post.publish_date)}</span>
      </p>
      <h3 className="mt-2 font-semibold">{post.title}</h3>
      <details className="group mt-2 flex-1">
        <summary className="cursor-pointer list-none text-sm leading-relaxed text-muted-foreground [&::-webkit-details-marker]:hidden">
          <span className="line-clamp-3 group-open:hidden">{plainText(post.body)}</span>
          <span className="mt-1 block text-xs text-gold-text group-open:hidden">Lire la suite</span>
        </summary>
        <div className="text-sm leading-relaxed text-muted-foreground">
          <Markdown content={post.body} />
        </div>
      </details>
      {post.author_verified && post.author_name && <p className="mt-2 text-xs text-muted-foreground">— {post.author_name}</p>}
      <ContentActions
        className="mt-4"
        entityType="inspiration_post"
        entityId={post.id}
        text={`${post.title}\n\n${plainText(post.body)}`}
        shareUrl={siteUrl(`/partage/publication/${post.id}`)}
        isFavorite={isFavorite}
      />
    </article>
  );
}
