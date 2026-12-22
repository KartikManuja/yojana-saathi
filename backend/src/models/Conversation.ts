import mongoose, { Schema, Document } from "mongoose";

// 1. TypeScript Interfaces (compile-time rules for VS Code)
export interface ISource {
  content: string;
  source: string;
  page?: number | string | null;
}

export interface IMessage {
  role: "user" | "assistant";
  content: string;
  origin?: string | null;
  sources?: ISource[];
  createdAt: Date;
}

export interface IConversation extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  messages: IMessage[];
  createdAt: Date;
  updatedAt: Date;
}

// 2. Mongoose Schemas (runtime rules for MongoDB)
const SourceSchema = new Schema<ISource>(
  {
    content: { type: String, required: true },
    source: { type: String, required: true },
    page: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const MessageSchema = new Schema<IMessage>({
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true },
  origin: { type: String, default: null },
  sources: { type: [SourceSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
});

const ConversationSchema = new Schema<IConversation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true },
    messages: { type: [MessageSchema], default: [] },
  },
  { timestamps: true }
);

// 3. Mongoose Model (the object we use to query/save in MongoDB)
export const Conversation = mongoose.model<IConversation>(
  "Conversation",
  ConversationSchema
);