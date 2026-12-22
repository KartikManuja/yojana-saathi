import { useState, useRef, useEffect, type FormEvent } from "react";
import {
  type ChatSession,
  type Message,
  type User,
  fetchChats,
  fetchChatById,
  sendChatMessage,
} from "../api";

interface ChatInterfaceProps {
  user: User;
  onLogout: () => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  const apiErr = err as {
    response?: { data?: { message?: string; error?: string } };
  };
  return (
    apiErr.response?.data?.message ||
    apiErr.response?.data?.error ||
    fallback
  );
}

export default function ChatInterface({ user, onLogout }: ChatInterfaceProps) {
  const welcomeMessage: Message = {
    id: "welcome",
    role: "assistant",
    content: `Hi ${user.name}! Ask me anything about Indian government schemes, eligibility, benefits, or how to apply.`,
  };

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | undefined>(
    undefined
  );
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadChats = async () => {
    try {
      const list = await fetchChats();
      setChats(list);
    } catch {
      // Backend chat history route may not be up yet
    } finally {
      setLoadingChats(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchChats()
      .then((list) => {
        if (active) setChats(list);
      })
      .catch(() => {
        // Backend chat history route may not be up yet
      })
      .finally(() => {
        if (active) setLoadingChats(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleNewChat = () => {
    setActiveChatId(undefined);
    setMessages([welcomeMessage]);
  };

  const handleSelectChat = async (chatId: string) => {
    if (chatId === activeChatId) return;
    setLoading(true);
    try {
      const chat = await fetchChatById(chatId);
      setActiveChatId(chat._id || chat.id || chatId);
      setMessages(chat.messages.length > 0 ? chat.messages : [welcomeMessage]);
    } catch (err: unknown) {
      setMessages([
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Could not load chat: ${getErrorMessage(err, "Please try again.")}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const data = await sendChatMessage(trimmed, activeChatId);
      const returnedChatId =
        data.chatId || data.conversation?._id || data.conversation?.id;

      if (returnedChatId && returnedChatId !== activeChatId) {
        setActiveChatId(returnedChatId);
        void loadChats();
      }

      const botMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.reply,
        sources: data.sources,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: unknown) {
      const errorText = getErrorMessage(
        err,
        "Failed to get a response. Make sure the backend and AI engine are running."
      );
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Error: ${errorText}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen bg-slate-900 text-white flex overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-950 border-r border-slate-800 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-800">
          <h1 className="text-lg font-bold text-emerald-400">Yojana Saathi</h1>
          <button
            onClick={handleNewChat}
            className="mt-3 w-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-sm rounded-lg py-2 transition-colors"
          >
            + New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {loadingChats ? (
            <p className="text-xs text-slate-500 px-2 py-2">Loading chats...</p>
          ) : chats.length === 0 ? (
            <p className="text-xs text-slate-500 px-2 py-2">
              No saved chats yet.
            </p>
          ) : (
            chats.map((chat) => {
              const id = chat._id || chat.id || "";
              const isActive = id === activeChatId;
              return (
                <button
                  key={id}
                  onClick={() => handleSelectChat(id)}
                  className={`w-full text-left text-sm px-3 py-2 rounded-lg truncate transition-colors ${
                    isActive
                      ? "bg-slate-800 text-emerald-400 font-medium"
                      : "text-slate-300 hover:bg-slate-800/60"
                  }`}
                >
                  {chat.title || "Untitled Chat"}
                </button>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{user.name}</p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            onClick={onLogout}
            className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg shrink-0 transition-colors"
          >
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={msg._id || msg.id || idx}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-emerald-500 text-slate-950 font-medium"
                      : "bg-slate-800 border border-slate-700 text-slate-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-700 text-xs text-slate-400">
                      <span className="font-semibold text-emerald-400">
                        Sources:{" "}
                      </span>
                      {msg.sources.join(", ")}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-800 border border-slate-700 text-slate-400 text-sm rounded-2xl px-4 py-3">
                  Searching schemes...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </main>

        <form
          onSubmit={handleSend}
          className="bg-slate-800/80 border-t border-slate-800 p-4"
        >
          <div className="max-w-3xl mx-auto flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about PM-KISAN, scholarships, housing schemes..."
              className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-800 text-slate-950 font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors"
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
