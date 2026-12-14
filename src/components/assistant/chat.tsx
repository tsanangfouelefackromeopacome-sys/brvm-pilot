"use client";

import { ArrowUp, Bot, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/common/markdown";
import { Button } from "@/components/ui/button";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "Explique-moi simplement ce qu'est la BRVM.",
  "Comment lire le rendement d'un dividende ?",
  "Quelles questions poser avant d'acheter une action ?",
  "Comment diversifier un petit portefeuille ?",
];

type StreamEvent =
  | { type: "meta"; conversationId: string; remaining: number; limit: number }
  | { type: "delta"; text: string }
  | { type: "replace"; text: string }
  | { type: "done" }
  | { type: "error"; message: string; conversationRemoved?: boolean };

class StreamError extends Error {
  constructor(
    message: string,
    readonly conversationRemoved = false,
  ) {
    super(message);
  }
}

export function AssistantChat({
  conversationId: initialConversationId,
  initialMessages,
  remaining: initialRemaining,
  limit,
  initialInput = "",
}: {
  conversationId: string | null;
  initialMessages: ChatMessage[];
  remaining: number;
  limit: number;
  /** Question proposée (ex. depuis « Ma sélection ») : pré-remplie, jamais envoyée sans action du membre */
  initialInput?: string;
}) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState(initialInput);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(initialRemaining);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || streaming) return;
    setError(null);
    setInput("");
    const assistantId = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content }, { id: assistantId, role: "assistant", content: "" }]);
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const patch = (fn: (prev: string) => string) =>
      setMessages((m) => m.map((msg) => (msg.id === assistantId ? { ...msg, content: fn(msg.content) } : msg)));

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message: content }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Une erreur est survenue.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let newConversation: string | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "meta") {
            setRemaining(event.remaining);
            if (!conversationId) {
              newConversation = event.conversationId;
              setConversationId(event.conversationId);
              window.history.replaceState(null, "", `/assistant?c=${event.conversationId}`);
            }
          } else if (event.type === "delta") patch((p) => p + event.text);
          else if (event.type === "replace") patch(() => event.text);
          else if (event.type === "error") throw new StreamError(event.message, event.conversationRemoved);
        }
      }
      if (newConversation) router.refresh();
    } catch (e) {
      if (controller.signal.aborted) {
        patch((p) => (p ? `${p}\n\n(Réponse interrompue.)` : "(Réponse interrompue.)"));
      } else {
        setError(e instanceof Error ? e.message : "Une erreur est survenue.");
        // La question n'a pas été traitée : on la retire et on la remet dans le champ pour réessayer
        setMessages((m) => m.slice(0, -2));
        setInput(content);
        if (e instanceof StreamError) setRemaining((r) => r + 1);
        if (e instanceof StreamError && e.conversationRemoved) {
          setConversationId(null);
          window.history.replaceState(null, "", "/assistant");
        }
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <div className="flex-1 space-y-5 pb-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center px-2 pt-6 text-center sm:pt-10">
            <span className="flex size-12 items-center justify-center rounded-full bg-gold-soft">
              <Bot className="size-6 text-gold-text" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-semibold">Bonjour, je suis PILOT.</h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Posez-moi vos questions sur la BRVM, les actions, les dividendes ou la construction d'un patrimoine. J'explique, je ne donne pas de conseil personnalisé.
            </p>
            <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  disabled={remaining <= 0}
                  className="rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors outline-none hover:border-gold/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-gold-soft px-4 py-2.5 text-sm whitespace-pre-wrap">{m.content}</p>
              </div>
            ) : (
              <div key={m.id} className="flex gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border bg-card">
                  <Bot className="size-3.5 text-gold-text" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  {m.content ? (
                    <Markdown content={m.content} className="text-sm leading-6" />
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="size-1.5 animate-pulse rounded-full bg-gold" aria-hidden /> PILOT réfléchit…
                    </p>
                  )}
                </div>
              </div>
            ),
          )
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-sm text-negative">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="sticky bottom-20 rounded-2xl border bg-card/95 p-2 shadow-lg backdrop-blur lg:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="assistant-input" className="sr-only">
          Votre question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="assistant-input"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            maxLength={4000}
            disabled={remaining <= 0}
            placeholder={remaining <= 0 ? "Limite quotidienne atteinte" : "Posez votre question…"}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none field-sizing-content placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
          {streaming ? (
            <Button type="button" size="icon" variant="outline" onClick={() => abortRef.current?.abort()} aria-label="Arrêter la réponse">
              <Square className="size-3.5" aria-hidden />
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={!input.trim() || remaining <= 0} aria-label="Envoyer">
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
        <p className="px-2 pt-1 text-[11px] text-muted-foreground">
          {remaining} question{remaining > 1 ? "s" : ""} restante{remaining > 1 ? "s" : ""} aujourd'hui sur {limit} · Informations éducatives, pas un conseil financier.
        </p>
      </form>
    </div>
  );
}
