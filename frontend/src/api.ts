import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface Message {
  id?: string;
  _id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  createdAt?: string;
}

export interface ChatSession {
  id?: string;
  _id?: string;
  title: string;
  messages: Message[];
  createdAt?: string;
  updatedAt?: string;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("yojana_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function loginUser(
  email: string,
  password: string
): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>("/auth/login", { email, password });
  return res.data;
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>("/auth/register", {
    name,
    email,
    password,
  });
  return res.data;
}

export async function fetchChats(): Promise<ChatSession[]> {
  const res = await api.get<ChatSession[]>("/chats");
  return res.data;
}

export async function fetchChatById(chatId: string): Promise<ChatSession> {
  const res = await api.get<ChatSession>(`/chats/${chatId}`);
  return res.data;
}

export async function sendChatMessage(
  question: string,
  chatId?: string
): Promise<{
  reply: string;
  sources?: string[];
  chatId?: string;
  conversation?: ChatSession;
}> {
  const res = await api.post("/chat", { question, chatId });
  return res.data;
}

export default api;
