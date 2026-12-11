import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Conversations de l'utilisateur courant (RLS : uniquement les siennes). */
export const getConversations = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("ai_conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(50);
  return data ?? [];
});

export const getConversationMessages = cache(async (conversationId: string) => {
  const supabase = await createClient();
  const { data: conv } = await supabase.from("ai_conversations").select("id, title").eq("id", conversationId).maybeSingle();
  if (!conv) return null;
  const { data } = await supabase
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at")
    .limit(200);
  return { conversation: conv, messages: (data ?? []).map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content })) };
});
