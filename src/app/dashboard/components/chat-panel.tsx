"use client";

import { useState, useEffect, useRef } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";

const STORAGE_KEY = "supplychain_chat_messages";

function loadPersistedMessages(): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as UIMessage[];
  } catch {
    return [];
  }
}

function persistMessages(messages: UIMessage[]) {
  try {
    // Keep last 100 messages to avoid bloating localStorage
    const toSave = messages.slice(-100);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // storage full or unavailable
  }
}

function getTextFromParts(parts: Array<{ type: string; text?: string }>): string {
  return parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text)
    .join("");
}

export function ChatPanel() {
  const [input, setInput] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { messages, setMessages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      headers: {
        "x-user-id": "dashboard-user",
      },
    }),
  });

  // Load persisted messages after hydration to avoid mismatch
  useEffect(() => {
    const saved = loadPersistedMessages();
    if (saved.length > 0) {
      setMessages(saved);
    }
    setHydrated(true);
  }, [setMessages]);

  // Persist messages whenever they change (only after hydration)
  useEffect(() => {
    if (hydrated && messages.length > 0) {
      persistMessages(messages);
    }
  }, [messages, hydrated]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const isLoading = status === "submitted" || status === "streaming";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const text = input;
    setInput("");
    await sendMessage({ text });
  }

  function handleClear() {
    localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  }

  return (
    <div className="h-full border border-gray-800 rounded-lg flex flex-col">
      <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
        <span className="text-xs font-medium text-gray-400">AI Assistant</span>
        {messages.length > 0 && (
          <button
            onClick={handleClear}
            className="text-[10px] text-gray-600 hover:text-gray-400 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {messages.length === 0 && (
          <div className="text-gray-600 text-center mt-8">
            Ask about routes, disruptions, or facility status
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`${
              m.role === "user" ? "text-blue-300" : "text-gray-300"
            }`}
          >
            <span className="text-[10px] text-gray-600 uppercase">
              {m.role === "user" ? "You" : "AI"}
            </span>
            <p className="mt-0.5 whitespace-pre-wrap">
              {getTextFromParts(m.parts as Array<{ type: string; text?: string }>)}
            </p>
          </div>
        ))}
        {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
          <div className="text-gray-500 animate-pulse">Thinking...</div>
        )}
        {error && (
          <div className="text-red-400 text-[10px]">Error: {error.message}</div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-2 border-t border-gray-800 flex-shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about supply chain..."
            className="flex-1 bg-gray-900 border border-gray-800 rounded px-2 py-1.5 text-xs text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-gray-600"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-medium disabled:opacity-50 hover:bg-blue-500 transition-colors"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
