import express, { Request, Response } from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "./models/User.js";
import axios from "axios";
import { Conversation, type ISource } from "./models/Conversation.js";
import { requireAuth, type AuthRequest } from "./middleware/auth.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yojana-saathi";
const PYTHON_API_URL = process.env.PYTHON_API_URL || "http://127.0.0.1:8000";
const JWT_SECRET = process.env.JWT_SECRET as string;

const formatSources = (sources: ISource[] = []): string[] => {
  const labels = sources.map((s) =>
    s.page !== null && s.page !== undefined && s.page !== "web"
      ? `${s.source} (p.${s.page})`
      : s.source
  );
  return Array.from(new Set(labels));
};

app.use(cors());
app.use(express.json());

let dbPromise: Promise<typeof mongoose> | null = null;
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
};

app.use(async (_req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error("MongoDB connection error:", err);
    res.status(500).json({ error: "Database connection failed." });
  }
});

// Helper function to create a JWT wristband for any user
const createToken = (userId: string): string => {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "7d" });
};

// ROUTE 1: Register a new user
app.post("/api/auth/register", async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };

    // 1. Validate inputs
    if (!name || !email || !password) {
      res.status(400).json({ error: "Name, email, and password are required." });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }

    // 2. Check if email is already registered
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    // 3. Hash the password with a random salt (cost factor = 10)
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 4. Save the new user in MongoDB (storing ONLY the hashedPassword)
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
    });

    // 5. Issue a JWT token immediately so they are logged in right after signup
    const token = createToken(user._id.toString());

    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ error: "Registration failed." });
  }
});

// ROUTE 2: Log in an existing user
app.post("/api/auth/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    // 1. Validate inputs
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    // 2. Find user by email
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    // 3. Compare typed password against the stored bcrypt hash
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    // 4. Passwords matched — issue a fresh JWT token
    const token = createToken(user._id.toString());

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Login failed." });
  }
});

// ROUTE 3: List saved conversations for the logged-in user
app.get("/api/chats", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const chats = await Conversation.find({ userId: req.userId })
      .select("_id title createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    res.json(chats.map((c) => ({ ...c, messages: [] })));
  } catch (error) {
    console.error("Fetch chats error:", error);
    res.status(500).json({ error: "Failed to load chats." });
  }
});

// ROUTE 4: Get a single conversation with formatted source labels
app.get("/api/chats/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const chat = await Conversation.findOne({
      _id: req.params.id,
      userId: req.userId,
    }).lean();

    if (!chat) {
      res.status(404).json({ error: "Chat not found." });
      return;
    }

    res.json({
      ...chat,
      messages: chat.messages.map((m) => ({
        ...m,
        sources: formatSources(m.sources),
      })),
    });
  } catch (error) {
    console.error("Fetch single chat error:", error);
    res.status(500).json({ error: "Failed to load chat." });
  }
});

// ROUTE 5: Send a question to the AI engine and persist the conversation
app.post("/api/chat", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { question, chatId } = req.body as {
      question?: string;
      chatId?: string;
    };

    const trimmed = question?.trim();
    if (!trimmed) {
      res.status(400).json({ error: "Question is required." });
      return;
    }

    let conversation = chatId
      ? await Conversation.findOne({ _id: chatId, userId: req.userId })
      : null;

    if (chatId && !conversation) {
      res.status(404).json({ error: "Chat not found." });
      return;
    }

    if (!conversation) {
      conversation = new Conversation({
        userId: req.userId,
        title: trimmed.length > 60 ? `${trimmed.slice(0, 57)}...` : trimmed,
        messages: [],
      });
    }

    const aiRes = await axios.post<{
      answer: string;
      origin?: string | null;
      sources?: ISource[];
    }>(`${PYTHON_API_URL}/ask`, {
      question: trimmed,
      thread_id: conversation._id.toString(),
    });

    const reply = aiRes.data.answer || "No response received from AI engine.";
    const rawSources = aiRes.data.sources || [];

    conversation.messages.push(
      { role: "user", content: trimmed, createdAt: new Date() },
      {
        role: "assistant",
        content: reply,
        origin: aiRes.data.origin ?? null,
        sources: rawSources,
        createdAt: new Date(),
      }
    );

    await conversation.save();

    res.json({
      reply,
      sources: formatSources(rawSources),
      chatId: conversation._id.toString(),
      conversation: {
        _id: conversation._id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
      },
    });
  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ error: "Failed to process question." });
  }
});

// Connect to MongoDB and start local server (Vercel invokes the exported app directly)
if (!process.env.VERCEL) {
  connectDB()
    .then(() => {
      console.log("Connected to MongoDB");
      app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error("MongoDB connection error:", err);
    });
}

export default app;