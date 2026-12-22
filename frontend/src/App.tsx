import { useState } from "react";
import { type User } from "./api";
import AuthForm from "./components/AuthForm";
import ChatInterface from "./components/ChatInterface";

function loadSavedAuth(): { user: User | null; token: string | null } {
  const savedToken = localStorage.getItem("yojana_token");
  const savedUser = localStorage.getItem("yojana_user");

  if (savedToken && savedUser) {
    try {
      return { user: JSON.parse(savedUser) as User, token: savedToken };
    } catch {
      localStorage.removeItem("yojana_token");
      localStorage.removeItem("yojana_user");
    }
  }

  return { user: null, token: null };
}

export default function App() {
  const [auth, setAuth] = useState(loadSavedAuth);

  const handleAuthSuccess = (loggedInUser: User, authToken: string) => {
    setAuth({ user: loggedInUser, token: authToken });
  };

  const handleLogout = () => {
    localStorage.removeItem("yojana_token");
    localStorage.removeItem("yojana_user");
    setAuth({ user: null, token: null });
  };

  if (!auth.user || !auth.token) {
    return <AuthForm onAuthSuccess={handleAuthSuccess} />;
  }

  return <ChatInterface user={auth.user} onLogout={handleLogout} />;
}
